'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  loadConfig,
  saveConfig,
  validateConfig,
  DEFAULT_API_BASE_URL,
} = require('../lib/config');

test('validateConfig accepts valid accountId and accessToken', () => {
  const result = validateConfig({
    accountId: '123456',
    accessToken: 'token_abc',
  });
  assert.equal(result.ok, true);
  assert.equal(result.config.accountId, '123456');
  assert.equal(result.config.accessToken, 'token_abc');
  assert.equal(result.config.baseUrl, DEFAULT_API_BASE_URL);
});

test('validateConfig rejects missing or blank credentials', () => {
  assert.equal(validateConfig({}).ok, false);
  assert.equal(validateConfig({ accountId: '123', accessToken: '   ' }).ok, false);
  assert.equal(validateConfig({ accountId: '', accessToken: 'tok' }).ok, false);
});

test('validateConfig rejects non-https baseUrl', () => {
  const result = validateConfig({
    accountId: '123',
    accessToken: 'tok',
    baseUrl: 'http://api.harvestapp.com/v2',
  });
  assert.equal(result.ok, false);
});

test('loadConfig prefers env vars over file', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fah-cfg-'));
  const cfgPath = path.join(tmpDir, 'config.json');
  await saveConfig({ accountId: '111', accessToken: 'file_tok' }, { configPath: cfgPath });

  const loaded = await loadConfig({
    configPath: cfgPath,
    env: {
      FERDIUM_HARVEST_ACCOUNT_ID: '999',
      FERDIUM_HARVEST_TOKEN: 'env_tok',
    },
  });

  assert.equal(loaded.accountId, '999');
  assert.equal(loaded.accessToken, 'env_tok');
  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('saveConfig writes mode 0600 and loadConfig reads it back', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fah-cfg-'));
  const cfgPath = path.join(tmpDir, 'nested', 'config.json');

  await saveConfig({ accountId: '42', accessToken: 'secret_tok' }, { configPath: cfgPath });
  const stat = await fs.stat(cfgPath);
  assert.equal(stat.mode & 0o777, 0o600);

  const loaded = await loadConfig({ configPath: cfgPath, env: {} });
  assert.equal(loaded.accountId, '42');
  assert.equal(loaded.accessToken, 'secret_tok');

  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('loadConfig returns null when file is missing and env is unset', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fah-cfg-'));
  const cfgPath = path.join(tmpDir, 'does-not-exist.json');
  const loaded = await loadConfig({ configPath: cfgPath, env: {} });
  assert.equal(loaded, null);
  await fs.rm(tmpDir, { recursive: true, force: true });
});
