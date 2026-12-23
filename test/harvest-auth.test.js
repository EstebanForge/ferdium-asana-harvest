'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PLATFORM_HOST,
  PLATFORM_TIMER_URL,
  buildTimerUrl,
  parseAuthCredentialsMessage,
  parseFrameResizeMessage,
  parseTimerStateMessage,
} = require('../lib/harvest-auth');

test('buildTimerUrl includes official Harvest platform query params for Asana task', () => {
  const url = new URL(
    buildTimerUrl({
      taskId: '123456',
      permalink: 'https://app.asana.com/0/999/123456',
      name: 'Fix header bug',
      projectName: 'Wicket Web',
    })
  );
  assert.equal(url.origin, PLATFORM_HOST);
  assert.equal(url.pathname, '/platform/timer');
  assert.equal(url.searchParams.get('app_name'), 'Asana Browser');
  assert.equal(url.searchParams.get('service'), 'app.asana.com');
  assert.equal(url.searchParams.get('external_group_id'), '0');
  assert.equal(url.searchParams.get('external_item_id'), '123456');
  assert.equal(url.searchParams.get('external_item_name'), 'Fix header bug');
  assert.equal(url.searchParams.get('permalink'), 'https://app.asana.com/0/999/123456');
  assert.equal(url.searchParams.get('default_project_name'), 'Wicket Web');
});

test('parseTimerStateMessage maps timer:started and timer:stopped from trusted origin', () => {
  assert.equal(
    parseTimerStateMessage({ origin: PLATFORM_HOST, data: { type: 'timer:started' } }),
    true
  );
  assert.equal(
    parseTimerStateMessage({ origin: PLATFORM_HOST, data: { type: 'timer:stopped' } }),
    false
  );
  assert.equal(
    parseTimerStateMessage({ origin: 'https://evil.example', data: { type: 'timer:started' } }),
    null
  );
  assert.equal(
    parseTimerStateMessage({ origin: PLATFORM_HOST, data: { type: 'frame:close' } }),
    null
  );
});

test('PLATFORM_TIMER_URL points to platform.harvestapp.com for Asana', () => {
  assert.equal(PLATFORM_HOST, 'https://platform.harvestapp.com');
  assert.equal(
    PLATFORM_TIMER_URL,
    'https://platform.harvestapp.com/platform/timer?service=app.asana.com'
  );
});

test('parseAuthCredentialsMessage accepts valid auth:credentials from expected origin', () => {
  const result = parseAuthCredentialsMessage({
    origin: PLATFORM_HOST,
    data: {
      type: 'auth:credentials',
      value: {
        accessToken: ' tok_123 ',
        accountId: 987654,
      },
    },
  });
  assert.deepEqual(result, {
    accessToken: 'tok_123',
    accountId: '987654',
  });
});

test('parseAuthCredentialsMessage rejects wrong origin, type, or missing fields', () => {
  assert.equal(
    parseAuthCredentialsMessage({
      origin: 'https://evil.example',
      data: { type: 'auth:credentials', value: { accessToken: 'tok', accountId: '1' } },
    }),
    null
  );
  assert.equal(
    parseAuthCredentialsMessage({
      origin: PLATFORM_HOST,
      data: { type: 'other:event', value: { accessToken: 'tok', accountId: '1' } },
    }),
    null
  );
  assert.equal(
    parseAuthCredentialsMessage({
      origin: PLATFORM_HOST,
      data: { type: 'auth:credentials', value: { accessToken: '', accountId: '1' } },
    }),
    null
  );
  assert.equal(
    parseAuthCredentialsMessage({
      origin: PLATFORM_HOST,
      data: { type: 'auth:credentials', value: { accessToken: 'tok' } },
    }),
    null
  );
});

test('parseFrameResizeMessage validates origin and clamps height bounds', () => {
  assert.equal(
    parseFrameResizeMessage({
      origin: PLATFORM_HOST,
      data: { type: 'frame:resize', value: 420 },
    }),
    420
  );
  assert.equal(
    parseFrameResizeMessage({
      origin: PLATFORM_HOST,
      data: { type: 'frame:resize', value: 50 },
    }),
    200
  );
  assert.equal(
    parseFrameResizeMessage({
      origin: PLATFORM_HOST,
      data: { type: 'frame:resize', value: 2500 },
    }),
    900
  );
  assert.equal(
    parseFrameResizeMessage({
      origin: 'https://evil.example',
      data: { type: 'frame:resize', value: 420 },
    }),
    null
  );
  assert.equal(
    parseFrameResizeMessage({
      origin: PLATFORM_HOST,
      data: { type: 'frame:resize', value: 'bad' },
    }),
    null
  );
});
