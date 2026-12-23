'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
const INSTALL_SH = path.resolve(__dirname, '../scripts/install.sh');

test('install.sh resolves macOS Ferdium dev recipes path', async () => {
  const { stdout } = await execFileAsync('bash', [INSTALL_SH, '--print-target'], {
    env: { ...process.env, FERDIUM_OS_OVERRIDE: 'Darwin', HOME: '/Users/demo' },
  });
  assert.equal(stdout.trim(), '/Users/demo/Library/Application Support/Ferdium/recipes/dev/asana-harvest');
});

test('install.sh resolves Linux path with default and XDG_CONFIG_HOME', async () => {
  const defaultRes = await execFileAsync('bash', [INSTALL_SH, '--print-target'], {
    env: { ...process.env, FERDIUM_OS_OVERRIDE: 'Linux', HOME: '/home/demo', XDG_CONFIG_HOME: '' },
  });
  assert.equal(defaultRes.stdout.trim(), '/home/demo/.config/Ferdium/recipes/dev/asana-harvest');

  const xdgRes = await execFileAsync('bash', [INSTALL_SH, '--print-target'], {
    env: { ...process.env, FERDIUM_OS_OVERRIDE: 'Linux', HOME: '/home/demo', XDG_CONFIG_HOME: '/custom/cfg' },
  });
  assert.equal(xdgRes.stdout.trim(), '/custom/cfg/Ferdium/recipes/dev/asana-harvest');
});

test('install.sh resolves Windows path under Git Bash/MSYS', async () => {
  const { stdout } = await execFileAsync('bash', [INSTALL_SH, '--print-target'], {
    env: { ...process.env, FERDIUM_OS_OVERRIDE: 'MINGW64_NT-10.0', APPDATA: 'C:/Users/demo/AppData/Roaming' },
  });
  assert.equal(stdout.trim(), 'C:/Users/demo/AppData/Roaming/Ferdium/recipes/dev/asana-harvest');
});

test('install.sh fails cleanly on unsupported OS', async () => {
  await assert.rejects(
    () => execFileAsync('bash', [INSTALL_SH, '--print-target'], {
      env: { ...process.env, FERDIUM_OS_OVERRIDE: 'FreeBSD' },
    }),
    /Unsupported operating system: FreeBSD/
  );
});
