'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_API_BASE_URL = 'https://api.harvestapp.com/v2';
const DEFAULT_CONFIG_PATH = path.join(
  os.homedir(),
  '.config',
  'ferdium-asana-harvest',
  'config.json'
);

function validateConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Configuration must be an object.' };
  }

  const accountId = typeof raw.accountId === 'string' ? raw.accountId.trim() : '';
  const accessToken = typeof raw.accessToken === 'string' ? raw.accessToken.trim() : '';
  const baseUrlInput = typeof raw.baseUrl === 'string' && raw.baseUrl.trim() !== ''
    ? raw.baseUrl.trim().replace(/\/+$/, '')
    : DEFAULT_API_BASE_URL;

  if (accountId === '') {
    return { ok: false, error: 'Harvest Account ID is required.' };
  }
  if (accessToken === '') {
    return { ok: false, error: 'Harvest Personal Access Token is required.' };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(baseUrlInput);
  } catch {
    return { ok: false, error: 'Harvest API base URL is invalid.' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, error: 'Harvest API base URL must use https.' };
  }

  return {
    ok: true,
    config: {
      accountId,
      accessToken,
      baseUrl: parsedUrl.toString().replace(/\/+$/, ''),
    },
  };
}

async function loadConfig(options = {}) {
  const env = options.env || process.env;
  const configPath = options.configPath || DEFAULT_CONFIG_PATH;

  if (env.FERDIUM_HARVEST_ACCOUNT_ID || env.FERDIUM_HARVEST_TOKEN) {
    const validated = validateConfig({
      accountId: env.FERDIUM_HARVEST_ACCOUNT_ID,
      accessToken: env.FERDIUM_HARVEST_TOKEN,
      baseUrl: env.FERDIUM_HARVEST_API_URL,
    });
    if (validated.ok) {
      return validated.config;
    }
  }

  let content;
  try {
    content = await fs.readFile(configPath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return null;
    }
    throw err;
  }

  const parsed = JSON.parse(content);
  const validated = validateConfig(parsed);
  return validated.ok ? validated.config : null;
}

async function saveConfig(raw, options = {}) {
  const validated = validateConfig(raw);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const configPath = path.resolve(options.configPath || DEFAULT_CONFIG_PATH);
  await fs.mkdir(path.dirname(configPath), { recursive: true, mode: 0o700 });
  await fs.writeFile(
    configPath,
    `${JSON.stringify(validated.config, null, 2)}\n`,
    { encoding: 'utf8', mode: 0o600 }
  );
  await fs.chmod(configPath, 0o600);
  return validated.config;
}

module.exports = {
  DEFAULT_API_BASE_URL,
  DEFAULT_CONFIG_PATH,
  loadConfig,
  saveConfig,
  validateConfig,
};
