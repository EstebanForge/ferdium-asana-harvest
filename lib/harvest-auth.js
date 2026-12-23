'use strict';

const PLATFORM_HOST = 'https://platform.harvestapp.com';
const PLATFORM_TIMER_URL = `${PLATFORM_HOST}/platform/timer?service=app.asana.com`;
const MIN_FRAME_HEIGHT = 200;
const MAX_FRAME_HEIGHT = 900;

function buildTimerUrl(taskContext) {
  const url = new URL(`${PLATFORM_HOST}/platform/timer`);
  url.searchParams.set('app_name', 'Asana Browser');
  url.searchParams.set('service', 'app.asana.com');

  if (taskContext) {
    if (taskContext.permalink) {
      url.searchParams.set('permalink', taskContext.permalink);
    }
    url.searchParams.set('external_group_id', '0');
    if (taskContext.taskId) {
      url.searchParams.set('external_item_id', String(taskContext.taskId));
    }
    if (taskContext.name) {
      url.searchParams.set('external_item_name', String(taskContext.name));
    }
    if (taskContext.projectName) {
      url.searchParams.set('default_project_name', String(taskContext.projectName));
    }
  }

  return url.toString();
}

function isTrustedHarvestEvent(event, expectedOrigin = PLATFORM_HOST) {
  return Boolean(
    event &&
    event.origin === expectedOrigin &&
    event.data &&
    typeof event.data === 'object'
  );
}

function parseAuthCredentialsMessage(event, expectedOrigin = PLATFORM_HOST) {
  if (!isTrustedHarvestEvent(event, expectedOrigin)) {
    return null;
  }
  if (event.data.type !== 'auth:credentials') {
    return null;
  }

  const value = event.data.value;
  if (!value || typeof value !== 'object') {
    return null;
  }

  const accessToken = typeof value.accessToken === 'string' ? value.accessToken.trim() : '';
  const accountId =
    value.accountId !== undefined && value.accountId !== null
      ? String(value.accountId).trim()
      : '';

  if (accessToken === '' || accountId === '') {
    return null;
  }

  return { accessToken, accountId };
}

function parseFrameResizeMessage(event, expectedOrigin = PLATFORM_HOST) {
  if (!isTrustedHarvestEvent(event, expectedOrigin)) {
    return null;
  }
  if (event.data.type !== 'frame:resize') {
    return null;
  }
  const height = Number(event.data.value);
  if (!Number.isFinite(height)) {
    return null;
  }
  return Math.max(MIN_FRAME_HEIGHT, Math.min(MAX_FRAME_HEIGHT, Math.round(height)));
}

function isFrameCloseMessage(event, expectedOrigin = PLATFORM_HOST) {
  return isTrustedHarvestEvent(event, expectedOrigin) && event.data.type === 'frame:close';
}

function parseTimerStateMessage(event, expectedOrigin = PLATFORM_HOST) {
  if (!isTrustedHarvestEvent(event, expectedOrigin)) {
    return null;
  }
  if (event.data.type === 'timer:started') {
    return true;
  }
  if (event.data.type === 'timer:stopped') {
    return false;
  }
  return null;
}

module.exports = {
  PLATFORM_HOST,
  PLATFORM_TIMER_URL,
  buildTimerUrl,
  isFrameCloseMessage,
  parseAuthCredentialsMessage,
  parseFrameResizeMessage,
  parseTimerStateMessage,
};
