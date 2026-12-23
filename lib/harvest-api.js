'use strict';

const https = require('node:https');
const { DEFAULT_API_BASE_URL } = require('./config');

const USER_AGENT = 'ferdium-asana-harvest/0.1.0 (https://github.com/EstebanForge/ferdium-asana-harvest)';

function httpsTransport(urlString, options) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method || 'GET',
        headers: options.headers || {},
        timeout: 15000,
      },
      res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Harvest API request timed out.'));
    });
    req.on('error', reject);

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

function parseHoursInput(raw) {
  if (raw === null || raw === undefined) {
    return null;
  }
  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return null;
  }

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length !== 2) {
      return Number.NaN;
    }
    const hoursPart = Number(parts[0]);
    const minutesPart = Number(parts[1]);
    if (!Number.isInteger(hoursPart) || !Number.isInteger(minutesPart) || hoursPart < 0 || minutesPart < 0 || minutesPart >= 60) {
      return Number.NaN;
    }
    return hoursPart + minutesPart / 60;
  }

  const normalized = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(normalized) || normalized < 0) {
    return Number.NaN;
  }
  return normalized;
}

function formatHoursInput(hours) {
  const safe = Number.isFinite(hours) && hours >= 0 ? hours : 0;
  const totalMinutes = Math.round(safe * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function normalizeProjectAssignments(payload) {
  const assignments = Array.isArray(payload && payload.project_assignments)
    ? payload.project_assignments
    : [];

  return assignments
    .filter(item => item && item.is_active && item.project)
    .map(item => {
      const tasks = Array.isArray(item.task_assignments)
        ? item.task_assignments
            .filter(ta => ta && ta.is_active && ta.task)
            .map(ta => ({ id: ta.task.id, name: ta.task.name }))
            .sort((a, b) => a.name.localeCompare(b.name))
        : [];

      return {
        projectId: item.project.id,
        projectName: item.project.name,
        projectCode: item.project.code || '',
        clientName: item.client ? item.client.name : '',
        tasks,
      };
    })
    .sort((a, b) => {
      const clientCmp = a.clientName.localeCompare(b.clientName);
      if (clientCmp !== 0) {
        return clientCmp;
      }
      return a.projectName.localeCompare(b.projectName);
    });
}

function extractApiError(statusCode, rawBody) {
  let detail = '';
  try {
    const parsed = JSON.parse(rawBody);
    detail = parsed.error_description || parsed.message || parsed.error || '';
  } catch {
    detail = '';
  }
  return detail ? `Harvest API ${statusCode}: ${detail}` : `Harvest API request failed (${statusCode}).`;
}

function createHarvestClient(config, options = {}) {
  const baseUrl = (config.baseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const transport = options.transport || httpsTransport;

  async function request(method, pathname, body) {
    const headers = {
      Authorization: `Bearer ${config.accessToken}`,
      'Harvest-Account-Id': String(config.accountId),
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    };

    const reqOptions = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      reqOptions.body = JSON.stringify(body);
    }

    const res = await transport(`${baseUrl}${pathname}`, reqOptions);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new Error(extractApiError(res.statusCode, res.body));
    }
    if (!res.body) {
      return null;
    }
    return JSON.parse(res.body);
  }

  return {
    async getProjectAssignments() {
      const data = await request('GET', '/users/me/project_assignments?is_active=true&per_page=2000');
      return normalizeProjectAssignments(data);
    },

    async getRunningEntry() {
      const data = await request('GET', '/time_entries?is_running=true&per_page=5');
      const entries = Array.isArray(data && data.time_entries) ? data.time_entries : [];
      return entries[0] || null;
    },

    async getEntriesForExternalRef(externalRefId) {
      const query = encodeURIComponent(String(externalRefId));
      const data = await request('GET', `/time_entries?external_reference_id=${query}&per_page=20`);
      return Array.isArray(data && data.time_entries) ? data.time_entries : [];
    },

    async createTimeEntry(input) {
      const payload = {
        project_id: Number(input.projectId),
        task_id: Number(input.taskId),
        spent_date: input.spentDate || new Date().toISOString().slice(0, 10),
        notes: input.notes || '',
      };

      if (typeof input.hours === 'number' && Number.isFinite(input.hours)) {
        payload.hours = input.hours;
      }

      if (input.externalReference && input.externalReference.id) {
        payload.external_reference = {
          id: String(input.externalReference.id),
          group_id: String(input.externalReference.groupId || ''),
          permalink: String(input.externalReference.permalink || ''),
          service: 'app.asana.com',
        };
      }

      return request('POST', '/time_entries', payload);
    },

    async stopTimeEntry(id) {
      return request('PATCH', `/time_entries/${encodeURIComponent(String(id))}/stop`);
    },

    async restartTimeEntry(id) {
      return request('PATCH', `/time_entries/${encodeURIComponent(String(id))}/restart`);
    },
  };
}

module.exports = {
  createHarvestClient,
  formatHoursInput,
  normalizeProjectAssignments,
  parseHoursInput,
};
