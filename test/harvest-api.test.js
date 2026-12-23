'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createHarvestClient,
  formatHoursInput,
  parseHoursInput,
  normalizeProjectAssignments,
} = require('../lib/harvest-api');

test('parseHoursInput parses decimal and colon formats', () => {
  assert.equal(parseHoursInput(''), null);
  assert.equal(parseHoursInput('  '), null);
  assert.equal(parseHoursInput('1.5'), 1.5);
  assert.equal(parseHoursInput('1,25'), 1.25);
  assert.equal(parseHoursInput('1:30'), 1.5);
  assert.equal(parseHoursInput('0:15'), 0.25);
  assert.equal(parseHoursInput('2:00'), 2);
  assert.equal(Number.isNaN(parseHoursInput('1:75')), true);
  assert.equal(Number.isNaN(parseHoursInput('-1')), true);
  assert.equal(Number.isNaN(parseHoursInput('abc')), true);
});

test('formatHoursInput formats hours as H:MM', () => {
  assert.equal(formatHoursInput(0), '0:00');
  assert.equal(formatHoursInput(1.5), '1:30');
  assert.equal(formatHoursInput(0.25), '0:15');
  assert.equal(formatHoursInput(2.999), '3:00');
});

test('normalizeProjectAssignments filters inactive tasks and sorts by client/project', () => {
  const raw = {
    project_assignments: [
      {
        is_active: true,
        client: { id: 2, name: 'Zeta' },
        project: { id: 20, name: 'Beta', code: 'ZB' },
        task_assignments: [
          { is_active: true, task: { id: 201, name: 'Review' } },
          { is_active: false, task: { id: 202, name: 'Archived' } },
        ],
      },
      {
        is_active: true,
        client: { id: 1, name: 'Acme' },
        project: { id: 10, name: 'Site', code: '' },
        task_assignments: [
          { is_active: true, task: { id: 102, name: 'Design' } },
          { is_active: true, task: { id: 101, name: 'Code' } },
        ],
      },
    ],
  };

  const normalized = normalizeProjectAssignments(raw);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].clientName, 'Acme');
  assert.deepEqual(normalized[0].tasks.map(t => t.name), ['Code', 'Design']);
  assert.equal(normalized[1].clientName, 'Zeta');
  assert.deepEqual(normalized[1].tasks.map(t => t.name), ['Review']);
});

test('createHarvestClient sends auth headers and builds time entry payload with external_reference', async () => {
  const calls = [];
  const fakeTransport = async (url, options) => {
    calls.push({ url, options });
    return {
      statusCode: 201,
      body: JSON.stringify({ id: 555, is_running: true, hours: 0 }),
    };
  };

  const client = createHarvestClient(
    { accountId: '12345', accessToken: 'tok_secret' },
    { transport: fakeTransport }
  );

  const entry = await client.createTimeEntry({
    projectId: 10,
    taskId: 101,
    notes: 'Fix header',
    spentDate: '2026-12-23',
    externalReference: {
      id: '987654',
      groupId: '111222',
      permalink: 'https://app.asana.com/0/111222/987654',
    },
  });

  assert.equal(entry.id, 555);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.harvestapp.com/v2/time_entries');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer tok_secret');
  assert.equal(calls[0].options.headers['Harvest-Account-Id'], '12345');

  const parsed = JSON.parse(calls[0].options.body);
  assert.equal(parsed.project_id, 10);
  assert.equal(parsed.task_id, 101);
  assert.equal(parsed.notes, 'Fix header');
  assert.equal(parsed.spent_date, '2026-12-23');
  assert.deepEqual(parsed.external_reference, {
    id: '987654',
    group_id: '111222',
    permalink: 'https://app.asana.com/0/111222/987654',
    service: 'app.asana.com',
  });
});

test('createHarvestClient throws readable error on non-2xx responses', async () => {
  const client = createHarvestClient(
    { accountId: '1', accessToken: 'bad' },
    {
      transport: async () => ({
        statusCode: 401,
        body: JSON.stringify({ error_description: 'Invalid token' }),
      }),
    }
  );

  await assert.rejects(() => client.getRunningEntry(), /401.*Invalid token/);
});

test('createHarvestClient stops and restarts timers using PATCH endpoints', async () => {
  const calls = [];
  const client = createHarvestClient(
    { accountId: '1', accessToken: 'tok' },
    {
      transport: async (url, options) => {
        calls.push({ url, method: options.method });
        return { statusCode: 200, body: JSON.stringify({ id: 77, is_running: url.endsWith('/restart') }) };
      },
    }
  );

  const stopped = await client.stopTimeEntry(77);
  const restarted = await client.restartTimeEntry(77);
  assert.equal(stopped.is_running, false);
  assert.equal(restarted.is_running, true);
  assert.deepEqual(calls, [
    { url: 'https://api.harvestapp.com/v2/time_entries/77/stop', method: 'PATCH' },
    { url: 'https://api.harvestapp.com/v2/time_entries/77/restart', method: 'PATCH' },
  ]);
});
