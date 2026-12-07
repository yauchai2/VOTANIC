const app = document.querySelector('#xrcc');
const tooltip = document.querySelector('#tooltip');
const announcement = document.querySelector('#announcement');

const copyFeedbackMs = 2000;
const connectionWaitMs = 20000;
const preferenceKey = 'xrcc-mcp:main-flow';
const files = {
  logo: '8b371.svg', minimize: '8d412.svg', restore: 'window-restore.svg', close: '6dec9.svg',
  info: '35cd7.svg', notice: 'c3374.svg', spinner: '3c9dc.svg',
};
const tips = {
  port: ['Local port used by your AI client. Range: 1024–65535.', 320],
  setup: ['Copy the full prompt into your AI client to connect it to XRCC.', 320],
  mcp: ['Open the MCP panel.', 156],
  serverOn: ['The MCP server is running on this PC.', 300],
  awaiting: ['XRCC is waiting for the first valid request from your AI client.', 344],
  off: ['Enable MCP to allow local AI tools to access XRCC.', 276],
  stop: ['Disable access for local AI tools.', 216],
  close: ['Close XRCC.', 104],
  minimize: ['Minimize XRCC.', 116],
  restore: ['Restore the XRCC window.', 174],
};
const risk = 'While MCP is on, any program on this PC can access XRCC. AI edits can’t be undone in XRCC. Save first and work on a copy.';
const instruction = 'Paste the prompt into your AI client and send it.';
const retryInstruction = 'Retry in your AI client.';
const noRequest = 'No request received yet. Check the workspace and port in your AI client. Then ask your agent to read XRCC status.';

function readPreferences() {
  try {
    const settings = JSON.parse(localStorage.getItem(preferenceKey));
    if (settings && Number.isInteger(settings.port) && settings.port >= 1024 && settings.port <= 65535) {
      return {
        enabled: settings.enabled === true,
        port: settings.port,
        lastVerifiedPort: settings.lastVerifiedPort === settings.port ? settings.port : null,
      };
    }
  } catch {
    // The demo can run with storage disabled.
  }
  return {enabled: false, port: 8888, lastVerifiedPort: null};
}

const state = {
  ...readPreferences(),
  panelOpen: true, agentContacted: false, verified: false, online: false, help: false, reservedPort: null,
  copied: false, hasCopied: false, copyFailed: false, portDraft: null, portError: '',
  scenariosOpen: false,
};
let waitTimer;
let remainingWait = connectionWaitMs;
let waitStarted = 0;
let copyTimer;
let copyRequest = 0;
let tipTimer;
let tipTarget;
let setupPrompt = '';

function savePreferences() {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify({
      enabled: state.enabled,
      port: state.port,
      lastVerifiedPort: state.lastVerifiedPort,
    }));
  } catch {
    // The current session still retains the selection.
  }
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const image = name => '<img src="./assets/' + files[name] + '" alt="">';
const promptText = () => setupPrompt.replace('127.0.0.1:8888', '127.0.0.1:' + state.port);
const conflict = port => 'Port ' + port + ' is already in use. Choose a different port.';
const action = (label, id, kind = 'primary') =>
  '<button class="action ' + kind + '" type="button" data-action="' + id + '">' + label + '</button>';

function serviceState() {
  if (!state.enabled) return 'off';
  if (state.online) return 'suspended';
  if (state.port === state.reservedPort) return 'conflict';
  if (state.verified) return 'on';
  return state.agentContacted ? 'awaiting' : 'ready';
}

function appBar(status) {
  return '<header class="titlebar"><div class="app-mark" aria-label="XRCC">' + image('logo')
    + '</div><nav class="menu-items" aria-label="XRCC application menu"><span>File</span><span>Project</span><span>Edit</span><span>View</span><span>Help</span></nav>'
    + '<div class="window-tools"><button class="mcp-button' + (status === 'on' ? ' verified' : '')
    + '" type="button" data-action="open-panel" data-tip="mcp" aria-expanded="' + state.panelOpen
    + '" aria-controls="mcp-panel"><span class="dot" aria-hidden="true"></span>MCP</button>'
    + ['minimize', 'restore', 'close'].map(name => '<button type="button" class="window-button" data-action="window-'
      + name + '" data-tip="' + name + '" aria-label="' + tips[name][0] + '">' + image(name) + '</button>').join('')
    + '</div></header>';
}

function statusBadge(status) {
  if (status === 'on') {
    return '<span class="badge verified" tabindex="0" data-tip="serverOn"><span class="dot" aria-hidden="true"></span>On</span>';
  }
  if (status === 'awaiting') {
    return '<span class="badge" tabindex="0" data-tip="awaiting">Awaiting agent</span>';
  }
  return status === 'suspended' ? '<span class="badge">Suspended</span>' : '';
}

function info(label, tip) {
  return '<button class="info" type="button" data-tip="' + tip + '" data-focus="info-' + tip
    + '" aria-label="' + label + ' help">' + image('info') + '</button>';
}

function notice(message, tone = 'warning') {
  return '<div class="alert ' + tone + '" role="' + (tone === 'error' ? 'alert' : 'note') + '">'
    + '<span class="alert-icon" aria-hidden="true">' + image('notice') + '</span><p>' + escapeHtml(message) + '</p></div>';
}

function portField(error) {
  return '<div class="port-row"><div class="info-label"><label for="mcp-port">Port</label>' + info('Port', 'port')
    + '</div><form id="port-form"><span class="sr-only" id="port-hint">Enter a port from 1024 to 65535. Press Enter to apply.</span>'
    + '<input id="mcp-port" inputmode="numeric" enterkeyhint="done" autocomplete="off" data-focus="port" value="'
    + escapeHtml(state.portDraft ?? state.port) + '" aria-invalid="' + Boolean(error)
    + '" aria-describedby="port-hint"></form></div>';
}

function setupSection(status) {
  const preview = escapeHtml(promptText()).replace(/C:\/[^\s]+/g, '<span class="prompt-path">$&</span>');
  const retry = state.lastVerifiedPort === state.port && (status === 'ready' || status === 'awaiting');
  return '<div class="prompt-section"><div class="info-label"><span>Setup prompt</span>' + info('Setup prompt', 'setup')
    + '</div><button type="button" class="prompt-preview" data-action="copy" data-focus="prompt-preview" aria-label="Copy setup prompt"'
    + (setupPrompt ? '' : ' disabled') + '><span class="prompt-text">' + preview
    + '</span></button><p class="prompt-instruction">' + (retry ? retryInstruction : instruction) + '</p></div>';
}

function copyFooter() {
  const label = state.copied ? 'Copied' : state.hasCopied ? 'Copy again' : 'Copy prompt';
  return '<div class="actions"><button type="button" class="action primary copy' + (state.copied ? ' copied' : '')
    + '" data-action="copy" data-focus="copy-button"' + (setupPrompt ? '' : ' disabled')
    + '><span class="copy-icon" aria-hidden="true"></span>' + label + '</button></div>'
    + (state.copyFailed ? notice('Could not copy the setup prompt. Try again.', 'error') : '');
}

function panel(status) {
  const spin = status === 'suspended' || status === 'awaiting';
  const header = '<div class="server-header"><div class="status-line">' + (spin ? '<span class="wait" aria-hidden="true">'
    + image('spinner') + '</span>' : '') + '<span>MCP Server</span>' + statusBadge(status)
    + '</div><button class="switch" type="button" role="switch" aria-checked="' + state.enabled
    + '" aria-label="MCP Server" data-action="mcp-toggle" data-tip="' + (state.enabled ? 'stop' : 'off')
    + '"><span class="switch-knob" aria-hidden="true"></span></button></div>';
  let body;
  if (status === 'off') {
    body = '<p>Enable MCP so an AI client can work with XRCC.</p>' + notice(risk);
  } else if (status === 'suspended') {
    body = notice('MCP is paused while XRCC is online. Return to Offline Home to resume.')
      + '<div class="actions">' + action('Return to Offline Home', 'offline-home') + '</div>';
  } else {
    const error = state.portError || (status === 'conflict' ? conflict(state.port) : '');
    body = portField(error) + (error ? notice(error, 'error') : '') + setupSection(status)
      + (status === 'awaiting' && state.help ? notice(noRequest) : '') + copyFooter();
  }
  return '<section id="mcp-panel" class="mcp-panel" aria-label="MCP panel">' + header + body + '</section>';
}

function connectionDemo(status) {
  if (status !== 'ready' && status !== 'awaiting') return '';
  const label = status === 'awaiting' ? 'Simulate successful verification' : 'Simulate agent request';
  return '<aside class="connection-demo" aria-label="Connection simulation">' + action(label, 'advance-connection') + '</aside>';
}

function scenarioControls() {
  const scenarios = state.scenariosOpen ? '<div class="scenario-actions">'
    + action(state.online ? 'Offline Home' : 'Online Home', state.online ? 'offline-home' : 'online-home', 'secondary')
    + (state.enabled && !state.online ? action(state.reservedPort === null ? 'Simulate port conflict' : 'Clear port conflict',
      'simulate-conflict', 'secondary') : '')
    + action('Reset prototype', 'reset', 'secondary') + '</div>' : '';
  return '<aside class="scenario" aria-label="Prototype controls">' + scenarios
    + '<button class="action secondary" type="button" data-action="scenarios" aria-expanded="' + state.scenariosOpen
    + '">Prototype scenarios</button></aside>';
}

function render() {
  const previous = document.activeElement;
  const within = previous instanceof HTMLElement && app.contains(previous);
  const focus = within ? previous.dataset.focus ? '[data-focus="' + CSS.escape(previous.dataset.focus) + '"]'
    : previous.dataset.action ? '[data-action="' + CSS.escape(previous.dataset.action) + '"]' : '' : '';
  const selection = previous?.id === 'mcp-port' ? [previous.selectionStart, previous.selectionEnd] : null;
  const scroll = app.querySelector('.mcp-panel')?.scrollTop ?? 0;
  const status = serviceState();
  hideTooltip();
  app.dataset.state = status;
  const dock = state.panelOpen ? '<div class="mcp-dock">' + panel(status) + connectionDemo(status) + '</div>' : '';
  app.innerHTML = appBar(status) + '<img class="home-art" src="./assets/home-current.png" alt="" draggable="false">'
    + dock + scenarioControls();
  const sheet = app.querySelector('.mcp-panel');
  if (sheet) sheet.scrollTop = scroll;
  const restored = focus ? app.querySelector(focus) : null;
  restored?.focus({preventScroll: true});
  if (selection && restored?.id === 'mcp-port') restored.setSelectionRange(...selection);
  if (within && !restored) app.querySelector('.mcp-button').focus({preventScroll: true});
}

function pauseWaiting() {
  if (waitTimer === undefined) return;
  clearTimeout(waitTimer);
  waitTimer = undefined;
  remainingWait = Math.max(0, remainingWait - (performance.now() - waitStarted));
}

function resumeWaiting() {
  if (serviceState() !== 'awaiting' || state.help || waitTimer !== undefined) return;
  waitStarted = performance.now();
  waitTimer = setTimeout(() => {
    waitTimer = undefined;
    remainingWait = 0;
    state.help = true;
    render();
  }, remainingWait);
}

function resetWaiting() {
  pauseWaiting();
  remainingWait = connectionWaitMs;
  state.help = false;
  resumeWaiting();
}

function resetCopy() {
  copyRequest++;
  clearTimeout(copyTimer);
  state.copied = false;
  state.hasCopied = false;
  state.copyFailed = false;
}

async function copyPrompt() {
  if (!setupPrompt) return;
  const request = ++copyRequest;
  try {
    await navigator.clipboard.writeText(promptText());
    if (request !== copyRequest) return;
    clearTimeout(copyTimer);
    state.copied = true;
    state.hasCopied = true;
    state.copyFailed = false;
    announcement.textContent = 'Setup prompt copied.';
    copyTimer = setTimeout(() => {
      state.copied = false;
      render();
    }, copyFeedbackMs);
  } catch {
    if (request !== copyRequest) return;
    state.copyFailed = true;
  }
  render();
}

function changePort(input) {
  const value = input.value.trim();
  const next = Number(value);
  if (!/^\d+$/.test(value) || next < 1024 || next > 65535) {
    state.portError = 'Enter a port from 1024 to 65535.';
  } else if (next === state.reservedPort) {
    state.portError = conflict(next);
  } else {
    state.portDraft = null;
    state.portError = '';
    if (next !== state.port) {
      state.port = next;
      state.lastVerifiedPort = null;
      state.reservedPort = null;
      state.agentContacted = false;
      state.verified = false;
      savePreferences();
      resetCopy();
      resetWaiting();
      announcement.textContent = 'Port updated. Copy and send the setup prompt again.';
    }
  }
  render();
}

function advanceConnection() {
  const status = serviceState();
  if (status === 'ready') {
    state.agentContacted = true;
    resetWaiting();
    announcement.textContent = 'Agent request received. Awaiting verification.';
  } else if (status === 'awaiting') {
    pauseWaiting();
    state.verified = true;
    state.lastVerifiedPort = state.port;
    state.help = false;
    savePreferences();
    announcement.textContent = 'Test request received. MCP is on.';
  }
}

function toggleServer() {
  state.enabled = !state.enabled;
  state.agentContacted = false;
  state.verified = false;
  state.reservedPort = null;
  state.portError = '';
  state.portDraft = null;
  resetCopy();
  resetWaiting();
  savePreferences();
}

app.addEventListener('submit', event => {
  if (event.target.id !== 'port-form') return;
  event.preventDefault();
  changePort(event.target.querySelector('input'));
});

app.addEventListener('input', event => {
  if (event.target.id === 'mcp-port') state.portDraft = event.target.value;
});

app.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control) {
    if (state.panelOpen && !event.target.closest('.mcp-dock,.scenario,.titlebar')) {
      state.panelOpen = false;
      render();
    }
    return;
  }
  switch (control.dataset.action) {
    case 'open-panel': state.panelOpen = !state.panelOpen; break;
    case 'window-close': state.panelOpen = false; break;
    case 'window-minimize': state.panelOpen = false; break;
    case 'window-restore': state.panelOpen = true; break;
    case 'mcp-toggle': toggleServer(); break;
    case 'copy': void copyPrompt(); return;
    case 'advance-connection': advanceConnection(); break;
    case 'scenarios': state.scenariosOpen = !state.scenariosOpen; break;
    case 'online-home':
      pauseWaiting();
      state.online = true;
      state.panelOpen = true;
      break;
    case 'offline-home':
      state.online = false;
      resumeWaiting();
      break;
    case 'simulate-conflict':
      if (state.reservedPort === null) {
        pauseWaiting();
        state.reservedPort = state.port;
        state.agentContacted = false;
        state.verified = false;
        resetCopy();
      } else {
        state.reservedPort = null;
        resetWaiting();
      }
      state.panelOpen = true;
      state.portError = '';
      state.portDraft = null;
      break;
    case 'reset':
      Object.assign(state, {enabled: false, agentContacted: false, verified: false, online: false, panelOpen: true, port: 8888,
        lastVerifiedPort: null, reservedPort: null, portError: '', portDraft: null, scenariosOpen: false});
      resetCopy();
      resetWaiting();
      savePreferences();
      break;
  }
  render();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (!tooltip.hidden) hideTooltip();
    else if (state.scenariosOpen) { state.scenariosOpen = false; render(); }
    else if (state.panelOpen) { state.panelOpen = false; render(); }
    return;
  }
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target.matches?.('input, textarea, select')) return;
  const letter = event.key.toLowerCase();
  if (letter === 'v' && ['ready', 'awaiting'].includes(serviceState())) {
    advanceConnection();
    render();
  }
});

function hideTooltip() {
  clearTimeout(tipTimer);
  tooltip.hidden = true;
  tipTarget?.removeAttribute('aria-describedby');
  tipTarget = null;
}

function showTooltip(trigger, keyboard = false) {
  hideTooltip();
  const entry = tips[trigger.dataset.tip];
  if (!entry) return;
  tipTarget = trigger;
  tipTimer = setTimeout(() => {
    if (!trigger.isConnected) return;
    tooltip.textContent = entry[0];
    tooltip.style.width = entry[1] + 'px';
    tooltip.hidden = false;
    trigger.setAttribute('aria-describedby', 'tooltip');
    const rect = trigger.getBoundingClientRect();
    const above = rect.bottom + 8 + tooltip.offsetHeight > innerHeight && rect.top > tooltip.offsetHeight + 8;
    const centre = rect.left + rect.width / 2;
    const left = Math.max(8, Math.min(innerWidth - tooltip.offsetWidth - 8, centre - tooltip.offsetWidth / 2));
    tooltip.classList.toggle('above', above);
    tooltip.style.left = left + 'px';
    tooltip.style.top = (above ? rect.top - tooltip.offsetHeight - 8 : rect.bottom + 8) + 'px';
    tooltip.style.setProperty('--tip-arrow', Math.max(8, Math.min(tooltip.offsetWidth - 8, centre - left)) + 'px');
  }, keyboard ? 0 : 250);
}

app.addEventListener('pointerover', event => {
  const node = event.target.closest('[data-tip]');
  if (node && !node.contains(event.relatedTarget)) showTooltip(node);
});
app.addEventListener('pointerout', event => {
  if (tipTarget?.contains(event.target) && !tipTarget.contains(event.relatedTarget)) hideTooltip();
});
app.addEventListener('focusin', event => {
  const node = event.target.closest('[data-tip]');
  if (node?.matches(':focus-visible')) showTooltip(node, true);
});
app.addEventListener('focusout', event => {
  if (event.target === tipTarget) hideTooltip();
});
window.addEventListener('resize', hideTooltip);

const query = new URLSearchParams(location.search);
if (query.has('simulate') || query.has('screen')) {
  const url = new URL(location.href);
  url.searchParams.delete('simulate');
  url.searchParams.delete('screen');
  history.replaceState(history.state, '', url);
}

render();
resumeWaiting();
try {
  const response = await fetch('./setup-prompt.txt');
  if (!response.ok) throw new Error('Setup prompt request failed.');
  setupPrompt = (await response.text()).trim();
} catch {
  state.copyFailed = true;
}
render();
