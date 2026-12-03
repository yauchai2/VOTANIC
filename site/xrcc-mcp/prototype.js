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
  spinner:'3c9dc.svg', checked:'4ba35.svg', settings:'c4e22.svg', display:'de9c4.svg',
  control:'a5012.svg', edit:'9c15a.svg', network:'859e3.svg', sketchfab:'e34d5.svg', security:'5b37a.svg',
  license:'f9d98.svg', devices:'6f5a0.svg', connections:'f08ec.svg', watermark:'6c57a.svg',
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
  dismiss:'Dismiss this welcome message.',
  pet:'Right-click for Pet settings.',
  style:'Change how the Pet looks in XRCC.',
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
const noRequest = 'No request received yet. Check the workspace and port in your AI client. Then ask your agent to read XRCC status.';
const copyFeedbackMs = 2000;
const params = new URLSearchParams(location.search);
if (params.has('simulate')) {
  const url = new URL(location.href);
  url.searchParams.delete('simulate');
  history.replaceState(history.state, '', url);
}
const styles = ['Modern','Future','Pixel'];
const screens = {
  A1:{surface:'welcome'}, A2:{surface:'consent'}, A3:{surface:'setup',enabled:true},
  A4:{surface:'wait',enabled:true,copied:true,hasCopied:true}, A5:{surface:'handoff',enabled:true,verified:true},
  A6:{surface:'wait',enabled:true,helpVisible:true,hasCopied:true}, A7:{surface:'mascot-status',enabled:true,verified:true},
  B1:{surface:'panel',enabled:false},
  B2:{surface:'panel',enabled:true}, B3:{surface:'panel',enabled:true,waiting:true,copied:true,hasCopied:true},
  B4:{surface:'panel',enabled:true,verified:true}, B6:{surface:'panel',enabled:true,waiting:true,helpVisible:true,hasCopied:true},
  C1:{surface:null,menu:'pet',showPet:true}, C2:{surface:'settings',showPet:true}, C3:{surface:'settings',showPet:false},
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
const showPet = readPreference('showPet',true);
const state = {
  surface:showPet?'welcome':null,
  enabled:readPreference('enabled',false), consent:readPreference('consent',false), verified:false,
  waiting:false, helpVisible:false, copied:false, hasCopied:false, copyError:false, showPet,
  petStyle:readPreference('petStyle','Pixel'), port:readPreference('port',8888), portError:'',
  menu:null, previousSurface:null, consentSource:'welcome', displayMode:'Window',
  resolution:'1920 x 1080 ( Recommended)', language:'English', capFps:false, updateNotices:false,
  ...screens[params.get('screen')],
};
let copyTimer;
let waitTimer;
let tooltipTimer;
let tooltipTrigger;
let pointerSelecting = false;
let deferredPortRender = false;

const esc = text => String(text).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const image = name => '<img src="./assets/' + files[name] + '" alt="">';
const labelWithInfo = (label, key, icon = 'info') =>
  esc(label)+'<button class="info" type="button" aria-label="'+esc(label)+' help" data-tip="'+key+'" data-focus="tip-'+key+'">'+image(icon)+'</button>';
const promptText = () => setupPrompt.replace('127.0.0.1:8888','127.0.0.1:' + state.port).trim();
const action = (label,name,kind='secondary') =>
  '<button class="action '+kind+'" type="button" data-action="'+name+'">'+label+'</button>';
const toggle = (checked,name,label,tip='') =>
  '<button class="switch" type="button" role="switch" aria-checked="'+checked+'" aria-label="'+label+'" data-action="'+name+'"'+(tip?' data-tip="'+tip+'"':'')+'><span class="switch-knob" aria-hidden="true"></span></button>';
const alert = text => '<div class="alert" role="note"><span class="alert-icon">'+image('warning')+'</span><p>'+text+'</p></div>';

function appBar() {
  return '<header class="titlebar"><div class="app-mark" aria-label="XRCC">'+image('logo')+'</div>'
    +'<nav class="menu-items" aria-label="Application menu">'
    +['File','Project','Edit','View','Help'].map(name => {
      const menu = name==='Help'?'help':name.toLowerCase()+'-menu';
      return '<button class="menu-item" type="button" data-action="'+menu+'" aria-expanded="'+(state.menu===menu)+'">'+name+'</button>';
    }).join('')+'</nav><div class="window-tools">'
    +'<button class="mcp-button'+(state.verified?' verified':'')+'" type="button" data-action="open-panel" data-tip="mcp" aria-expanded="'+(state.surface==='panel')+'"><span class="dot"></span>MCP</button>'
    +['minimize','restore','close'].map(name => '<button class="window-button" type="button" data-action="window-'+name+'" aria-label="'+tips[name]+'" data-tip="'+name+'">'+image(name)+'</button>').join('')
    +'</div></header>';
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
  return '<div class="segmented" role="group" aria-label="Pet Style">'+styles.map(style =>
    '<button type="button" data-action="pet-style" data-style="'+style+'" aria-pressed="'+(state.petStyle===style)+'">'+style+'</button>'
  ).join('')+'</div>';
}

function petControls() {
  if (!state.showPet) return '';
  const chatOpen = state.surface==='welcome'||state.surface==='mascot-status';
  const pet = '<button class="pet" type="button" aria-label="Pet" aria-expanded="'+chatOpen+'" data-action="open-pet-chat" data-tip="pet">'+image('pet')+'</button>';
  if (state.menu!=='pet') return pet;
  return pet+'<div class="pet-menu" aria-label="Pet menu"><div class="pet-menu-style"><p class="style-label">Pet Style</p>'+segmented()+'</div>'
    +'<button class="menu-row" type="button" data-action="open-settings">Pet Settings</button>'
    +'<button class="menu-row" type="button" data-action="hide-pet">Hide Pet</button></div>';
}

function heading(title, lead, step='', icon='') {
  const art = !icon?'':icon==='spinner'?'<span class="wait">'+image(icon)+'</span>':image(icon);
  return '<div class="dialog-heading"><div class="title-row">'+art+'<h1 id="surface-title">'+title+'</h1>'
    +(step?'<span class="step">'+step+' of 3</span>':'')+'</div><p class="lead">'+lead+'</p></div>';
}

function portRow() {
  return '<div class="port-row"><span class="info-label">'+labelWithInfo('Port','port')+'</span>'
    +'<div class="port-field">'
    +'<input id="mcp-port" class="port-input" type="text" inputmode="numeric" aria-label="Port" value="'+esc(state.portDraft??state.port)+'" data-focus="port" aria-invalid="'+!!state.portError+'"'
    +(state.portError?' aria-describedby="port-error"':'')+'></div></div>'
    +(state.portError?'<p class="port-error" id="port-error" role="alert">'+esc(state.portError)+'</p>':'');
}

function promptSection(inSetup) {
  const caption = inSetup?'<span class="prompt-caption">Connection instructions</span>':'';
  const preview = esc(promptText()).replace(/C:\/\S+/g,'<span class="prompt-path">$&</span>');
  return '<div class="prompt-section"><div class="prompt-header"><span class="info-label">'+labelWithInfo('Setup prompt','setup')+'</span></div>'
    +'<button type="button" class="prompt-preview" data-action="copy" data-focus="copy-preview" aria-label="Copy setup prompt">'
    +caption+'<span class="prompt-text">'+preview+'</span></button>'
    +(state.copyError?'<p class="port-error" role="alert">Could not copy the setup prompt. Try again.</p>':'')+'</div>';
}

function copyActions() {
  const label = state.copied?'Copied':state.hasCopied?'Copy again':'Copy prompt';
  const style = state.copied?' copied':state.hasCopied?' again':'';
  return '<div class="actions"><button type="button" class="action primary copy'+style+'" data-action="copy" data-focus="copy-button">'
    +'<span class="copy-icon" aria-hidden="true"></span><span>'+label+'</span></button></div>';
}

function setupSurface() {
  let content;
  let kind = '';
  if (state.surface==='welcome') {
    kind = ' welcome';
    content = heading('Connect an AI agent','I’m XR. I’ll guide you through setup.')
      +'<div class="actions">'+action('Set up now','start','primary')+action('Later','dismiss')+'</div>';
  } else if (state.surface==='mascot-status') {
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
      +portRow()+promptSection(true)+(state.helpVisible&&waiting?alert(noRequest):'')+copyActions();
  } else {
    kind = ' handoff';
    content = heading('Test request received','XRCC received a valid request from your AI client.','','checked')
      +'<div class="actions">'+action('Close','close-handoff')+action('Open MCP panel','open-panel','primary')+'</div>';
  }
  const close = '<button type="button" class="dismiss" aria-label="Close Mascot message" data-action="close-mascot" data-tip="dismiss">'+image('dismiss')+'</button>';
  return '<section class="bubble'+kind+'" aria-labelledby="surface-title">'+content+prototypeControls()+close+'</section>';
}

function mcpPanel() {
  const status = state.verified?'<span class="dot" aria-hidden="true"></span>On':'Awaiting agent';
  const badge = state.enabled?'<span class="badge'+(state.verified?' verified':'')+'" tabindex="0" data-tip="'+(state.verified?'serverOn':'awaiting')+'">'+status+'</span>':'';
  const spinner = state.waiting&&!state.verified?'<span class="wait">'+image('spinner')+'</span>':'';
  return '<section class="mcp-panel'+(state.enabled?'':' off')+'" aria-label="MCP panel">'
    +'<div class="server-header"><div class="status-line">'+spinner+'<span>MCP Server</span>'+badge+'</div>'
    +toggle(state.enabled,'mcp-toggle','MCP Server',state.enabled?'stop':'off')+'</div>'
    +(state.enabled?portRow()+promptSection(false)+(state.helpVisible?alert(noRequest):'')+copyActions()
      :'<p>Enable MCP so an AI client can work with XRCC.</p>'+alert(risk))
    +prototypeControls()+'</section>';
}

function canSimulateConnection() {
  return state.enabled && !state.verified && (state.surface==='wait'||state.surface==='panel');
}

function prototypeControls() {
  if (!canSimulateConnection()) return '';
  return '<aside class="prototype-controls" aria-label="Prototype controls"><span>Prototype</span>'
    +action('Simulate agent connection','simulate-connection','primary')+'</aside>';
}

function settings() {
  const side = [['Display','display'],['Control','control'],['Edit','edit'],['Networking','network'],
    ['Sketchfab','sketchfab'],['Security and Privacy','security'],['Licensing','license'],['Devices','devices'],['Connections','connections']];
  const selects = [
    ['Mode','displayMode',['Window','Full Screen'],'mode','modeInfo'],
    ['Resolution','resolution',['1920 x 1080 ( Recommended)','1600 x 900','1280 x 720'],'resolution','resolutionInfo'],
    ['Language','language',['English']],
  ];
  const fields = selects.map(([name,key,values,tip,icon])=>'<div class="setting-row"><span class="info-label">'+(tip?labelWithInfo(name,tip,icon):name)
    +'</span><span class="select-wrap"><select class="select" aria-label="'+name+'" id="'+key+'" data-setting="'+key+'">'+values.map(value=>'<option'+(state[key]===value?' selected':'')+'>'+esc(value)+'</option>').join('')+'</select></span></div>').join('');
  return '<section class="settings" role="dialog" aria-labelledby="settings-title"><header class="settings-header">'+image('settings')
    +'<span id="settings-title" class="heading">My Settings</span><button class="settings-close" type="button" data-action="close-settings" aria-label="Close Settings" data-tip="settingsClose">'+image('settingsClose')+'</button></header>'
    +'<div class="settings-body"><aside class="settings-sidebar" aria-label="Settings categories"><div class="settings-nav">'
    +side.map(([name,icon])=>'<div class="nav-item'+(name==='Display'?' active':'')+'">'+image(icon)+'<span>'+name+'</span></div>').join('')
    +'</div><div class="settings-watermark">'+image('watermark')+'</div><span class="version">Version 3.1.0</span></aside>'
    +'<section class="settings-content" aria-labelledby="display-title"><h2 id="display-title">Display</h2>'
    +'<p class="lead">Adjust the configurations that control the appearance of visuals on a screen.</p><p class="subhead">Default</p>'
    +'<div class="settings-fields">'+fields
    +'<div class="checkbox-row"><input type="checkbox" aria-label="Cap FPS" data-setting="capFps" '+(state.capFps?'checked':'')+'><span class="info-label">'+labelWithInfo('Cap FPS','fps','fpsInfo')+'</span></div>'
    +'<div class="checkbox-row"><input type="checkbox" aria-label="Show new version notification" data-setting="updateNotices" '+(state.updateNotices?'checked':'')+'><span class="info-label">'+labelWithInfo('Show new version notification','updates','preferenceInfo')+'</span></div></div>'
    +'<div class="pet-preferences"><div class="pet-toggle-row"><p class="subhead">Show Pet</p>'+toggle(state.showPet,'toggle-pet','Show Pet')+'</div>'
    +'<div class="setting-row"><span class="info-label">'+labelWithInfo('Pet Style','style',state.showPet?'preferenceInfo':'hiddenPetInfo')+'</span>'+segmented()+'</div></div></section></div></section>';
}

function currentScreen() {
  const surface = state.surface;
  if (surface==='settings') return state.showPet?'C2':'C3';
  if (state.menu==='pet') return 'C1';
  if (surface==='panel') return !state.enabled?'B1':state.verified?'B4':state.helpVisible?'B6':state.waiting?'B3':'B2';
  if (surface==='wait') return state.helpVisible?'A6':'A4';
  return ({welcome:'A1',consent:'A2',setup:'A3',handoff:'A5','mascot-status':'A7'})[surface]??'home';
}

function render() {
  deferredPortRender = false;
  const active = document.activeElement;
  const focus = active instanceof HTMLElement && app.contains(active)
    ? (active.dataset.focus?'[data-focus="'+CSS.escape(active.dataset.focus)+'"]'
      :active.dataset.action?'[data-action="'+CSS.escape(active.dataset.action)+'"]'+(active.dataset.style?'[data-style="'+CSS.escape(active.dataset.style)+'"]':''):null)
    :null;
  hideTooltip();
  app.dataset.screen = currentScreen();
  app.innerHTML = appBar()+appMenu()+petControls()
    +(state.surface==='panel'?mcpPanel():state.surface==='settings'?settings():state.surface?setupSurface():'');
  if (focus) app.querySelector(focus)?.focus({preventScroll:true});
}

function startWaiting() {
  clearTimeout(waitTimer);
  state.waiting = true;
  state.helpVisible = false;
  waitTimer = setTimeout(() => {
    if (!state.enabled||state.verified) return;
    state.helpVisible = true;
    if (state.surface==='wait'||state.surface==='panel') render();
  },6000);
}

function resetFeedback() {
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {state.copied=false; render();},copyFeedbackMs);
}

async function copySetup() {
  try {
    await navigator.clipboard.writeText(promptText());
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
  clearTimeout(copyTimer);
  state.copied=false;
  state.verified=true;
  state.waiting=false;
  state.helpVisible=false;
  if (state.surface==='wait') state.surface='handoff';
  announcement.textContent='Test request received.';
  render();
  const result = app.querySelector(state.surface==='handoff'?'#surface-title':'.badge.verified');
  if (result) {
    if (state.surface==='handoff') result.tabIndex=-1;
    result.focus({preventScroll:true});
  }
}

function updatePort(raw) {
  const cleaned = raw.trim();
  const number = Number(cleaned);
  if (!/^\d+$/.test(cleaned)||number<1024||number>65535) {
    state.portDraft=raw; state.portError='Enter a port from 1024 to 65535.'; finishPortUpdate(); return;
  }
  state.portDraft=undefined;
  state.portError='';
  if (number!==state.port) {
    state.port=number;
    savePreference('port',number);
    state.verified=false; state.copied=false; state.hasCopied=false; state.waiting=false; state.helpVisible=false;
    clearTimeout(waitTimer);
    clearTimeout(copyTimer);
    if (state.surface==='wait') state.surface='setup';
  }
  finishPortUpdate();
}

function finishPortUpdate() {
  if (pointerSelecting) deferredPortRender = true;
  else render();
}

document.addEventListener('pointerdown',() => {pointerSelecting = true;},true);
function endPointerSelection() {
  pointerSelecting = false;
  setTimeout(() => {if (deferredPortRender) render();},0);
}
document.addEventListener('pointerup',endPointerSelection,true);
document.addEventListener('pointercancel',endPointerSelection,true);

function openSettings() {
  if (state.surface==='settings') return;
  state.previousSurface=state.surface;
  state.menu=null;
  state.surface='settings';
}
function leaveSurface() {
  if (state.menu) {state.menu=null; return;}
  if (state.surface==='consent'&&state.consentSource==='panel') state.surface='panel';
  else if (state.surface==='settings') state.surface=state.previousSurface;
  else state.surface=null;
}
function enableMcp() {
  state.enabled=true; state.consent=true; state.verified=false; state.waiting=false; state.helpVisible=false; state.copied=false; state.hasCopied=false;
  savePreference('enabled',true);
  savePreference('consent',true);
  state.surface=state.consentSource==='panel'?'panel':'setup';
}

app.addEventListener('click',event => {
  const target=event.target;
  const closePanel=state.surface==='panel'&&!target.closest('.mcp-panel,[data-action="open-panel"]');
  if(closePanel) state.surface=null;

  const control=target.closest('[data-action]');
  if(!control) {
    const closeMenu=state.menu&&!target.closest('.pet-menu,.help-menu');
    if(closeMenu) state.menu=null;
    if(closePanel||closeMenu) render();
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
      case 'dismiss': case 'close-handoff': state.surface=null; break;
      case 'close-mascot': leaveSurface(); break;
      case 'open-pet-chat': if(!state.surface) state.surface=state.verified?'mascot-status':'welcome'; break;
      case 'start':
        state.consentSource='welcome';
        if(state.enabled) state.surface=state.verified?'handoff':'setup';
        else if(state.consent) enableMcp();
        else state.surface='consent';
        break;
      case 'cancel': state.surface=state.consentSource; break;
      case 'enable': enableMcp(); break;
      case 'open-panel': state.surface=state.surface==='panel'?null:'panel'; break;
      case 'mcp-toggle':
        if(state.enabled) {
          clearTimeout(waitTimer);
          clearTimeout(copyTimer);
          state.enabled=false; state.verified=false; state.waiting=false; state.helpVisible=false; state.copied=false; state.hasCopied=false;
          savePreference('enabled',false);
        } else {
          state.consentSource='panel';
          if(state.consent) enableMcp();
          else state.surface='consent';
        }
        break;
      case 'open-settings': openSettings(); break;
      case 'close-settings': leaveSurface(); break;
      case 'toggle-pet': state.showPet=!state.showPet; savePreference('showPet',state.showPet); break;
      case 'hide-pet':
        state.showPet=false; savePreference('showPet',false);
        if(['welcome','mascot-status','consent','setup','wait','handoff'].includes(state.surface)) state.surface=null;
        break;
      case 'pet-style':
        state.petStyle=control.dataset.style; savePreference('petStyle',state.petStyle);
        if(control.closest('.pet-menu')) state.menu='pet';
        break;
      case 'window-close': leaveSurface(); break;
      case 'window-minimize': case 'window-restore': break;
    }
  }
  render();
});
app.addEventListener('contextmenu',event => {
  if(!event.target.closest('.pet')) return;
  event.preventDefault();
  state.menu=state.menu==='pet'?null:'pet';
  render();
});
app.addEventListener('change',event => {
  const input=event.target;
  if(input.id==='mcp-port') updatePort(input.value);
  else if(input.dataset.setting) state[input.dataset.setting]=input.type==='checkbox'?input.checked:input.value;
});
document.addEventListener('keydown',event => {
  const target=event.target;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='o') {event.preventDefault(); openSettings(); render(); return;}
  if(target.id==='mcp-port'&&event.key==='Enter') {event.preventDefault(); updatePort(target.value); return;}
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
if((state.waiting||state.surface==='wait')&&!state.helpVisible) startWaiting();
render();
