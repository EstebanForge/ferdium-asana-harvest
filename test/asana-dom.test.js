'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SELECTORS,
  buildTaskNotes,
  getCurrentTaskContext,
  parseTaskMetadata,
  parseTaskUrl,
} = require('../lib/asana-dom');

test('SELECTORS match official Harvest Asana integration hooks', () => {
  assert.equal(SELECTORS.Task, '.TaskPane[role=dialog]');
  assert.equal(SELECTORS.TaskWrapper, '.TaskPane-focusTrap, .TaskPane');
  assert.equal(SELECTORS.Toolbar, '.TaskPaneToolbar');
  assert.equal(SELECTORS.ToolbarControls, '.TaskPaneToolbar-controls');
  assert.match(SELECTORS.CopyLinkButton, /\.TaskPaneToolbar-copyLinkButton/);
  assert.match(SELECTORS.CopyLinkButton, /\[aria-label="Copy task link"\]/);
});

test('parseTaskMetadata reads dataset.taskId and aria-label from taskPane', () => {
  const fakeTaskPane = {
    dataset: { taskId: '120055667788' },
    getAttribute: attr => (attr === 'aria-label' ? 'Fix login button' : null),
  };
  assert.deepEqual(parseTaskMetadata(fakeTaskPane), {
    id: '120055667788',
    name: 'Fix login button',
  });
});

test('getCurrentTaskContext prefers taskPane metadata over URL', () => {
  const fakeDoc = {
    querySelector: sel => {
      if (sel === SELECTORS.ProjectName) {
        return { textContent: 'Client\u00A0Project' };
      }
      return null;
    },
  };
  const fakeTaskPane = {
    dataset: { taskId: '999888777' },
    getAttribute: attr => (attr === 'aria-label' ? 'Audit billing' : null),
  };

  const ctx = getCurrentTaskContext(fakeDoc, 'https://app.asana.com/0/111222/999888777', fakeTaskPane);
  assert.deepEqual(ctx, {
    taskId: '999888777',
    groupId: '111222',
    permalink: 'https://app.asana.com/0/111222/999888777',
    name: 'Audit billing',
    projectName: 'Client Project',
  });
});

test('getCurrentTaskContext falls back to URL when taskPane metadata is absent', () => {
  const fakeDoc = { querySelector: () => null };
  const ctx = getCurrentTaskContext(fakeDoc, 'https://app.asana.com/0/120011/120022/f', null);
  assert.equal(ctx.taskId, '120022');
  assert.equal(ctx.groupId, '120011');
  assert.equal(ctx.permalink, 'https://app.asana.com/0/120011/120022');
});

test('parseTaskUrl extracts project and task ids from classic Asana URL', () => {
  const result = parseTaskUrl('https://app.asana.com/0/120011223344/120055667788/f');
  assert.deepEqual(result, {
    groupId: '120011223344',
    taskId: '120055667788',
    permalink: 'https://app.asana.com/0/120011223344/120055667788',
  });
});

test('parseTaskUrl handles inbox and my tasks URLs', () => {
  const result = parseTaskUrl('https://app.asana.com/0/inbox/120099887766/120055667788/120011112222');
  assert.equal(result.groupId, '120099887766');
  assert.equal(result.taskId, '120055667788');
  assert.equal(result.permalink, 'https://app.asana.com/0/120099887766/120055667788');
});

test('parseTaskUrl extracts task id from newer /1/<workspace>/task/<id> URLs', () => {
  const result = parseTaskUrl('https://app.asana.com/1/123456789/project/987654321/task/555666777');
  assert.deepEqual(result, {
    groupId: '987654321',
    taskId: '555666777',
    permalink: 'https://app.asana.com/0/987654321/555666777',
  });
});

test('parseTaskUrl returns null for non-task URLs', () => {
  assert.equal(parseTaskUrl('https://app.asana.com/0/home/12345'), null);
  assert.equal(parseTaskUrl('https://app.asana.com/0/12345/list'), null);
  assert.equal(parseTaskUrl('not-a-url'), null);
});

test('buildTaskNotes includes title and permalink cleanly', () => {
  assert.equal(
    buildTaskNotes({ name: 'Ship login fix', permalink: 'https://app.asana.com/0/1/2' }),
    'Ship login fix (https://app.asana.com/0/1/2)'
  );
  assert.equal(
    buildTaskNotes({ name: 'Ship login fix', permalink: '' }),
    'Ship login fix'
  );
});
