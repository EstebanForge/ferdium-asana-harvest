'use strict';

// Matches Harvest Chrome 4.1.40.0 / Firefox 3.1.29 selectors; keeps semantic hooks first
// with attribute fallbacks for Asana's hashed CSS-module redesign.
const SELECTORS = Object.freeze({
  CopyLinkButton:
    '.TaskPaneToolbar-copyLinkButton, .TaskPaneToolbar-controls [aria-label="Copy task link"]',
  HarvestTimer: '.harvest-timer',
  Task: '.TaskPane[role=dialog]',
  TaskWrapper: '.TaskPane-focusTrap, .TaskPane',
  Toolbar: '.TaskPaneToolbar',
  ToolbarControls: '.TaskPaneToolbar-controls',
  ProjectName: '.ProjectPageHeader h1',
});

const TASK_TITLE_FALLBACK_SELECTORS = [
  '.TitleInput textarea',
  '.TaskPane-titleRow textarea',
  '.SingleTaskTitleInput-taskName textarea',
  '[aria-label="Task Name"]',
  '[data-testid="task-name-input"]',
];

function parseTaskUrl(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  if (parsed.hostname !== 'app.asana.com') {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);

  // /1/<workspaceId>/project/<projectId>/task/<taskId>
  const taskIdx = segments.indexOf('task');
  if (segments[0] === '1' && taskIdx !== -1 && /^\d+$/.test(segments[taskIdx + 1] || '')) {
    const projectIdx = segments.indexOf('project');
    const groupId = projectIdx !== -1 && /^\d+$/.test(segments[projectIdx + 1] || '')
      ? segments[projectIdx + 1]
      : (segments[1] || '');
    const taskId = segments[taskIdx + 1];
    return {
      groupId,
      taskId,
      permalink: `https://app.asana.com/0/${groupId}/${taskId}`,
    };
  }

  if (segments[0] !== '0') {
    return null;
  }

  // /0/inbox/<inboxId>/<taskId>/...
  if (segments[1] === 'inbox' && /^\d+$/.test(segments[2] || '') && /^\d+$/.test(segments[3] || '')) {
    return {
      groupId: segments[2],
      taskId: segments[3],
      permalink: `https://app.asana.com/0/${segments[2]}/${segments[3]}`,
    };
  }

  // /0/<groupId>/<taskId>[/f]
  if (/^\d+$/.test(segments[1] || '') && /^\d+$/.test(segments[2] || '')) {
    return {
      groupId: segments[1],
      taskId: segments[2],
      permalink: `https://app.asana.com/0/${segments[1]}/${segments[2]}`,
    };
  }

  return null;
}

function buildTaskNotes(task) {
  const name = task && typeof task.name === 'string' ? task.name.trim() : '';
  const permalink = task && typeof task.permalink === 'string' ? task.permalink.trim() : '';
  if (name && permalink) {
    return `${name} (${permalink})`;
  }
  return name || permalink;
}

function findTaskPane(doc) {
  return doc.querySelector(SELECTORS.Task);
}

function findTaskToolbar(taskPane) {
  return taskPane ? taskPane.querySelector(SELECTORS.Toolbar) : null;
}

function parseTaskMetadata(taskPane) {
  if (!taskPane) {
    return { id: '', name: '' };
  }
  const id = taskPane.dataset && typeof taskPane.dataset.taskId === 'string'
    ? taskPane.dataset.taskId.trim()
    : '';
  const name = typeof taskPane.getAttribute === 'function'
    ? (taskPane.getAttribute('aria-label') || '').trim()
    : '';
  return { id, name };
}

function readProjectName(doc) {
  const node = doc.querySelector(SELECTORS.ProjectName);
  if (!node || typeof node.textContent !== 'string') {
    return '';
  }
  return node.textContent.replace(/\u00A0/g, ' ').trim();
}

function readTaskTitle(doc) {
  for (const selector of TASK_TITLE_FALLBACK_SELECTORS) {
    const node = doc.querySelector(selector);
    if (!node) {
      continue;
    }
    const text = typeof node.value === 'string' ? node.value : node.textContent;
    if (text && text.trim() !== '') {
      return text.trim();
    }
  }
  return '';
}

function getCurrentTaskContext(doc, href, taskPane = findTaskPane(doc)) {
  const meta = parseTaskMetadata(taskPane);
  const urlInfo = parseTaskUrl(href);

  const taskId = meta.id || (urlInfo ? urlInfo.taskId : '');
  if (!taskId) {
    return null;
  }

  const groupId = urlInfo ? urlInfo.groupId : '0';
  const permalink = urlInfo && urlInfo.taskId === taskId
    ? urlInfo.permalink
    : `https://app.asana.com/0/${groupId}/${taskId}`;

  return {
    taskId,
    groupId,
    permalink,
    name: meta.name || readTaskTitle(doc),
    projectName: readProjectName(doc),
  };
}

module.exports = {
  SELECTORS,
  buildTaskNotes,
  findTaskPane,
  findTaskToolbar,
  getCurrentTaskContext,
  parseTaskMetadata,
  parseTaskUrl,
  readProjectName,
  readTaskTitle,
};
