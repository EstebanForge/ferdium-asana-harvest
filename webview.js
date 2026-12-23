'use strict';

const path = require('node:path');
const {
  SELECTORS,
  findTaskPane,
  findTaskToolbar,
  getCurrentTaskContext,
} = require('./lib/asana-dom');
const { createModalController } = require('./lib/modal');

const TIMER_BUTTON_ID = 'harvest-asana-timer';
const SVG_NS = 'http://www.w3.org/2000/svg';

const CIRCLE_PATH =
  'M16 32.09C8.28 32.09 2 25.81 2 18.09C2 14.57 3.31 11.34 5.46 8.88L3.29 6.71C2.9 6.32 2.9 5.69 3.29 5.3C3.68 4.91 4.31 4.91 4.7 5.3L6.88 7.48C9.33 5.37 12.52 4.1 16 4.1C19.48 4.1 22.67 5.38 25.12 7.48L27.3 5.3C27.69 4.91 28.32 4.91 28.71 5.3C29.1 5.69 29.1 6.32 28.71 6.71L26.54 8.88C28.7 11.34 30 14.57 30 18.09C30 25.81 23.72 32.09 16 32.09ZM16 6.09C9.38 6.09 4 11.47 4 18.09C4 24.71 9.38 30.09 16 30.09C22.62 30.09 28 24.71 28 18.09C28 11.47 22.61 6.09 16 6.09ZM19 2H13C12.45 2 12 1.55 12 1C12 0.45 12.45 0 13 0H19C19.55 0 20 0.45 20 1C20 1.55 19.55 2 19 2Z';
const HAND_PATH =
  'M15 9C15 8.44771 15.4477 8 16 8V8C16.5523 8 17 8.44772 17 9V18C17 18.5523 16.5523 19 16 19V19C15.4477 19 15 18.5523 15 18V9Z';

function createClockSvg(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 32 32');

  const group = doc.createElementNS(SVG_NS, 'g');

  const circle = doc.createElementNS(SVG_NS, 'path');
  circle.setAttribute('class', 'circle');
  circle.setAttribute('d', CIRCLE_PATH);

  const minuteHand = doc.createElementNS(SVG_NS, 'path');
  minuteHand.setAttribute('class', 'asana-minute-hand');
  minuteHand.setAttribute('d', HAND_PATH);

  const hourHand = doc.createElementNS(SVG_NS, 'path');
  hourHand.setAttribute('class', 'asana-hour-hand');
  hourHand.setAttribute('d', HAND_PATH);

  group.appendChild(circle);
  group.appendChild(minuteHand);
  group.appendChild(hourHand);
  svg.appendChild(group);
  return svg;
}

function updateTriggerButton(doc, isRunning) {
  const button = doc.getElementById(TIMER_BUTTON_ID);
  if (!button) {
    return;
  }
  button.classList.toggle('running', Boolean(isRunning));
  button.setAttribute('aria-pressed', String(Boolean(isRunning)));
}

function buildTimerButton(doc, taskPane, isRunning, onOpen) {
  const button = doc.createElement('div');
  button.id = TIMER_BUTTON_ID;
  button.role = 'button';
  button.tabIndex = 0;
  button.setAttribute('data-skip-styling', 'true');
  button.setAttribute('title', 'Track time in Harvest');
  button.setAttribute('aria-label', 'Track time in Harvest');
  button.setAttribute('aria-pressed', String(Boolean(isRunning)));
  button.classList.add(
    'harvest-timer',
    'SubtleIconButton',
    'SubtleIconButton--standardTheme',
    'TaskPaneToolbar-button',
    'ThemeableIconButtonPresentation',
    'ThemeableIconButtonPresentation--isEnabled',
    'ThemeableIconButtonPresentation--medium'
  );
  if (isRunning) {
    button.classList.add('running');
  }

  button.appendChild(createClockSvg(doc));

  const trigger = event => {
    event.preventDefault();
    event.stopPropagation();
    const context = getCurrentTaskContext(doc, window.location.href, taskPane);
    if (context) {
      onOpen(context);
    }
  };

  button.addEventListener('click', trigger);
  button.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      trigger(event);
    }
  });

  return button;
}

module.exports = Ferdium => {
  Ferdium.injectCSS(path.join(__dirname, 'service.css'));

  let isRunning = false;

  const modal = createModalController({
    document,
    onRunningChange(running) {
      isRunning = Boolean(running);
      updateTriggerButton(document, isRunning);
    },
  });

  function addTimerToTask(taskPane) {
    const toolbar = findTaskToolbar(taskPane);
    if (!toolbar || toolbar.querySelector(`#${TIMER_BUTTON_ID}`)) {
      return;
    }

    const nativeButton = toolbar.querySelector(SELECTORS.HarvestTimer);
    if (nativeButton) {
      nativeButton.hidden = true;
      nativeButton.classList.remove('harvest-timer');
    }

    const timerButton = buildTimerButton(document, taskPane, isRunning, context => {
      void modal.open(context);
    });

    const copyLinkButton = toolbar.querySelector(SELECTORS.CopyLinkButton);
    if (copyLinkButton && copyLinkButton.parentNode) {
      copyLinkButton.parentNode.insertBefore(timerButton, copyLinkButton.nextSibling);
      return;
    }

    const toolbarControls = toolbar.querySelector(SELECTORS.ToolbarControls);
    if (!toolbarControls) {
      return;
    }
    toolbarControls.prepend(timerButton);
  }

  function addTimerIfOnTask() {
    const taskPane = findTaskPane(document);
    if (taskPane) {
      addTimerToTask(taskPane);
    }
  }

  const observer = new MutationObserver(mutationList => {
    for (const { addedNodes } of mutationList) {
      if (!addedNodes.length) {
        continue;
      }
      for (const addedNode of addedNodes) {
        if (addedNode.nodeType !== 1) {
          continue;
        }
        const matchesWrapper =
          addedNode.matches(SELECTORS.TaskWrapper) ||
          addedNode.querySelector(SELECTORS.TaskWrapper);
        if (!matchesWrapper) {
          continue;
        }
        const taskPane = addedNode.matches(SELECTORS.Task)
          ? addedNode
          : addedNode.querySelector(SELECTORS.Task);
        if (taskPane) {
          addTimerToTask(taskPane);
        }
      }
    }
  });

  function startObserver() {
    observer.observe(document.body, { childList: true, subtree: true });
    addTimerIfOnTask();
  }

  if (document.body) {
    startObserver();
  } else {
    document.addEventListener('DOMContentLoaded', startObserver);
  }

  const getMessages = () => {
    const inboxLink = document.querySelector('.SidebarItemRow--inbox .SidebarItemRow-badge, [aria-label*="Inbox"] .Badge');
    const count = inboxLink ? Ferdium.safeParseInt(inboxLink.textContent) : 0;
    Ferdium.setBadge(count);
  };

  Ferdium.loop(getMessages);
};
