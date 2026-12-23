'use strict';

const { buildTaskNotes } = require('./asana-dom');
const { loadConfig, saveConfig } = require('./config');
const {
  buildTimerUrl,
  isFrameCloseMessage,
  parseAuthCredentialsMessage,
  parseFrameResizeMessage,
  parseTimerStateMessage,
} = require('./harvest-auth');
const {
  createHarvestClient,
  formatHoursInput,
  parseHoursInput,
} = require('./harvest-api');

const MODAL_STATE = Object.freeze({
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  SAVING: 'saving',
  SETTINGS: 'settings',
  SIGN_IN: 'sign_in',
  ERROR: 'error',
});

const TRANSITIONS = Object.freeze({
  [MODAL_STATE.IDLE]: Object.freeze({
    OPEN: MODAL_STATE.LOADING,
    OPEN_UNCONFIGURED: MODAL_STATE.SETTINGS,
  }),
  [MODAL_STATE.LOADING]: Object.freeze({
    LOADED: MODAL_STATE.READY,
    FAIL: MODAL_STATE.ERROR,
    OPEN_SETTINGS: MODAL_STATE.SETTINGS,
    CLOSE: MODAL_STATE.IDLE,
  }),
  [MODAL_STATE.READY]: Object.freeze({
    SUBMIT: MODAL_STATE.SAVING,
    OPEN_SETTINGS: MODAL_STATE.SETTINGS,
    CLOSE: MODAL_STATE.IDLE,
  }),
  [MODAL_STATE.SAVING]: Object.freeze({
    SAVED: MODAL_STATE.IDLE,
    FAIL: MODAL_STATE.ERROR,
    CLOSE: MODAL_STATE.IDLE,
  }),
  [MODAL_STATE.SETTINGS]: Object.freeze({
    OPEN_SIGN_IN: MODAL_STATE.SIGN_IN,
    SAVED: MODAL_STATE.LOADING,
    FAIL: MODAL_STATE.ERROR,
    CLOSE: MODAL_STATE.IDLE,
  }),
  [MODAL_STATE.SIGN_IN]: Object.freeze({
    SAVED: MODAL_STATE.LOADING,
    OPEN_SETTINGS: MODAL_STATE.SETTINGS,
    FAIL: MODAL_STATE.ERROR,
    CLOSE: MODAL_STATE.IDLE,
  }),
  [MODAL_STATE.ERROR]: Object.freeze({
    RETRY: MODAL_STATE.LOADING,
    OPEN_SETTINGS: MODAL_STATE.SETTINGS,
    CLOSE: MODAL_STATE.IDLE,
  }),
});

function transition(currentState, event) {
  const table = TRANSITIONS[currentState];
  if (!table || !event || typeof event.type !== 'string') {
    return currentState;
  }
  return Object.hasOwn(table, event.type) ? table[event.type] : currentState;
}

const SHADOW_CSS = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(17, 24, 39, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2147483647;
  }
  .dialog {
    width: min(660px, calc(100vw - 32px));
    background: #ffffff;
    color: #1f2937;
    border-radius: 10px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    background: #fa5d00;
    color: #ffffff;
  }
  .title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .header-actions {
    display: flex;
    gap: 8px;
  }
  .icon-btn {
    border: 1px solid rgba(255, 255, 255, 0.45);
    background: transparent;
    color: #ffffff;
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 12px;
    cursor: pointer;
  }
  .icon-btn:hover {
    background: rgba(255, 255, 255, 0.16);
  }
  .close-btn {
    border: 0;
    background: transparent;
    color: #ffffff;
    border-radius: 6px;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    padding: 0;
  }
  .close-btn:hover {
    background: rgba(255, 255, 255, 0.2);
  }
  .close-btn:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 1px;
  }
  .link-btn {
    border: 0;
    background: transparent;
    color: #6b7280;
    font-size: 12px;
    font-weight: 500;
    text-decoration: underline;
    padding: 4px 0;
    cursor: pointer;
  }
  .link-btn:hover {
    color: #374151;
  }
  .body {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  label {
    font-size: 12px;
    font-weight: 600;
    color: #4b5563;
  }
  select, input, textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 8px 10px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    font-family: inherit;
    color: #111827;
    background: #ffffff;
  }
  textarea {
    min-height: 68px;
    resize: vertical;
  }
  .hint {
    font-size: 12px;
    color: #6b7280;
    margin: 0;
  }
  .hint a {
    color: #c2410c;
    text-decoration: underline;
  }
  .banner {
    padding: 10px 12px;
    border-radius: 6px;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .banner--running {
    background: #fff7ed;
    border: 1px solid #fdba74;
    color: #9a3412;
  }
  .banner--error {
    background: #fef2f2;
    border: 1px solid #fca5a5;
    color: #991b1b;
  }
  .footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 4px;
  }
  .footer--split {
    justify-content: space-between;
    align-items: center;
  }
  .btn {
    border: 1px solid #d1d5db;
    background: #ffffff;
    color: #374151;
    border-radius: 6px;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn:hover {
    background: #f9fafb;
  }
  .btn--primary {
    border-color: #fa5d00;
    background: #fa5d00;
    color: #ffffff;
  }
  .btn--primary:hover {
    background: #ea580c;
  }
  .btn--danger {
    border-color: #dc2626;
    background: #dc2626;
    color: #ffffff;
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .auth-frame {
    width: 100%;
    height: 340px;
    border: 0;
    border-radius: 6px;
    background: #ffffff;
  }
  .divider {
    border: 0;
    border-top: 1px solid #e5e7eb;
    margin: 4px 0;
  }
`;

function createEl(doc, tag, attrs = {}, text) {
  const el = doc.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') {
      el.className = value;
    } else {
      el.setAttribute(key, value);
    }
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

function createModalController(options = {}) {
  const doc = options.document || document;
  const onRunningChange = options.onRunningChange || (() => {});

  let state = MODAL_STATE.IDLE;
  let host = null;
  let shadow = null;
  let taskContext = null;
  let config = null;
  let client = null;
  let projects = [];
  let runningEntry = null;
  let taskEntry = null;
  let errorMessage = '';
  let lastProjectId = null;
  let lastTaskId = null;
  let authFrame = null;

  function ensureHost() {
    if (host) {
      return;
    }
    host = doc.createElement('div');
    host.id = 'ferdium-asana-harvest-modal';
    shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = SHADOW_CSS;
    shadow.appendChild(style);
    doc.body.appendChild(host);
  }

  function clearContent() {
    if (!shadow) {
      return;
    }
    while (shadow.children.length > 1) {
      shadow.removeChild(shadow.lastChild);
    }
  }

  function close() {
    state = transition(state, { type: 'CLOSE' });
    authFrame = null;
    if (host && host.parentNode) {
      host.parentNode.removeChild(host);
    }
    host = null;
    shadow = null;
    doc.removeEventListener('keydown', handleKeydown);
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', handleWindowMessage);
    }
  }

  function handleWindowMessage(event) {
    if (state !== MODAL_STATE.SIGN_IN) {
      return;
    }

    const resizedHeight = parseFrameResizeMessage(event);
    if (resizedHeight !== null && authFrame) {
      authFrame.style.height = `${resizedHeight}px`;
      return;
    }

    const timerRunning = parseTimerStateMessage(event);
    if (timerRunning !== null) {
      onRunningChange(timerRunning, null);
      return;
    }

    const creds = parseAuthCredentialsMessage(event);
    if (creds) {
      void saveConfig({ accountId: creds.accountId, accessToken: creds.accessToken }).catch(() => {});
      return;
    }

    if (isFrameCloseMessage(event)) {
      close();
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      close();
    }
  }

  function dispatch(event) {
    state = transition(state, event);
    render();
  }

  async function loadData() {
    try {
      config = await loadConfig();
      if (!config) {
        dispatch({ type: 'OPEN_UNCONFIGURED' });
        return;
      }

      client = createHarvestClient(config);
      const [loadedProjects, activeEntry, existingEntries] = await Promise.all([
        client.getProjectAssignments(),
        client.getRunningEntry(),
        taskContext ? client.getEntriesForExternalRef(taskContext.taskId) : Promise.resolve([]),
      ]);

      projects = loadedProjects;
      runningEntry = activeEntry;
      taskEntry = existingEntries[0] || null;
      onRunningChange(Boolean(runningEntry), runningEntry);
      dispatch({ type: 'LOADED' });
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'FAIL' });
    }
  }

  async function open(context) {
    taskContext = context;
    errorMessage = '';
    ensureHost();
    doc.addEventListener('keydown', handleKeydown);
    if (typeof window !== 'undefined') {
      window.addEventListener('message', handleWindowMessage);
    }

    config = await loadConfig().catch(() => null);
    if (!config) {
      state = MODAL_STATE.SIGN_IN;
      render();
      return;
    }

    state = MODAL_STATE.LOADING;
    render();
    await loadData();
  }

  async function handleStop(entryId) {
    errorMessage = '';
    state = transition(state, { type: 'SUBMIT' });
    render();
    try {
      await client.stopTimeEntry(entryId);
      runningEntry = null;
      onRunningChange(false, null);
      close();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'FAIL' });
    }
  }

  async function handleRestart(entryId) {
    errorMessage = '';
    state = transition(state, { type: 'SUBMIT' });
    render();
    try {
      const restarted = await client.restartTimeEntry(entryId);
      runningEntry = restarted;
      onRunningChange(true, restarted);
      close();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'FAIL' });
    }
  }

  async function handleStartOrLog(projectId, taskId, notes, hoursRaw) {
    const parsedHours = parseHoursInput(hoursRaw);
    if (Number.isNaN(parsedHours)) {
      errorMessage = 'Enter hours as decimal (1.5) or H:MM (1:30).';
      dispatch({ type: 'FAIL' });
      return;
    }

    lastProjectId = projectId;
    lastTaskId = taskId;
    errorMessage = '';
    state = transition(state, { type: 'SUBMIT' });
    render();

    try {
      const created = await client.createTimeEntry({
        projectId,
        taskId,
        notes,
        hours: parsedHours === null ? undefined : parsedHours,
        externalReference: taskContext
          ? {
              id: taskContext.taskId,
              groupId: taskContext.groupId,
              permalink: taskContext.permalink,
            }
          : null,
      });

      if (created && created.is_running) {
        runningEntry = created;
        onRunningChange(true, created);
      }
      state = transition(state, { type: 'SAVED' });
      close();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'FAIL' });
    }
  }

  async function handleSaveSettings(accountId, accessToken) {
    errorMessage = '';
    try {
      config = await saveConfig({ accountId, accessToken });
      dispatch({ type: 'SAVED' });
      await loadData();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'FAIL' });
    }
  }

  function renderDialog(bodyBuilder, showSettingsBtn = true) {
    clearContent();
    const backdrop = createEl(doc, 'div', { className: 'backdrop' });
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) {
        close();
      }
    });

    const dialog = createEl(doc, 'div', {
      className: 'dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Track time in Harvest',
    });

    const header = createEl(doc, 'div', { className: 'header' });
    header.appendChild(createEl(doc, 'h2', { className: 'title' }, 'Harvest Time Tracker'));

    const headerActions = createEl(doc, 'div', { className: 'header-actions' });
    if (showSettingsBtn) {
      const settingsBtn = createEl(doc, 'button', { type: 'button', className: 'icon-btn' }, 'Settings');
      settingsBtn.addEventListener('click', () => dispatch({ type: 'OPEN_SETTINGS' }));
      headerActions.appendChild(settingsBtn);
    }
    const closeBtn = createEl(
      doc,
      'button',
      { type: 'button', className: 'close-btn', 'aria-label': 'Close', title: 'Close' },
      '\u00d7'
    );
    closeBtn.addEventListener('click', close);
    headerActions.appendChild(closeBtn);
    header.appendChild(headerActions);

    const body = createEl(doc, 'div', { className: 'body' });
    bodyBuilder(body);

    dialog.appendChild(header);
    dialog.appendChild(body);
    backdrop.appendChild(dialog);
    shadow.appendChild(backdrop);
  }

  function render() {
    if (state === MODAL_STATE.IDLE || !shadow) {
      return;
    }

    if (state === MODAL_STATE.LOADING || state === MODAL_STATE.SAVING) {
      const label = state === MODAL_STATE.SAVING ? 'Saving to Harvest...' : 'Loading Harvest projects...';
      renderDialog(body => {
        body.appendChild(createEl(doc, 'p', { className: 'hint' }, label));
      }, false);
      return;
    }

    if (state === MODAL_STATE.SETTINGS) {
      authFrame = null;
      renderDialog(body => {
        const signInBtn = createEl(
          doc,
          'button',
          { type: 'button', className: 'btn btn--primary' },
          'Sign in with Harvest'
        );
        signInBtn.addEventListener('click', () => dispatch({ type: 'OPEN_SIGN_IN' }));
        body.appendChild(signInBtn);

        body.appendChild(
          createEl(
            doc,
            'p',
            { className: 'hint' },
            'Uses Harvest web login (no API key needed). If Asana CSP blocks the frame, use a Personal Access Token below.'
          )
        );
        body.appendChild(createEl(doc, 'hr', { className: 'divider' }));

        const tokenHint = createEl(doc, 'p', { className: 'hint' });
        tokenHint.appendChild(doc.createTextNode('Get your Account ID and Personal Access Token at '));
        tokenHint.appendChild(
          createEl(
            doc,
            'a',
            {
              href: 'https://id.getharvest.com/developers',
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            'id.getharvest.com/developers'
          )
        );
        tokenHint.appendChild(doc.createTextNode('.'));
        body.appendChild(tokenHint);

        const acctField = createEl(doc, 'div', { className: 'field' });
        acctField.appendChild(createEl(doc, 'label', { for: 'fah-account-id' }, 'Account ID'));
        const acctInput = createEl(doc, 'input', {
          id: 'fah-account-id',
          type: 'text',
          placeholder: '1234567',
          value: config ? config.accountId : '',
        });
        acctField.appendChild(acctInput);

        const tokenField = createEl(doc, 'div', { className: 'field' });
        tokenField.appendChild(createEl(doc, 'label', { for: 'fah-token' }, 'Personal Access Token'));
        const tokenInput = createEl(doc, 'input', {
          id: 'fah-token',
          type: 'password',
          placeholder: 'Paste token',
          value: config ? config.accessToken : '',
        });
        tokenField.appendChild(tokenInput);

        const footer = createEl(doc, 'div', { className: 'footer' });
        const cancelBtn = createEl(doc, 'button', { type: 'button', className: 'btn' }, 'Cancel');
        cancelBtn.addEventListener('click', close);
        const saveBtn = createEl(doc, 'button', { type: 'button', className: 'btn btn--primary' }, 'Save token');
        saveBtn.addEventListener('click', () => {
          void handleSaveSettings(acctInput.value, tokenInput.value);
        });
        footer.appendChild(cancelBtn);
        footer.appendChild(saveBtn);

        body.appendChild(acctField);
        body.appendChild(tokenField);
        body.appendChild(footer);
      }, false);
      return;
    }

    if (state === MODAL_STATE.SIGN_IN) {
      renderDialog(body => {
        const iframe = createEl(doc, 'iframe', {
          className: 'auth-frame',
          src: buildTimerUrl(taskContext),
          title: 'Harvest Time Tracker',
        });
        authFrame = iframe;
        body.appendChild(iframe);

        const footer = createEl(doc, 'div', { className: 'footer footer--split' });
        const fallbackBtn = createEl(
          doc,
          'button',
          { type: 'button', className: 'link-btn' },
          'Use API token instead'
        );
        fallbackBtn.addEventListener('click', () => {
          authFrame = null;
          dispatch({ type: 'OPEN_SETTINGS' });
        });
        const cancelBtn = createEl(doc, 'button', { type: 'button', className: 'btn' }, 'Close');
        cancelBtn.addEventListener('click', close);
        footer.appendChild(fallbackBtn);
        footer.appendChild(cancelBtn);
        body.appendChild(footer);
      }, false);
      return;
    }

    if (state === MODAL_STATE.ERROR) {
      renderDialog(body => {
        const banner = createEl(doc, 'div', { className: 'banner banner--error' });
        banner.appendChild(createEl(doc, 'span', {}, errorMessage || 'Unknown error.'));
        body.appendChild(banner);

        const footer = createEl(doc, 'div', { className: 'footer' });
        const settingsBtn = createEl(doc, 'button', { type: 'button', className: 'btn' }, 'Settings');
        settingsBtn.addEventListener('click', () => dispatch({ type: 'OPEN_SETTINGS' }));
        const retryBtn = createEl(doc, 'button', { type: 'button', className: 'btn btn--primary' }, 'Retry');
        retryBtn.addEventListener('click', () => {
          dispatch({ type: 'RETRY' });
          void loadData();
        });
        footer.appendChild(settingsBtn);
        footer.appendChild(retryBtn);
        body.appendChild(footer);
      }, false);
      return;
    }

    renderDialog(body => {
      if (runningEntry) {
        const banner = createEl(doc, 'div', { className: 'banner banner--running' });
        const projectName = runningEntry.project ? runningEntry.project.name : 'Timer';
        const text = `Running: ${projectName} (${formatHoursInput(runningEntry.hours)})`;
        banner.appendChild(createEl(doc, 'span', {}, text));
        const stopBtn = createEl(doc, 'button', { type: 'button', className: 'btn btn--danger' }, 'Stop');
        stopBtn.addEventListener('click', () => {
          void handleStop(runningEntry.id);
        });
        banner.appendChild(stopBtn);
        body.appendChild(banner);
      }

      if (taskEntry && !taskEntry.is_running) {
        const banner = createEl(doc, 'div', { className: 'banner banner--running' });
        const text = `Previous entry for this task: ${formatHoursInput(taskEntry.hours)}`;
        banner.appendChild(createEl(doc, 'span', {}, text));
        const restartBtn = createEl(doc, 'button', { type: 'button', className: 'btn btn--primary' }, 'Restart');
        restartBtn.addEventListener('click', () => {
          void handleRestart(taskEntry.id);
        });
        banner.appendChild(restartBtn);
        body.appendChild(banner);
      }

      const projectField = createEl(doc, 'div', { className: 'field' });
      projectField.appendChild(createEl(doc, 'label', { for: 'fah-project' }, 'Project'));
      const projectSelect = createEl(doc, 'select', { id: 'fah-project' });
      for (const proj of projects) {
        const label = proj.clientName ? `${proj.clientName} - ${proj.projectName}` : proj.projectName;
        const opt = createEl(doc, 'option', { value: String(proj.projectId) }, label);
        projectSelect.appendChild(opt);
      }
      if (taskEntry && taskEntry.project) {
        projectSelect.value = String(taskEntry.project.id);
      } else if (taskContext && taskContext.projectName) {
        const match = projects.find(
          p => p.projectName.toLowerCase() === taskContext.projectName.toLowerCase()
        );
        if (match) {
          projectSelect.value = String(match.projectId);
        } else if (lastProjectId) {
          projectSelect.value = String(lastProjectId);
        }
      } else if (lastProjectId) {
        projectSelect.value = String(lastProjectId);
      }
      projectField.appendChild(projectSelect);

      const taskField = createEl(doc, 'div', { className: 'field' });
      taskField.appendChild(createEl(doc, 'label', { for: 'fah-task' }, 'Task'));
      const taskSelect = createEl(doc, 'select', { id: 'fah-task' });
      taskField.appendChild(taskSelect);

      function populateTasks() {
        taskSelect.textContent = '';
        const selected = projects.find(p => String(p.projectId) === projectSelect.value) || projects[0];
        if (!selected) {
          return;
        }
        for (const task of selected.tasks) {
          taskSelect.appendChild(createEl(doc, 'option', { value: String(task.id) }, task.name));
        }
        if (taskEntry && taskEntry.task && String(selected.projectId) === String(taskEntry.project.id)) {
          taskSelect.value = String(taskEntry.task.id);
        } else if (lastTaskId && selected.tasks.some(t => String(t.id) === String(lastTaskId))) {
          taskSelect.value = String(lastTaskId);
        }
      }

      projectSelect.addEventListener('change', populateTasks);
      populateTasks();

      const notesField = createEl(doc, 'div', { className: 'field' });
      notesField.appendChild(createEl(doc, 'label', { for: 'fah-notes' }, 'Notes'));
      const notesInput = createEl(doc, 'textarea', { id: 'fah-notes' });
      notesInput.value = buildTaskNotes(taskContext);
      notesField.appendChild(notesInput);

      const hoursField = createEl(doc, 'div', { className: 'field' });
      hoursField.appendChild(createEl(doc, 'label', { for: 'fah-hours' }, 'Hours (leave blank to start timer)'));
      const hoursInput = createEl(doc, 'input', {
        id: 'fah-hours',
        type: 'text',
        placeholder: '0:00 or 1.5',
      });
      hoursField.appendChild(hoursInput);

      const footer = createEl(doc, 'div', { className: 'footer' });
      const cancelBtn = createEl(doc, 'button', { type: 'button', className: 'btn' }, 'Cancel');
      cancelBtn.addEventListener('click', close);
      const submitBtn = createEl(
        doc,
        'button',
        { type: 'button', className: 'btn btn--primary' },
        'Start / Log'
      );
      submitBtn.addEventListener('click', () => {
        if (!projectSelect.value || !taskSelect.value) {
          errorMessage = 'Select a Harvest project and task.';
          dispatch({ type: 'FAIL' });
          return;
        }
        void handleStartOrLog(projectSelect.value, taskSelect.value, notesInput.value, hoursInput.value);
      });
      footer.appendChild(cancelBtn);
      footer.appendChild(submitBtn);

      body.appendChild(projectField);
      body.appendChild(taskField);
      body.appendChild(notesField);
      body.appendChild(hoursField);
      body.appendChild(footer);
    });
  }

  return {
    open,
    close,
    getState: () => state,
  };
}

module.exports = {
  MODAL_STATE,
  createModalController,
  transition,
};
