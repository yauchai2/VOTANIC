const app = document.querySelector('#xrcc');
const tooltip = document.querySelector('#tooltip');
const announcement = document.querySelector('#announcement');
const setupPrompt = await fetch('./setup-prompt.txt').then(response => {
  if (!response.ok) throw new Error('Could not load the XRCC setup prompt.');
  return response.text();
});

const files = {
  logo:'8b371.svg', minimize:'8d412.svg', restore:'85595.svg', close:'6dec9.svg', pet:'3621f.png',
  dismiss:'00331.svg', warning:'c3374.svg', info:'35cd7.svg',
  spinner:'3c9dc.svg', checked:'4ba35.svg', settings:'settings-heading.svg', display:'de9c4.svg',
  control:'a5012.svg', edit:'settings-edit.svg', network:'859e3.svg', sketchfab:'settings-sketchfab.svg', security:'settings-security.svg',
  license:'f9d98.svg', devices:'settings-devices.svg', connections:'f08ec.svg', watermark:'6c57a.svg',
  settingsClose:'8cd3a.svg', modeInfo:'f5f1c.svg', resolutionInfo:'22d81.svg', fpsInfo:'e1316.svg',
  preferenceInfo:'0c5ab.svg', hiddenPetInfo:'22f0a.svg',
};
const tips = {
  port:'Local port used by your AI client. Range: 1024–65535.',
  setup:'Copy the full prompt into your AI client to connect it to XRCC.',
  mcp:'Open the MCP panel.',
  serverOn:'The MCP server is running on this PC.',
  awaiting:'XRCC is waiting for the first valid request from your AI client.',
  off:'Enable MCP to allow local AI tools to access XRCC.',
  stop:'Disable access for local AI tools.',
  dismiss:'Close this XRA message.',
  pet:'Right-click for XRA options.',
  style:'Change how XRA looks in XRCC.',
  mode:'Choose how XRCC appears on your display.',
  resolution:'Choose the XRCC window or display resolution.',
  fps:'Limit the frame rate to reduce GPU usage.',
  updates:'Show a notification when an XRCC update is available.',
  settingsClose:'Close Settings.',close:'Close XRCC.',minimize:'Minimize XRCC.',restore:'Restore the XRCC window.',
};
const tooltipWidths = {
  port:320, setup:344, mcp:156, serverOn:300, awaiting:344, off:276, stop:216,
  dismiss:204, pet:186, style:226, mode:260, resolution:280, fps:248, updates:318,
  settingsClose:118, close:104, minimize:116, restore:174,
};
const risk = 'While MCP is on, any program on this PC can access XRCC. AI edits can’t be undone in XRCC. Save first and work on a copy.';
const noRequest = 'No request received yet. Check your AI client’s workspace and port, then send a read-only request.';
const copyFeedbackMs = 2000;
const params = new URLSearchParams(location.search);
if (params.has('simulate')) {
  const url = new URL(location.href);
  url.searchParams.delete('simulate');
  history.replaceState(history.state, '', url);
}
const styles = ['Modern','Future','Pixel'];
const screens = {
  A1:{surface:null}, A2:{surface:'consent'}, A3:{surface:'setup',enabled:true},
  A4:{surface:'wait',enabled:true,copied:true,hasCopied:true}, A5:{surface:'handoff',enabled:true,verified:true},
  A6:{surface:'wait',enabled:true,helpVisible:true,hasCopied:true}, A7:{surface:'mascot-status',enabled:true,verified:true},
  B1:{surface:'panel',enabled:false}, B2:{surface:'panel',enabled:true},
  B3:{surface:'panel',enabled:true,waiting:true,copied:true,hasCopied:true},
  B4:{surface:'panel',enabled:true,verified:true}, B6:{surface:'panel',enabled:true,helpVisible:true,hasCopied:true},
  B7:{surface:'panel',enabled:true,verified:true,workspace:'online'},
  B8:{surface:'panel',enabled:true,fault:'port'}, B9:{surface:'panel',enabled:true,verified:true,fault:'busy'},
  B10:{surface:'guide',enabled:true}, C1:{workspace:'editor',enabled:true,verified:true,menu:'pet'},
  C2:{surface:'settings',enabled:true}, C3:{surface:'panel',workspace:'editor',enabled:true,verified:true},
  C4:{surface:'settings',enabled:true,fault:'port',portError:'Port 8888 is already in use. Enter a different port.'},
};

function readPreference(key, fallback) {
  try {
    const value = localStorage.getItem('xrcc-mcp:' + key);
    return value === null ? fallback : JSON.parse(value);
  } catch { return fallback; }
}
function savePreference(key, value) {
  try { localStorage.setItem('xrcc-mcp:' + key, JSON.stringify(value)); } catch { /* Private mode. */ }
}
const state = {
  surface:null, workspace:'home', fault:null, simulationOpen:false,
  enabled:readPreference('enabled',false), consent:readPreference('consent',false), verified:false,
  waiting:false, helpVisible:false, copied:false, hasCopied:false, copyError:false,
  defaultXra:readPreference('defaultXra',readPreference('showPet',true)), xraOverride:null,
  petStyle:readPreference('petStyle','Pixel'), port:readPreference('port',8888), portError:'',
  menu:null, previousSurface:null, settingsTab:'MCP', displayMode:'Window',
  resolution:'1920 x 1080 ( Recommended)', language:'English', capFps:false, updateNotices:false,
  ...screens[params.get('screen')],
};
const xraVisible = () => state.enabled && (state.xraOverride ?? state.defaultXra);
function serviceStatus() {
  if (!state.enabled) return 'Off';
  if (state.workspace==='online') return 'Suspended';
  if (state.fault==='port') return 'Error';
  if (state.fault==='busy') return 'Busy';
  return 'On';
}
let copyTimer;
let waitTimer;
let tooltipTimer;
let tooltipTrigger;

const esc = text => String(text).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const image = name => '<img src="./assets/' + files[name] + '" alt="">';
const labelWithInfo = (label, key, icon = 'info') =>
  esc(label)+'<button class="info" type="button" aria-label="'+esc(label)+' help" data-tip="'+key+'" data-focus="tip-'+key+'">'+image(icon)+'</button>';
const promptText = () => setupPrompt.replace('127.0.0.1:8888','127.0.0.1:' + state.port).trim();
const action = (label,name,kind='secondary') =>
  '<button class="action '+kind+'" type="button" data-action="'+name+'">'+label+'</button>';
const toggle = (checked,name,label,tip='') =>
  '<button class="switch" type="button" role="switch" aria-checked="'+checked+'" aria-label="'+label+'" data-action="'+name+'"'+(tip?' data-tip="'+tip+'"':'')+'><span class="switch-knob" aria-hidden="true"></span></button>';
const alert = (text,tone='warning') => '<div class="alert '+tone+'" role="note"><span class="alert-icon">'+image('warning')+'</span><p>'+text+'</p></div>';

function statusBadge(status) {
  const dot = status==='On'?'<span class="dot" aria-hidden="true"></span>':'';
  const tip = status==='On'?' tabindex="0" data-tip="serverOn"':'';
  return '<span class="badge '+status.toLowerCase()+'"'+tip+'>'+dot+status+'</span>';
}

function appBar() {
  const editor = state.workspace==='editor';
  const status = serviceStatus();
  return '<header class="titlebar'+(editor?' editor-bar':'')+'"><div class="app-mark" aria-label="XRCC">'
    +(editor?'XRCC':image('logo'))+'</div><nav class="menu-items" aria-label="Application menu">'
    +['File','Project','Edit','View','Help'].map(name => {
      const menu = name==='Help'?'help':name.toLowerCase()+'-menu';
      return '<button class="menu-item" type="button" data-action="'+menu+'" aria-expanded="'+(state.menu===menu)+'">'+name+'</button>';
    }).join('')+'</nav>'+(editor?'<div class="editor-tabs">Edit <span>Behaviour</span></div>':'')
    +'<div class="window-tools">'
    +'<button class="mcp-button" type="button" data-action="open-panel" data-tip="mcp" aria-expanded="'+(state.surface==='panel')+'">MCP</button>'
    +(status==='Off'?'':statusBadge(status))
    +(editor?'<div class="editor-tools" aria-hidden="true"><img src="./assets/editor-ai-agent.svg" alt=""><span>Play in PC</span><span>Save</span></div>'
      :['minimize','restore','close'].map(name => '<button class="window-button" type="button" data-action="window-'+name+'" aria-label="'+tips[name]+'" data-tip="'+name+'">'+image(name)+'</button>').join(''))
    +'</div></header>';
}

function workspace() {
  if (state.workspace==='editor') {
    return '<div class="editor"><aside><h2>Scene</h2><p>First scene</p><h3>Hierarchy</h3><p>Cube</p></aside>'
      +'<img class="viewport" src="./assets/editor-first-scene.png" alt="Cube in the first scene">'
      +'<aside><h2>Inspector</h2><p>Cube</p><h3>Transform</h3><p>Position</p><p>Rotation</p><p>Scale</p></aside>'
      +'<footer>Local workspace</footer></div>';
  }
  const projects = [['Whac-A-Mole','whac-a-mole'],['Training lab','training-lab'],['Whac-a-Thief','whac-a-thief']];
  return '<div class="home"><img class="home-logo" src="./assets/home-votanic.svg" alt="VOTANIC">'
    +'<section class="home-welcome"><div><h2>Welcome to XRCC</h2><p>Create a project or open one from your workspace.</p>'
    +'<div class="actions">'+action('Create new','open-editor','primary')+action('Open file','open-editor')+'</div></div>'
    +'<img src="./assets/home-forest-cabin.png" alt=""></section>'
    +'<div class="projects-heading"><h2>Your projects</h2><span>Recently opened</span></div><div class="projects">'
    +projects.map(([name,slug])=>'<button type="button" class="project-card" data-action="open-editor" data-focus="'+slug+'"><img src="./assets/home-'+slug+'.png" alt=""><strong>'+name+'</strong><span>Local project</span></button>').join('')
    +'</div></div>';
}

function appMenu() {
  const menu = state.menu;
  if (!['file-menu','project-menu','edit-menu','view-menu','help'].includes(menu)) return '';
  const entries = menu==='help'
    ? ['Tutorials…','About XRCC','Release Notes','Shortcut List','My Settings','Feature Requests/Bug Reports','Sign in Sketchfab']
    : ['My Settings'];
  return '<div class="help-menu" aria-label="Application menu">'+entries.map(name =>
    '<button type="button" class="menu-row" data-action="'+(name==='My Settings'?'open-settings':'close-menu')+'">'+esc(name)+(name==='My Settings'?'<span class="shortcut">Ctrl+O</span>':'')+'</button>'
  ).join('')+'</div>';
}

function segmented() {
  return '<div class="segmented" role="group" aria-label="XRA style">'+styles.map(style =>
    '<button type="button" data-action="pet-style" data-style="'+style+'" aria-pressed="'+(state.petStyle===style)+'">'+style+'</button>'
  ).join('')+'</div>';
}

function petControls() {
  if (!xraVisible()) return '';
  const chatOpen = state.surface==='setup'||state.surface==='mascot-status';
  const pet = '<button class="pet" type="button" aria-label="XRA" aria-expanded="'+chatOpen+'" data-action="open-pet-chat" data-tip="pet">'+image('pet')+'</button>';
  if (state.menu!=='pet') return pet;
  return pet+'<div class="pet-menu" aria-label="XRA menu"><div class="pet-menu-style"><p class="style-label">XRA style</p>'+segmented()+'</div>'
    +'<button class="menu-row" type="button" data-action="open-settings">MCP settings</button>'
    +'<button class="menu-row" type="button" data-action="hide-pet">Hide XRA</button></div>';
}

function heading(title, lead, step='', icon='') {
  const art = !icon?'':icon==='spinner'?'<span class="wait">'+image(icon)+'</span>':image(icon);
  return '<div class="dialog-heading"><div class="title-row">'+art+'<h1 id="surface-title">'+title+'</h1>'
    +(step?'<span class="step">'+step+' of 3</span>':'')+'</div><p class="lead">'+lead+'</p></div>';
}

function portRow() {
  return '<form class="port-form"><div class="port-row"><label for="mcp-port">Port</label><div class="port-field">'
    +'<input id="mcp-port" class="port-input" type="text" inputmode="numeric" value="'+esc(state.portDraft??state.port)+'" data-focus="port" aria-invalid="'+!!state.portError+'" aria-describedby="port-help">'
    +'<button class="action primary" type="submit">Apply port</button></div></div>'
    +'<p id="port-help" class="'+(state.portError?'port-error':'lead')+'"'+(state.portError?' role="alert"':'')+'>'
    +esc(state.portError||'Enter a port from 1024 to 65535.')+'</p></form>';
}

function promptSection(inSetup) {
  const caption = inSetup?'<span class="prompt-caption">Connection instructions</span>':'';
  const preview = esc(promptText()).replace(/C:\/\S+/g,'<span class="prompt-path">$&</span>');
  return '<div class="prompt-section"><div class="prompt-header"><span class="info-label">'+labelWithInfo('Setup prompt','setup')+'</span></div>'
    +'<button type="button" class="prompt-preview" data-action="copy" data-focus="copy-preview" aria-label="Copy setup prompt">'
    +caption+'<span class="prompt-text">'+preview+'</span></button>'
    +(state.copyError?'<p class="port-error" role="alert">Could not copy the setup prompt. Try again.</p>':'')+'</div>';
}

function copyActions(leading = '') {
  const label = state.copied?'Copied':state.hasCopied?'Copy again':'Copy prompt';
  const style = state.copied?' copied':state.hasCopied?' again':'';
  return '<div class="actions'+(leading?' split-actions':'')+'">'+leading+'<button type="button" class="action primary copy'+style+'" data-action="copy" data-focus="copy-button">'
    +'<span class="copy-icon" aria-hidden="true"></span><span>'+label+'</span></button></div>';
}

function setupSurface() {
  let content;
  let kind = '';
  if (state.surface==='mascot-status') {
    kind = ' mascot-status';
    content = heading('MCP is on','Continue in your AI client.')
      +'<div class="actions">'+action('Open MCP panel','open-panel','primary')+'</div>';
  } else if (state.surface==='consent') {
    content = heading('Enable MCP','Allow local AI tools to read and edit XRCC projects.','1')
      +alert(risk)+'<div class="actions">'+action('Cancel','cancel')+action('Enable MCP','enable','primary')+'</div>';
  } else if (state.surface==='setup'||state.surface==='wait') {
    const waiting = state.surface==='wait';
    const instruction = waiting?'Send the prompt in your AI client to verify setup.':'Paste this prompt into your AI client and send it.';
    content = heading(waiting?'Waiting for your agent':'Copy the setup prompt',instruction,waiting?'3':'2',waiting?'spinner':'')
      +promptSection(true)+(state.helpVisible&&waiting?alert(noRequest):'')+copyActions();
  } else {
    kind = ' handoff';
    content = heading('Test request received','XRCC received a valid MCP request.','','checked')
      +'<div class="actions">'+action('Close','close-handoff')+action('Open MCP panel','open-panel','primary')+'</div>';
  }
  const close = '<button type="button" class="dismiss" aria-label="Close XRA message" data-action="close-mascot" data-tip="dismiss">'+image('dismiss')+'</button>';
  return '<section class="bubble'+kind+'" aria-labelledby="surface-title">'+content+prototypeControls()+close+'</section>';
}

function mcpPanel() {
  const status = serviceStatus();
  let body;
  if (status==='Off') {
    body = '<p>Enable MCP to let a local AI client work with XRCC.</p>';
  } else if (status==='Suspended') {
    body = alert('MCP is paused while XRCC is online. Return to Offline Home to resume.');
  } else if (status==='Error') {
    body = alert('Port '+state.port+' is already in use. Choose a different port in MCP settings.','critical');
  } else {
    const progress = status==='Busy'?'XRCC is processing an MCP request.'
      :state.helpVisible?'Awaiting agent · Port '+state.port
      :!state.verified?'Awaiting agent. Paste the setup prompt into your AI client.':'';
    body = (progress?'<p>'+progress+'</p>':'')+promptSection(false)
      +(state.helpVisible?alert(noRequest):'')+copyActions(action('Open connection guide','open-guide'));
  }
  const footer = (state.enabled?action(xraVisible()?'Hide XRA':'Show XRA','workspace-xra'):'')
    +(status==='Suspended'?action('Return to Offline Home','offline-home','primary')
      :action('MCP settings','open-settings',status==='Error'?'primary':'secondary'));
  return '<section class="mcp-panel" aria-label="MCP panel">'
    +'<div class="server-header"><div class="status-line"><span>MCP Server</span>'+(state.enabled?statusBadge(status):'')+'</div>'
    +toggle(state.enabled,'mcp-toggle','MCP Server',state.enabled?'stop':'off')+'</div>'
    +body+'<div class="panel-actions">'+footer+'</div>'+prototypeControls()+'</section>';
}

function connectionGuide() {
  return '<section class="mcp-panel" aria-label="Connection guide"><h2 class="guide-title">Connection guide</h2>'
    +'<p>Connect a local AI client using the setup prompt.</p>'+promptSection(false)
    +alert('Open the same XRCC workspace in your AI client. Send a read-only request, such as asking for the current project name.')
    +copyActions(action('Back','open-panel'))+'<div class="panel-actions">'+action('MCP settings','open-settings')+'</div></section>';
}

function canSimulateConnection() {
  return serviceStatus()==='On' && !state.verified && (state.surface==='wait'||state.surface==='panel');
}

function prototypeControls() {
  if (!canSimulateConnection()) return '';
  return '<aside class="prototype-controls" aria-label="Connection simulation"><span>Prototype</span>'
    +action('Simulate agent connection','simulate-connection','primary')+'</aside>';
}

function scenarioControls() {
  const items = state.simulationOpen?'<div class="scenario-actions">'
    +action(state.workspace==='editor'?'Offline Home':'Local Editor',state.workspace==='editor'?'offline-home':'open-editor')
    +action(state.workspace==='online'?'Return to Offline Home':'Online Home',state.workspace==='online'?'offline-home':'online-home')
    +(state.enabled?action(state.fault==='busy'?'Finish request':'Simulate busy','simulate-busy')
      +action(state.fault==='port'?'Clear port conflict':'Simulate port conflict','simulate-port'):'')+'</div>':'';
  return '<aside class="scenario" aria-label="Prototype controls">'+items
    +'<button type="button" class="action secondary" data-action="show-scenarios" aria-expanded="'+state.simulationOpen+'">Prototype scenarios</button></aside>';
}

function settings() {
  const side = [['Display','display'],['Control','control'],['Edit','edit'],['Networking','network'],
    ['Sketchfab','sketchfab'],['Security and Privacy','security'],['Licensing','license'],['Devices','devices'],['Connections','connections'],['MCP','connections']];
  const selects = [
    ['Mode','displayMode',['Window','Full Screen'],'mode','modeInfo'],
    ['Resolution','resolution',['1920 x 1080 ( Recommended)','1600 x 900','1280 x 720'],'resolution','resolutionInfo'],
    ['Language','language',['English']],
  ];
  const fields = selects.map(([name,key,values,tip,icon])=>'<div class="setting-row"><span class="info-label">'+(tip?labelWithInfo(name,tip,icon):name)
    +'</span><span class="select-wrap"><select class="select" aria-label="'+name+'" id="'+key+'" data-setting="'+key+'">'+values.map(value=>'<option'+(state[key]===value?' selected':'')+'>'+esc(value)+'</option>').join('')+'</select></span></div>').join('');
  const mcp = state.settingsTab==='MCP';
  const content = mcp?'<h2 id="settings-section">MCP</h2><p class="lead">Manage the local MCP port and XRA preferences.</p>'
    +'<h3 class="subhead">Connection</h3>'+portRow()+'<h3 class="subhead">XRA</h3>'
    +(state.enabled?'<div class="pet-preferences"><div class="pet-toggle-row"><p class="subhead">Show XRA when MCP is enabled</p>'
      +toggle(state.defaultXra,'toggle-default-xra','Show XRA when MCP is enabled')+'</div>'
      +'<div class="setting-row"><span class="info-label">'+labelWithInfo('XRA style','style','preferenceInfo')+'</span>'+segmented()+'</div></div>'
      +'<p class="lead">Use Show XRA or Hide XRA in the MCP panel for this XRCC session.</p>'
      :'<p class="lead">Enable MCP to manage XRA preferences.</p>')
    :'<h2 id="settings-section">Display</h2><p class="lead">Adjust the configurations that control the appearance of visuals on a screen.</p>'
      +'<p class="subhead">Default</p><div class="settings-fields">'+fields
      +'<div class="checkbox-row"><input type="checkbox" aria-label="Cap FPS" data-setting="capFps" '+(state.capFps?'checked':'')+'><span class="info-label">'+labelWithInfo('Cap FPS','fps','fpsInfo')+'</span></div>'
      +'<div class="checkbox-row"><input type="checkbox" aria-label="Show new version notification" data-setting="updateNotices" '+(state.updateNotices?'checked':'')+'><span class="info-label">'+labelWithInfo('Show new version notification','updates','preferenceInfo')+'</span></div></div>';
  return '<section class="settings" role="dialog" aria-labelledby="settings-title"><header class="settings-header">'+image('settings')
    +'<span id="settings-title" class="heading">My Settings</span><button class="settings-close" type="button" data-action="close-settings" aria-label="Close Settings" data-tip="settingsClose">'+image('settingsClose')+'</button></header>'
    +'<div class="settings-body"><aside class="settings-sidebar" aria-label="Settings categories"><div class="settings-nav">'
    +side.map(([name,icon])=> {
      const inner = image(icon)+'<span>'+name+'</span>';
      if (name!=='Display'&&name!=='MCP') return '<div class="nav-item">'+inner+'</div>';
      return '<button type="button" class="nav-item'+(state.settingsTab===name?' active':'')+'" data-action="settings-tab" data-focus="settings-'+name+'" data-tab="'+name+'" aria-pressed="'+(state.settingsTab===name)+'">'+inner+'</button>';
    }).join('')
    +'</div><div class="settings-watermark">'+image('watermark')+'</div><span class="version">Version 3.1.0</span></aside>'
    +'<section class="settings-content'+(mcp?' mcp-settings':'')+'" aria-labelledby="settings-section">'+content+'</section></div></section>';
}

function render() {
  const active = document.activeElement;
  const focus = active instanceof HTMLElement && app.contains(active)
    ? (active.dataset.focus?'[data-focus="'+CSS.escape(active.dataset.focus)+'"]'
      :active.dataset.action?'[data-action="'+CSS.escape(active.dataset.action)+'"]'+(active.dataset.style?'[data-style="'+CSS.escape(active.dataset.style)+'"]':''):null)
    :null;
  hideTooltip();
  app.dataset.workspace = state.workspace;
  app.innerHTML = appBar()+workspace()+appMenu()+petControls()+scenarioControls()
    +(state.surface==='panel'?mcpPanel():state.surface==='guide'?connectionGuide():state.surface==='settings'?settings():state.surface?setupSurface():'');
  if (focus) app.querySelector(focus)?.focus({preventScroll:true});
  if (active?.id==='mcp-port' && app.querySelector('#mcp-port')?.value===active.value) {
    app.querySelector('#mcp-port').setSelectionRange(active.selectionStart,active.selectionEnd);
  }
}

function startWaiting() {
  clearTimeout(waitTimer);
  state.waiting = true;
  state.helpVisible = false;
  waitTimer = setTimeout(() => {
    if (serviceStatus()!=='On'||state.verified) return;
    state.helpVisible = true;
    if (state.surface==='wait'||state.surface==='panel') render();
  },6000);
}

function resetFeedback() {
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {state.copied=false; render();},copyFeedbackMs);
}

async function copySetup() {
  const prompt = promptText();
  try {
    await navigator.clipboard.writeText(prompt);
    if (prompt!==promptText()) return;
    state.copyError=false;
    state.hasCopied=true;
    state.copied=true;
    if (state.surface==='setup') {
      state.surface='wait';
      startWaiting();
    } else if (state.helpVisible || (state.surface==='panel'&&!state.verified&&!state.waiting)) startWaiting();
    announcement.textContent='Setup prompt copied.';
    resetFeedback();
  } catch {
    clearTimeout(copyTimer);
    state.copied=false;
    state.copyError=true;
  }
  render();
}

function acknowledgeRequest() {
  if (!canSimulateConnection()) return;
  clearTimeout(waitTimer);
  state.verified=true;
  state.waiting=false;
  state.helpVisible=false;
  if (state.surface==='wait') state.surface='handoff';
  announcement.textContent='Test request received.';
  render();
  const result = app.querySelector(state.surface==='handoff'?'#surface-title':'.mcp-panel .badge.on');
  if (result) {
    if (state.surface==='handoff') result.tabIndex=-1;
    result.focus({preventScroll:true});
  }
}

function clearVerification() {
  clearTimeout(waitTimer);
  clearTimeout(copyTimer);
  Object.assign(state,{verified:false,waiting:false,helpVisible:false,copied:false,hasCopied:false,copyError:false});
}

function updatePort(raw) {
  const cleaned = raw.trim();
  const port = Number(cleaned);
  if (!/^\d+$/.test(cleaned)||port<1024||port>65535) {
    state.portDraft=raw;
    state.portError='Enter a port from 1024 to 65535.';
  } else if (state.fault==='port'&&port===state.port) {
    state.portDraft=raw;
    state.portError='Port '+port+' is already in use. Enter a different port.';
  } else {
    state.portDraft=undefined;
    state.portError='';
    if (port!==state.port) {
      state.port=port;
      savePreference('port',port);
      state.fault=null;
      clearVerification();
      if (state.enabled) {
        state.surface='panel';
        startWaiting();
      }
      announcement.textContent='Port applied.';
    }
  }
  render();
  if (state.portError) app.querySelector('#mcp-port')?.focus();
}

function openSettings(tab='MCP') {
  if (state.surface!=='settings') state.previousSurface=state.surface;
  state.menu=null;
  state.surface='settings';
  state.settingsTab=tab;
  state.portDraft=undefined;
  state.portError=state.fault==='port'?'Port '+state.port+' is already in use. Enter a different port.':'';
}
function leaveSurface() {
  if (state.menu) {state.menu=null; return;}
  if (state.surface==='consent') state.surface='panel';
  else if (state.surface==='settings') state.surface=state.previousSurface;
  else if (state.surface==='guide') state.surface='panel';
  else state.surface=null;
}
function enableMcp() {
  state.enabled=true;
  state.consent=true;
  state.fault=null;
  clearVerification();
  savePreference('enabled',true);
  savePreference('consent',true);
  state.surface=serviceStatus()==='Suspended'?'panel':'setup';
}

function setWorkspace(workspace, openPanel=false) {
  state.workspace=workspace;
  state.surface=openPanel?'panel':null;
  state.menu=null;
  if (state.enabled&&!state.verified&&serviceStatus()==='On') startWaiting();
}

app.addEventListener('click',event => {
  const target=event.target;
  const control=target.closest('[data-action]');
  if(!control) {
    const menuChanged = state.menu&&!target.closest('.pet-menu,.help-menu');
    const panelChanged = state.surface==='panel'&&!target.closest('.mcp-panel,.scenario');
    if(menuChanged) state.menu=null;
    if(panelChanged) state.surface=null;
    if(panelChanged||menuChanged) render();
    return;
  }
  const name=control.dataset.action;
  if(name==='copy') {void copySetup(); return;}
  if(name==='simulate-connection') {acknowledgeRequest(); return;}
  if(['file-menu','project-menu','edit-menu','view-menu','help'].includes(name)){
    state.menu=state.menu===name?null:name;
  } else {
    state.menu=null;
    switch(name){
      case 'close-handoff': state.surface=null; break;
      case 'close-mascot': case 'cancel': leaveSurface(); break;
      case 'open-pet-chat':
        if(state.surface==='mascot-status') state.surface=null;
        else if(state.verified&&serviceStatus()==='On') state.surface='mascot-status';
        else state.surface=serviceStatus()==='On'?'setup':'panel';
        break;
      case 'enable': enableMcp(); break;
      case 'open-panel':
        state.surface=state.surface==='panel'?null:'panel';
        if (canSimulateConnection()&&!state.waiting&&!state.helpVisible) startWaiting();
        break;
      case 'open-guide': state.surface='guide'; break;
      case 'mcp-toggle':
        if(state.enabled) {
          state.enabled=false;
          state.fault=null;
          clearVerification();
          savePreference('enabled',false);
        } else if(state.consent) enableMcp();
        else state.surface='consent';
        break;
      case 'open-settings': openSettings(control.closest('.help-menu')?'Display':'MCP'); break;
      case 'close-settings': leaveSurface(); break;
      case 'settings-tab':
        if(control.dataset.tab!==state.settingsTab) {
          const draft=app.querySelector('#mcp-port');
          if (draft) state.portDraft=draft.value;
          state.settingsTab=control.dataset.tab;
        }
        break;
      case 'toggle-default-xra':
        state.defaultXra=!state.defaultXra;
        state.xraOverride=null;
        savePreference('defaultXra',state.defaultXra);
        break;
      case 'workspace-xra': state.xraOverride=!xraVisible(); break;
      case 'hide-pet':
        state.xraOverride=false;
        if(state.surface==='mascot-status') state.surface=null;
        break;
      case 'pet-style':
        state.petStyle=control.dataset.style; savePreference('petStyle',state.petStyle);
        if(control.closest('.pet-menu')) state.menu='pet';
        break;
      case 'show-scenarios': state.simulationOpen=!state.simulationOpen; break;
      case 'open-editor': setWorkspace('editor'); break;
      case 'online-home': setWorkspace('online',true); break;
      case 'offline-home': setWorkspace('home',state.surface==='panel'); break;
      case 'simulate-busy':
        state.fault=state.fault==='busy'?null:'busy';
        if(state.workspace==='online') state.workspace='home';
        if(state.fault==='busy') { state.helpVisible=false; clearTimeout(waitTimer); state.waiting=false; }
        else if(!state.verified) startWaiting();
        state.surface='panel';
        break;
      case 'simulate-port':
        if(state.fault==='port') { state.fault=null; startWaiting(); }
        else { clearVerification(); state.fault='port'; }
        if(state.workspace==='online') state.workspace='home';
        state.surface='panel';
        break;
      case 'window-close': leaveSurface(); break;
      case 'window-minimize': case 'window-restore': break;
    }
  }
  render();
});
app.addEventListener('submit',event => {
  if (!event.target.matches('.port-form')) return;
  event.preventDefault();
  updatePort(event.target.querySelector('#mcp-port').value);
});
app.addEventListener('input',event => {
  if(event.target.id==='mcp-port') state.portDraft=event.target.value;
});
app.addEventListener('contextmenu',event => {
  if(!event.target.closest('.pet')) return;
  event.preventDefault();
  state.menu=state.menu==='pet'?null:'pet';
  render();
});
app.addEventListener('change',event => {
  const input=event.target;
  if(input.dataset.setting) state[input.dataset.setting]=input.type==='checkbox'?input.checked:input.value;
});
document.addEventListener('keydown',event => {
  const target=event.target;
  if((event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))&&target.closest?.('.pet')) {event.preventDefault(); state.menu=state.menu==='pet'?null:'pet'; render(); return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='o') {event.preventDefault(); openSettings('Display'); render(); return;}
  if(event.key==='Escape') {
    if(!tooltip.hidden) hideTooltip();
    else {leaveSurface(); render();}
    return;
  }
  if(!event.repeat&&!event.ctrlKey&&!event.metaKey&&event.key.toLowerCase()==='v'&&!target.matches?.('input,textarea,select')) acknowledgeRequest();
});

function hideTooltip() {
  clearTimeout(tooltipTimer);
  tooltip.hidden=true;
  tooltipTrigger?.removeAttribute('aria-describedby');
  tooltipTrigger=null;
}
function showTooltip(trigger) {
  hideTooltip();
  const key=trigger.dataset.tip;
  if(!tips[key]) return;
  tooltipTrigger=trigger;
  tooltipTimer=setTimeout(() => {
    if(!trigger.isConnected) return;
    tooltip.textContent=tips[key];
    tooltip.style.width=tooltipWidths[key]?tooltipWidths[key]+'px':'';
    tooltip.hidden=false;
    trigger.setAttribute('aria-describedby','tooltip');
    const rect=trigger.getBoundingClientRect();
    const above=key==='pet'||(rect.bottom+8+tooltip.offsetHeight>innerHeight&&rect.top>tooltip.offsetHeight+8);
    const mid=rect.left+rect.width/2;
    const left=Math.max(8,Math.min(innerWidth-tooltip.offsetWidth-8,mid-tooltip.offsetWidth/2));
    tooltip.classList.toggle('above',above);
    tooltip.style.left=left+'px';
    tooltip.style.top=(above?rect.top-tooltip.offsetHeight-8:rect.bottom+8)+'px';
    tooltip.style.setProperty('--tip-arrow',Math.max(8,Math.min(tooltip.offsetWidth-8,mid-left))+'px');
  },250);
}
app.addEventListener('pointerover',event => {
  const element=event.target.closest('[data-tip]');
  if(element&&!element.contains(event.relatedTarget)) showTooltip(element);
});
app.addEventListener('pointerout',event => {
  const element=event.target.closest('[data-tip]');
  if(element===tooltipTrigger&&!element?.contains(event.relatedTarget)) hideTooltip();
});
app.addEventListener('focusin',event => {
  const element=event.target.closest('[data-tip]');
  if(element) showTooltip(element);
});
app.addEventListener('focusout',event => {
  if(event.target===tooltipTrigger) hideTooltip();
});
window.addEventListener('resize',hideTooltip);

if(state.copied) resetFeedback();
if((state.waiting||state.surface==='wait'||canSimulateConnection())&&!state.helpVisible) startWaiting();
render();
