'use strict';

/* ─── DOM CACHE ─── */
const $ = id => document.getElementById(id);
const EL = {
  hud:$('hud'),
  clockTime:$('clockTime'), clockDate:$('clockDate'),
  headingDir:$('headingDir'), street:$('street'), zone:$('zone'), hwCompass:$('hwCompass'),
  healthFill:$('healthFill'), healthVal:$('healthVal'), healthPct:$('healthPct'), healthBar:$('healthBar'),
  armorFill:$('armorFill'),  armorVal:$('armorVal'),  armorPct:$('armorPct'),
  staminaFill:$('staminaFill'), stressFillEl:$('stressFill'),
  oxyFill:$('oxyFill'), armedPill:$('armedPill'), armedLbl:$('armedLbl'),
  chutePill:$('chutePill'), chuteLbl:$('chuteLbl'),
  foodFill:$('foodFill'), drinkFill:$('drinkFill'),
  micWidget:$('micWidget'),
  mzNfill:$('mzNfill'),
  micSvg:$('micSvg'),
  hwSpeedometer:$('hwSpeedometer'),
  dg0:$('dg0'),dg1:$('dg1'),dg2:$('dg2'),
  spdUnitBadge:$('spdUnitBadge'), carClass:$('carClass'), gearBadge:$('gearBadge'),
  fuelPct:$('fuelPct'), fuelBar:$('fuelBar'),
  nosVal:$('nosVal'), nosFill:$('nosFill'), nosRow:$('nosRow'),
  engBadge:$('engBadge'), engIcon:$('engIcon'),
  sbtBadge:$('sbtBadge'), sbtIcon:$('sbtIcon'),
  cruiseBadge:$('cruiseBadge'), cruiseIcon:$('cruiseIcon'),
  segBar:$('segBar'), rpmValLabel:$('rpmValLabel'),
};

/* ─── COMPASS ─── */
(function buildCompassTape(){
  const tape=$('compassTape'), STRIP_W=208;
  const cards={0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'};
  const loop=()=>{let h='';for(let d=0;d<360;d+=5){const lb=cards[d];if(lb)h+=`<span class="ctick cardinal" data-deg="${d}">${lb}</span>`;else{const maj=d%15===0;h+=`<span class="ctick" style="font-size:${maj?'.6rem':'.55rem'};opacity:${maj?'.45':'.2'};">${maj?d:'·'}</span>`;}}return h;};
  tape.innerHTML=loop()+loop()+loop();
  const LOOP_W=72*13; let curH=0,tgtH=0,raf=null;
  const dirs=['N','NE','E','SE','S','SW','W','NW'];
  const cEls=tape.querySelectorAll('.cardinal');
  const upd=h=>{h=((h%360)+360)%360;tape.style.transform=`translateX(${-(LOOP_W+(h/360)*LOOP_W-STRIP_W/2)}px)`;cEls.forEach(e=>{const d=+e.dataset.deg;e.classList.toggle('active',Math.abs(((d-h+540)%360)-180)<22.5);});EL.headingDir.textContent=dirs[Math.round(h/45)%8];};
  const anim=()=>{let diff=tgtH-curH;if(diff>180)diff-=360;if(diff<-180)diff+=360;curH+=diff*0.12;curH=((curH%360)+360)%360;upd(curH);if(Math.abs(diff)>0.2)raf=requestAnimationFrame(anim);else{curH=tgtH;upd(curH);raf=null;}};
  window._setHeading=deg=>{tgtH=((deg%360)+360)%360;if(!raf)raf=requestAnimationFrame(anim);};
  upd(0);
})();

/* ─── RPM SEGMENTS ─── */
const SEG=20,SEG_O=13,SEG_R=17;
{const f=document.createDocumentFragment();for(let i=0;i<SEG;i++){const s=document.createElement('div');s.className='seg';f.appendChild(s);}EL.segBar.appendChild(f);}
const segs=EL.segBar.querySelectorAll('.seg');
let rpmT=0,rpmC=0,rpmR=null;
const lerpRpm=()=>{
  const d=rpmT-rpmC;
  // Rise fast, fall fast on gear-change (drop target detected by big negative jump)
  const rate=d>0?0.22:0.28;
  rpmC+=d*rate;
  const p=Math.max(0,Math.min(100,rpmC)),fl=Math.round(p/100*SEG);
  for(let i=0;i<SEG;i++){const c=i<fl?(i>=SEG_R?'seg sr':i>=SEG_O?'seg so':'seg sw'):'seg';if(segs[i].className!==c)segs[i].className=c;}
  if(EL.rpmValLabel)EL.rpmValLabel.textContent=Math.round(p)+'%';
  if(Math.abs(d)>.15)rpmR=requestAnimationFrame(lerpRpm);else{rpmC=rpmT;rpmR=null;}
};

/* Realistic RPM calculation:
   Each gear covers a portion of speedMax. Within a gear, RPM climbs from
   ~30% (just after upshift) to ~95% (redline = next upshift).
   On upshift the RPM drops back to ~30%, simulating a real gearbox. */
let _prevGear=-1,_prevRpmBase=30;
const setRpmT=(speed,speedMax,gearStr)=>{
  const maxSpd=Math.max(1,speedMax);
  // Parse gear: N=0, R=-1, 1-8 numeric
  let gear=0;
  if(gearStr==='N'||gearStr===undefined||gearStr===null)gear=0;
  else if(gearStr==='R')gear=-1;
  else gear=parseInt(gearStr)||1;

  if(gear<=0){
    // Neutral / reverse: idle RPM ~15-20%
    rpmT=speed>2?18:12;
  } else {
    const totalGears=6;
    const gearN=Math.max(1,Math.min(gear,totalGears));
    // Speed range for this gear
    const gearSpan=maxSpd/totalGears;
    const gearMin=(gearN-1)*gearSpan;
    const gearMax=gearN*gearSpan;
    // How far within this gear (0-1)
    const progress=Math.max(0,Math.min(1,(speed-gearMin)/Math.max(1,gearSpan)));
    // RPM climbs from ~28% at gear entry to ~92% at redline
    const rpmRaw=28+progress*64;

    // Detect upshift: gear increased → apply drop effect
    if(gear!==_prevGear&&_prevGear>0&&gear>_prevGear){
      // Snap target down immediately (fall lerp will handle smoothing)
      rpmC=Math.min(rpmC,35);
    }
    _prevGear=gear;
    rpmT=Math.min(100,rpmRaw);
  }
  if(!rpmR)rpmR=requestAnimationFrame(lerpRpm);
};

/* ─── WIDGET REGISTRY ─── */
const PLAYER_WIDGETS=[
  {id:'hwCompass', name:'Compass',      icon:'<circle cx="12" cy="12" r="10"/><polygon points="12 2 14.39 8 20 8 15.8 11.37 17.56 17 12 14 6.44 17 8.2 11.37 4 8 9.61 8 12 2"/>'},
  {id:'hwClock',   name:'Clock',        icon:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'},
  {id:'hwMic',     name:'Microphone',   icon:'<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/>'},
  {id:'hwHealth',  name:'Health / Armor', icon:'<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>'},
  {id:'hwFood',    name:'Food',         icon:'<path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>'},
  {id:'hwDrink',   name:'Drink',        icon:'<path d="M20 3H4l4 9.5V19h-1v2h10v-2h-1v-6.5L20 3zm-4 10H8L5.5 5h13L20 5l-4 8z"/>'},
  {id:'hwStress',   name:'Stress',      icon:'<path fill-rule="evenodd" clip-rule="evenodd" d="M12 3a9 9 0 1 0 0.01 0z M13.2 5.5L8.7 13h3l-1.7 5.5 6.8-8.5h-3z"/>'},
  {id:'hwOxygen',   name:'Oxygen',      icon:'<rect x="10.5" y="2" width="3" height="7.5" rx="1.5"/><path d="M11 8.3v9.4c0 1.6-1.13 2.9-2.6 2.9-1.95 0-3.9-1.55-4.55-3.9C3.25 14.7 3 12.9 3 11.2c0-1.7.55-2.85 1.55-3.05.85-.17 1.95.2 2.95 1.55.55-1.3 1.85-2.1 3-1.85.3.07.5.25.5.45z"/><path d="M13 8.3v9.4c0 1.6 1.13 2.9 2.6 2.9 1.95 0 3.9-1.55 4.55-3.9.6-2 .85-3.8.85-5.5 0-1.7-.55-2.85-1.55-3.05-.85-.17-1.95.2-2.95 1.55-.55-1.3-1.85-2.1-3-1.85-.3.07-.5.25-.5.45z"/>'},
  {id:'hwStamina',  name:'Stamina',     icon:'<path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/>'},
  {id:'hwArmed',    name:'Armed',       icon:'<path d="M5 12h14M12 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/>'},
  {id:'hwParachute',name:'Parachute',   icon:'<path d="M12 22V12M4 12A8 8 0 0 1 20 12M4 12l8 2 8-2" stroke-linecap="round"/>'},
];
const VEHICLE_WIDGETS=[
  {id:'hwSpeedometer',name:'Vehicle Cluster',icon:'<circle cx="12" cy="12" r="10"/><path d="M12 12l3.5-3.5" stroke-linecap="round" stroke-width="2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'},
];
const ALL_WIDGETS=[...PLAYER_WIDGETS,...VEHICLE_WIDGETS];
const visibility={};
ALL_WIDGETS.forEach(m=>visibility[m.id]=true);

/* ─── EDIT MODE STATE ─── */
let editMode=false, selectedId=null, activeTab='widgets';
let hudOpacity=100, currentTheme='pink', vehicleMode='car';
let skewMode='none', skewDeg=-8; // skewMode: 'none'|'all'|'speedometer'
const allWEls=Array.from(document.querySelectorAll('.hw'));

function freezePos(el){const r=el.getBoundingClientRect();el.style.left=Math.round(r.left)+'px';el.style.top=Math.round(r.top)+'px';el.style.right='auto';el.style.bottom='auto';el.style.transform='none';}

/* Drag & Resize */
allWEls.forEach(el=>{
  const h=document.createElement('div');h.className='resize-handle';el.appendChild(h);
  let mode=null,sX,sY,sL,sT,sW,sH;
  el.addEventListener('mousedown',e=>{if(!editMode)return;e.preventDefault();e.stopPropagation();freezePos(el);const r=el.getBoundingClientRect();sX=e.clientX;sY=e.clientY;sL=parseInt(el.style.left)||0;sT=parseInt(el.style.top)||0;sW=r.width;sH=r.height;mode=(e.target===h||h.contains(e.target))?'resize':'drag';if(mode==='drag')el.classList.add('dragging');selWidget(el.id);});
  el.addEventListener('click',e=>{if(!editMode)return;e.stopPropagation();selWidget(el.id);});
  document.addEventListener('mousemove',e=>{if(!editMode||!mode)return;const dx=e.clientX-sX,dy=e.clientY-sY;if(mode==='drag'){el.style.left=Math.max(0,Math.round(sL+dx))+'px';el.style.top=Math.max(0,Math.round(sT+dy))+'px';}else{el.style.width=Math.max(20,Math.round(sW+dx))+'px';el.style.height=Math.max(10,Math.round(sH+dy))+'px';}if(selectedId===el.id)refreshProps();});
  document.addEventListener('mouseup',()=>{if(mode){el.classList.remove('dragging');refreshProps();}mode=null;});
});

/* Panel refs */
const editPanel=$('editPanel'),editTrigger=$('editTrigger'),epBody=$('epBody'),epClose=$('epClose'),epSaveBtn=$('epSaveBtn'),epResetAll=$('epResetAll'),saveToast=$('saveToast');

function openEditor(){editMode=true;editPanel.classList.add('open');editTrigger.classList.add('active');editTrigger.querySelector('.et-label').textContent='CLOSE EDITOR';EL.hud.style.opacity='1';allWEls.forEach(el=>{if(visibility[el.id]!==false)el.classList.add('editable');});renderBody();try{fetch(`https://${GetParentResourceName()}/openEditor`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});}catch(e){}}
function closeEditor(){editMode=false;selectedId=null;editPanel.classList.remove('open');editTrigger.classList.remove('active');editTrigger.classList.remove('visible');editTrigger.querySelector('.et-label').textContent='EDIT HUD';allWEls.forEach(el=>el.classList.remove('editable','dragging','selected'));try{fetch(`https://${GetParentResourceName()}/closeEditor`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});}catch(e){}}
function selWidget(id){selectedId=id;allWEls.forEach(el=>el.classList.toggle('selected',el.id===id));renderBody();}

/* ─── Panel body rendering ─── */
function wIcon(m){return `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" style="width:10px;height:10px;">${m.icon||'<circle cx="12" cy="12" r="4"/>'}</svg>`;}

function renderBody(){
  if(activeTab==='theme'){renderTheme();return;}
  if(activeTab==='global'){renderGlobal();return;}
  let h='';
  h+=`<div class="ep-section"><div class="ep-section-title"><svg class="ep-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>PLAYER</div></div>`;
  PLAYER_WIDGETS.forEach(m=>h+=wRow(m));
  h+=`<div class="ep-section" style="margin-top:4px;"><div class="ep-section-title"><svg class="ep-section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 3v4h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>VEHICLE</div></div>`;
  VEHICLE_WIDGETS.forEach(m=>h+=wRow(m));
  if(selectedId){
    const meta=ALL_WIDGETS.find(m=>m.id===selectedId);const el=$(selectedId);
    if(el&&meta){
      const r=el.getBoundingClientRect();
      const x=Math.round(parseInt(el.style.left)||r.left),y=Math.round(parseInt(el.style.top)||r.top);
      const w=Math.round(r.width),hh=Math.round(r.height),op=Math.round(parseFloat(el.style.opacity||1)*100);
      h+=`<div style="padding:8px 8px 2px;"><div class="ep-props"><div class="ep-props-header"><span class="ep-props-wname">${meta.name}</span><span class="ep-props-badge">SELECTED</span></div><div class="ep-props-body">
        <div class="ep-prop-row"><div class="ep-prop-field"><label>X — LEFT</label><input type="number" id="ci_x" value="${x}" onchange="applyPos()"></div><div class="ep-prop-field"><label>Y — TOP</label><input type="number" id="ci_y" value="${y}" onchange="applyPos()"></div></div>
        <div class="ep-prop-row"><div class="ep-prop-field"><label>WIDTH</label><input type="number" id="ci_w" value="${w}" onchange="applySize()"></div><div class="ep-prop-field"><label>HEIGHT</label><input type="number" id="ci_h" value="${hh}" onchange="applySize()"></div></div>
        <div class="ep-opacity-row"><div class="ep-sl-header">OPACITY <span id="op_lbl">${op}%</span></div><input type="range" min="0" max="100" value="${op}" id="ci_op" oninput="applyOp(this.value)"></div>
        <div class="ep-divider"></div>
        <div class="ep-snap-label">SNAP TO CORNER</div>
        <div class="ep-snap-grid"><button class="ep-snap-btn" onclick="snapTo('tl')">↖ TL</button><button class="ep-snap-btn" onclick="snapTo('tc')">↑ TC</button><button class="ep-snap-btn" onclick="snapTo('tr')">↗ TR</button><button class="ep-snap-btn" onclick="snapTo('bl')">↙ BL</button><button class="ep-snap-btn" onclick="snapTo('bc')">↓ BC</button><button class="ep-snap-btn" onclick="snapTo('br')">↘ BR</button></div>
        <div class="ep-nudge-hint"><span class="ep-kbd">ARROWS</span><span>1px</span><span class="ep-kbd">SHIFT</span><span>10px</span><span class="ep-kbd">CTRL</span><span>50px</span></div>
        <div class="ep-divider"></div><button class="ep-reset-btn" onclick="resetWPos()">↺ RESET POSITION</button>
      </div></div></div>`;
    }
  }else{h+=`<div class="ep-hint">Select a widget on screen<br>or from the list above<br>to edit its position and size</div>`;}
  epBody.innerHTML=h;
}
function wRow(m){const on=visibility[m.id]!==false,sel=selectedId===m.id;return `<div class="ep-widget-row${sel?' ep-selected':''}" onclick="handleRow('${m.id}')"><div class="ep-widget-icon">${wIcon(m)}</div><span class="ep-wname">${m.name.toUpperCase()}</span><div class="ep-toggle${on?' on':''}" onclick="event.stopPropagation();togW('${m.id}')"><div class="ep-toggle-knob"></div></div></div>`;}
function refreshProps(){if(!selectedId)return;const el=$(selectedId);if(!el)return;const r=el.getBoundingClientRect();const s=(id,v)=>{const e=$(id);if(e)e.value=v;};s('ci_x',Math.round(parseInt(el.style.left)||r.left));s('ci_y',Math.round(parseInt(el.style.top)||r.top));s('ci_w',Math.round(r.width));s('ci_h',Math.round(r.height));}
function handleRow(id){const el=$(id);if(!el)return;selWidget(id);if(!el.classList.contains('editable')&&visibility[id]!==false)el.classList.add('editable');}
function togW(id){visibility[id]=!visibility[id];const el=$(id);if(!el)return;el.style.opacity=visibility[id]?'1':'0';el.style.pointerEvents=visibility[id]?'':'none';if(visibility[id]&&editMode)el.classList.add('editable');else el.classList.remove('editable');renderBody();}
function applyPos(){const el=$(selectedId);if(!el)return;freezePos(el);el.style.left=(parseInt($('ci_x').value)||0)+'px';el.style.top=(parseInt($('ci_y').value)||0)+'px';}
function applySize(){const el=$(selectedId);if(!el)return;el.style.width=(parseInt($('ci_w').value)||50)+'px';el.style.height=(parseInt($('ci_h').value)||20)+'px';}
function applyOp(v){const el=$(selectedId);if(!el)return;el.style.opacity=v/100;const l=$('op_lbl');if(l)l.textContent=v+'%';}
function snapTo(p){const el=$(selectedId);if(!el)return;freezePos(el);const r=el.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,pd=16;const m={tl:{l:pd,t:pd},tr:{l:vw-r.width-pd,t:pd},bl:{l:pd,t:vh-r.height-pd},br:{l:vw-r.width-pd,t:vh-r.height-pd},tc:{l:(vw-r.width)/2,t:pd},bc:{l:(vw-r.width)/2,t:vh-r.height-pd}};const pp=m[p];el.style.left=Math.round(pp.l)+'px';el.style.top=Math.round(pp.t)+'px';refreshProps();}
function resetWPos(){const el=$(selectedId);if(!el)return;['left','top','right','bottom','transform','width','height'].forEach(k=>el.style[k]='');setTimeout(()=>{freezePos(el);refreshProps();},50);}

/* ─── Themes ─── */
const THEMES={
  pink:    {accent:'#f472b6', label:'Pink'},
  rose:    {accent:'#fb7185', label:'Rose'},
  hotpink: {accent:'#ec4899', label:'Hot Pink'},
  magenta: {accent:'#e879f9', label:'Magenta'},
  lavender:{accent:'#c084fc', label:'Lavender'},
  purple:  {accent:'#a855f7', label:'Purple'},
  violet:  {accent:'#7c3aed', label:'Violet'},
  blue:    {accent:'#3b82f6', label:'Blue'},
  sky:     {accent:'#38bdf8', label:'Sky'},
  cyan:    {accent:'#06b6d4', label:'Cyan'},
  teal:    {accent:'#14b8a6', label:'Teal'},
  green:   {accent:'#00ac31', label:'Green'},
  lime:    {accent:'#84cc16', label:'Lime'},
  yellow:  {accent:'#eab308', label:'Yellow'},
  gold:    {accent:'#f59e0b', label:'Gold'},
  orange:  {accent:'#f97316', label:'Orange'},
  red:     {accent:'#ef4444', label:'Red'},
  white:   {accent:'#e5e7eb', label:'White'},
};
function applyTheme(n){currentTheme=n;const t=THEMES[n];if(!t)return;document.documentElement.style.setProperty('--green',t.accent);renderBody();}

function renderTheme(){
  const sw=Object.entries(THEMES).map(([k,t])=>`
    <div class="ep-theme-swatch${currentTheme===k?' active':''}" style="background:${t.accent};" onclick="applyTheme('${k}')" title="${t.label}">
      ${currentTheme===k?'<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:.44rem;color:#fff;font-weight:900;text-shadow:0 1px 3px rgba(0,0,0,.8);">✓</span>':''}
    </div>`).join('');
  epBody.innerHTML=`
    <div class="ep-section"><div class="ep-section-title">ACCENT COLOR</div></div>
    <div style="padding:5px 10px 10px;">
      <div style="font-family:'Rajdhani',sans-serif;font-size:.5rem;font-weight:700;color:rgba(255,255,255,.22);letter-spacing:1px;margin-bottom:6px;text-transform:uppercase;">
        ACTIVE: <span style="color:var(--green);">${THEMES[currentTheme]?.label||currentTheme}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5px;">${sw}</div>
    </div>
    <div class="ep-section"><div class="ep-section-title">PANEL STYLE</div></div>
    <div style="padding:4px 8px 8px;display:flex;gap:4px;">
      <button class="ep-snap-btn" style="flex:1;" onclick="setPStyle('dark')">◼ DARK</button>
      <button class="ep-snap-btn" style="flex:1;" onclick="setPStyle('darker')">⬛ DARKER</button>
      <button class="ep-snap-btn" style="flex:1;" onclick="setPStyle('frost')">❄ FROST</button>
    </div>`;
}

function renderGlobal(){
  const P=`style="padding:4px 8px 8px;"`;
  const P2=`style="padding:4px 8px 6px;"`;
  epBody.innerHTML=`
    <div class="ep-section"><div class="ep-section-title">VEHICLE MODE</div></div>
    <div ${P}>
      <div class="ep-mode-row">
        <button class="ep-mode-btn${vehicleMode==='car'?' active':''}" onclick="setVehicleMode('car')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 3v4h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>CAR
        </button>
        <button class="ep-mode-btn${vehicleMode==='bike'?' active':''}" onclick="setVehicleMode('bike')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><path d="M15 6h-3.5l-2 4H5"/><path d="M8 6l3 5.5"/><path d="M18.5 17.5L14 10"/></svg>BIKE
        </button>
      </div>
    </div>

    <div class="ep-section"><div class="ep-section-title">HUD OPACITY</div></div>
    <div ${P}>
      <div class="ep-slider-row" style="margin-bottom:5px;">
        <div class="ep-slider-hdr"><span class="ep-slider-lbl">OPACITY</span><span class="ep-slider-val" id="gopVal">${hudOpacity}%</span></div>
        <input type="range" class="ep-slider" min="10" max="100" value="${hudOpacity}" oninput="applyGOp(parseInt(this.value))">
      </div>
      <div class="ep-opacity-presets" style="margin-bottom:0;">
        <button class="ep-op-btn" onclick="applyGOp(50)">50%</button>
        <button class="ep-op-btn" onclick="applyGOp(70)">70%</button>
        <button class="ep-op-btn" onclick="applyGOp(85)">85%</button>
        <button class="ep-op-btn" onclick="applyGOp(100)">100%</button>
      </div>
    </div>

    <div class="ep-section"><div class="ep-section-title">SKEW STYLE</div></div>
    <div ${P}>
      <div style="display:flex;gap:3px;margin-bottom:6px;">
        <button class="ep-snap-btn${skewMode==='none'?' ep-snap-active':''}" style="flex:1;font-size:.54rem;" onclick="applySkew('none',skewDeg)">OFF</button>
        <button class="ep-snap-btn${skewMode==='speedometer'?' ep-snap-active':''}" style="flex:1;font-size:.54rem;" onclick="applySkew('speedometer',skewDeg)">SPEED</button>
        <button class="ep-snap-btn${skewMode==='all'?' ep-snap-active':''}" style="flex:1;font-size:.54rem;" onclick="applySkew('all',skewDeg)">ALL</button>
      </div>
      <div class="ep-slider-row" style="margin-bottom:0;">
        <div class="ep-slider-hdr"><span class="ep-slider-lbl">ANGLE</span><span class="ep-slider-val" id="skewDegLbl">${skewDeg}°</span></div>
        <input type="range" class="ep-slider" min="-20" max="20" value="${skewDeg}" oninput="skewDeg=parseInt(this.value);applySkew(skewMode,skewDeg)">
      </div>
    </div>

    <div class="ep-section"><div class="ep-section-title">SPEED UNIT</div></div>
    <div ${P2} style="display:flex;gap:4px;padding:4px 8px 6px;">
      <button class="ep-snap-btn" style="flex:1;" onclick="setUnit('KM/H')">KM/H</button>
      <button class="ep-snap-btn" style="flex:1;" onclick="setUnit('MPH')">MPH</button>
    </div>

    <div class="ep-section"><div class="ep-section-title">WIDGETS</div></div>
    <div style="padding:4px 8px 6px;display:flex;gap:4px;">
      <button class="ep-snap-btn" style="flex:1;" onclick="setAllVis(true)">SHOW ALL</button>
      <button class="ep-snap-btn" style="flex:1;" onclick="setAllVis(false)">HIDE ALL</button>
    </div>

    <div class="ep-section"><div class="ep-section-title">SHORTCUTS</div></div>
    <div class="ep-info-card" style="margin:3px 8px 10px;">
      <div class="ep-info-row"><span class="ep-kbd">F10</span><span class="ep-info-text" style="margin-left:6px;">Open / Close editor</span></div>
      <div class="ep-info-row"><span class="ep-kbd">ESC</span><span class="ep-info-text" style="margin-left:6px;">Close editor</span></div>
      <div class="ep-info-row"><span class="ep-kbd">↑↓←→</span><span class="ep-info-text" style="margin-left:6px;">Nudge 1px · SHIFT 10px · CTRL 50px</span></div>
    </div>`;
}
function setPStyle(s){const styles={dark:'rgba(10,11,14,0.88)',darker:'rgba(4,4,6,0.95)',frost:'rgba(20,24,35,0.72)'};document.documentElement.style.setProperty('--panel',styles[s]||styles.dark);}
function setVehicleMode(m){vehicleMode=m;if(EL.sbtBadge)EL.sbtBadge.style.display=m==='bike'?'none':'flex';renderBody();}
function applyGOp(v){hudOpacity=v;if(!editMode)EL.hud.style.opacity=v/100;const e=$('gopVal');if(e)e.textContent=v+'%';}
function setUnit(u){if(EL.spdUnitBadge)EL.spdUnitBadge.textContent=u;}
function setAllVis(v){ALL_WIDGETS.forEach(m=>{visibility[m.id]=v;const el=$(m.id);if(!el)return;el.style.opacity=v?'1':'0';el.style.pointerEvents=v?'':'none';if(v&&editMode)el.classList.add('editable');else el.classList.remove('editable');});renderBody();}

function applySkew(mode,deg){
  skewMode=mode; skewDeg=deg;
  document.documentElement.style.setProperty('--skew-deg', deg+'deg');
  allWEls.forEach(el=>{
    el.classList.remove('skewed');
    if(mode==='all') el.classList.add('skewed');
    else if(mode==='speedometer'&&el.id==='hwSpeedometer') el.classList.add('skewed');
  });
  const lbl=$('skewDegLbl'); if(lbl)lbl.textContent=deg+'°';
}

function switchTab(t){activeTab=t;['widgets','theme','global'].forEach(n=>{const e=$('tab'+n.charAt(0).toUpperCase()+n.slice(1));if(e)e.classList.toggle('active',n===t);});renderBody();}

/* ─── Arrow-key nudge ─── */
document.addEventListener('keydown',e=>{
  if(!editMode){if(e.key==='F10'){e.preventDefault();editMode?closeEditor():openEditor();}return;}
  if(e.key==='Escape'||e.key==='F10'){e.preventDefault();closeEditor();return;}
  if(!selectedId||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const el=$(selectedId);if(!el)return;
  freezePos(el);const step=e.ctrlKey?50:e.shiftKey?10:1;
  let l=parseInt(el.style.left)||0,t=parseInt(el.style.top)||0;
  if(e.key==='ArrowLeft')l-=step;if(e.key==='ArrowRight')l+=step;
  if(e.key==='ArrowUp')t-=step;if(e.key==='ArrowDown')t+=step;
  el.style.left=Math.max(0,l)+'px';el.style.top=Math.max(0,t)+'px';refreshProps();
});

/* ─── Save layout ─── */
function collectLayout(){const out={};allWEls.forEach(el=>{const r=el.getBoundingClientRect();out[el.id]={left:Math.round(parseInt(el.style.left)||r.left),top:Math.round(parseInt(el.style.top)||r.top),width:Math.round(r.width),height:Math.round(r.height),opacity:parseFloat(el.style.opacity||1),visible:visibility[el.id]!==false};});return out;}
let stTimer=null;
function showToast(){saveToast.classList.add('show');clearTimeout(stTimer);stTimer=setTimeout(()=>saveToast.classList.remove('show'),2200);}
epSaveBtn.addEventListener('click',()=>{const layout=collectLayout();try{fetch(`https://${GetParentResourceName()}/saveLayout`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(layout)}).catch(()=>{});}catch(e){}showToast();});
epResetAll.addEventListener('click',()=>{if(!confirm('Reset ALL widget positions to default?'))return;allWEls.forEach(el=>{['left','top','right','bottom','transform','width','height','opacity'].forEach(k=>el.style[k]='');visibility[el.id]=true;});try{fetch(`https://${GetParentResourceName()}/resetLayout`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});}catch(e){}renderBody();});
editTrigger.addEventListener('click',()=>editMode?closeEditor():openEditor());
epClose.addEventListener('click',closeEditor);

/* ─── Panel drag ─── */
(()=>{
  const panel=editPanel,hdl=$('epDragHandle');
  let drag=false,ox=0,oy=0;
  hdl.addEventListener('mousedown',e=>{if(e.target.id==='epClose')return;const r=panel.getBoundingClientRect();panel.style.top=r.top+'px';panel.style.left=r.left+'px';panel.style.right='auto';panel.style.bottom='auto';panel.classList.add('ep-floating');drag=true;ox=e.clientX-r.left;oy=e.clientY-r.top;e.preventDefault();});
  document.addEventListener('mousemove',e=>{if(!drag)return;const nx=Math.max(0,Math.min(window.innerWidth-panel.offsetWidth,e.clientX-ox));const ny=Math.max(0,Math.min(window.innerHeight-panel.offsetHeight,e.clientY-oy));panel.style.left=nx+'px';panel.style.top=ny+'px';});
  document.addEventListener('mouseup',()=>drag=false);
})();

/* ══════════════════════════════════════
   pma-voice STATE
══════════════════════════════════════ */
let pmaVoiceMode=1, pmaVoiceModes=[['Whisper',2],['Normal',9],['Shout',20]];
let pmaTalking=false, pmaUsingRadio=false, pmaRadioChannel=0, pmaRadioEnabled=false;

function updateMicWidget(){
  if(!EL.mzNfill||!EL.micSvg)return;
  let col='rgba(255,255,255,.25)', h='0%';
  if(pmaTalking){
    if(pmaVoiceMode===0){col='#60a5fa';h='0%';}
    else if(pmaVoiceMode===1){col='var(--green)';h='0%';}
    else{col='var(--red)';h='0%';}
  }
  EL.mzNfill.style.background=col;
  EL.mzNfill.style.height=h;
  EL.micSvg.setAttribute('stroke', pmaTalking?col:'rgba(255,255,255,.25)');
}

/* ══════════════════════════════════════
   RADIO STATE - REMOVED
══════════════════════════════════════ */

/* ══════════════════════════════════════
   VISUAL UPDATE HELPERS
══════════════════════════════════════ */
function updateHealthVisuals(hp){
  EL.healthFill.style.width=hp+'%';EL.healthVal.textContent=hp;
  if(EL.healthPct)EL.healthPct.textContent=hp+'%';
  if(EL.healthBar)EL.healthBar.classList.toggle('hp-critical',hp<=25);
}
function updateArmorVisuals(armor){
  if(!EL.armorFill)return;
  EL.armorFill.style.width=armor+'%';
  if(EL.armorVal)EL.armorVal.textContent=armor;
  if(EL.armorPct)EL.armorPct.textContent=armor+'%';
}
function updateFuelVisuals(fuel){
  const fp=Math.round(fuel)+'%';EL.fuelPct.textContent=fp;EL.fuelBar.style.width=fp;
  EL.fuelBar.classList.toggle('fuel-critical',fuel<=15);
}
function updateEngineVisual(on){
  const g=getComputedStyle(document.documentElement).getPropertyValue('--green').trim()||'#00ac31';
  EL.engBadge.className=on?'status-badge sb-on':'status-badge sb-off';
  EL.engIcon.setAttribute('stroke',on?g:'var(--red)');
}
function updateSeatbeltVisual(speed,on){
  if(vehicleMode==='bike')return;
  const g=getComputedStyle(document.documentElement).getPropertyValue('--green').trim()||'#00ac31';
  if(!on&&speed>10){
    EL.sbtBadge.className='status-badge sb-off sbt-warn-anim';
    EL.sbtIcon.setAttribute('stroke','var(--red)');
  }else if(on){
    EL.sbtBadge.className='status-badge sb-on';
    EL.sbtIcon.setAttribute('stroke',g);
  }else{
    EL.sbtBadge.className='status-badge sb-idle';
    EL.sbtIcon.setAttribute('stroke','rgba(255,255,255,.25)');
  }
}
function updateCruiseVisual(on){
  const g=getComputedStyle(document.documentElement).getPropertyValue('--green').trim()||'#00ac31';
  EL.cruiseBadge.className=on?'status-badge sb-on':'status-badge sb-idle';
  EL.cruiseIcon.setAttribute('stroke',on?g:'rgba(255,255,255,.25)');
}

/* ══════════════════════════════════════
   NUI MESSAGE HANDLER
   Sources:
   1. nlz_hud Lua  → action: 'update'|'layout'|'editor'|'showEditBtn'
   2. pma-voice    → field-based (no action)
   3. mm_radio     → action: 'updateRadio'|'updateRadioTalking'|'insideJammer'
══════════════════════════════════════ */
const PREV={};

window.addEventListener('message',function(e){
  const msg=e.data; if(!msg)return;

  /* pma-voice direct */
  let isPma=false;
  if(msg.talking!==undefined){isPma=true;pmaTalking=!!msg.talking;updateMicWidget();}
  if(msg.voiceMode!==undefined){isPma=true;pmaVoiceMode=msg.voiceMode;updateMicWidget();}
  if(msg.voiceModes!==undefined){isPma=true;try{pmaVoiceModes=JSON.parse(msg.voiceModes);}catch(x){}}
  if(msg.radioChannel!==undefined){isPma=true;pmaRadioChannel=msg.radioChannel;}
  if(msg.radioEnabled!==undefined){isPma=true;pmaRadioEnabled=!!msg.radioEnabled;}
  if(msg.usingRadio!==undefined){isPma=true;pmaUsingRadio=!!msg.usingRadio;}
  if(msg.uiEnabled!==undefined){isPma=true;}
  if(isPma&&!msg.action)return;
  if(!msg.action)return;

  /* mm_radio - removed from HUD */

  /* nlz_hud editor */
  if(msg.action==='editor'){msg.enabled?openEditor():closeEditor();editTrigger.classList.add('visible');return;}
  if(msg.action==='layout'){
    const layout=msg.data;if(!layout)return;
    Object.keys(layout).forEach(id=>{const el=$(id);if(!el)return;const s=layout[id];
      if(s.left!=null)el.style.left=s.left+'px';if(s.top!=null)el.style.top=s.top+'px';
      if(s.width!=null)el.style.width=s.width+'px';if(s.height!=null)el.style.height=s.height+'px';
      if(s.opacity!=null)el.style.opacity=s.opacity;
      if(s.visible===false){el.style.opacity='0';el.style.pointerEvents='none';visibility[id]=false;}
    });return;
  }
  if(msg.action==='showEditBtn'){editTrigger.classList.toggle('visible',!!msg.show);return;}
  if(msg.action!=='update')return;
  const d=msg.data;if(!d)return;

  /* Visibility */
  if(!editMode){const vis=d.visible?'1':'0';if(PREV.vis!==vis){PREV.vis=vis;EL.hud.style.opacity=vis;}}

  /* Clock */
  if(d.clockTime&&PREV.ct!==d.clockTime){PREV.ct=d.clockTime;EL.clockTime.textContent=d.clockTime;}
  if(d.clockDate&&PREV.cd!==d.clockDate){PREV.cd=d.clockDate;EL.clockDate.textContent=d.clockDate;}

  /* Money - elements removed from HUD */

  /* Compass */
  if(d.headingDeg!=null)window._setHeading(d.headingDeg);
  if(d.street&&PREV.st!==d.street){PREV.st=d.street;EL.street.textContent=d.street;}
  if(d.zone&&PREV.zn!==d.zone){PREV.zn=d.zone;EL.zone.textContent=d.zone;}
  if(!editMode){const cop=(d.showCompass||d.inVehicle)?'1':'0';if(PREV.cop!==cop){PREV.cop=cop;EL.hwCompass.style.opacity=cop;}}

  /* Health */
  if(d.health!=null&&PREV.hp!==d.health){PREV.hp=d.health;updateHealthVisuals(d.health);}

  /* Armor - reactive: show only when armor > 0 or recently damaged */
  if(d.armor!=null){
    PREV.ar=d.armor;
    const showArmor = d.armor > 0;
    if(EL.armorBar){
      EL.armorBar.style.display = showArmor ? 'flex' : 'none';
    }
    if(showArmor){
      EL.armorFill.style.width=d.armor+'%';
      EL.armorVal.textContent=d.armor;
      if(EL.armorPct)EL.armorPct.textContent=d.armor+'%';
    }
  }

  /* Stress / Stamina */
  if(d.stress!=null&&PREV.sr!==d.stress){PREV.sr=d.stress;EL.stressFillEl.style.height=d.stress+'%';}
  if(d.stamina!=null&&PREV.sm!==d.stamina){PREV.sm=d.stamina;EL.staminaFill.style.height=d.stamina+'%';}

  /* Food / Drink */
  if(d.hunger!=null&&PREV.hu!==d.hunger){PREV.hu=d.hunger;EL.foodFill.style.height=d.hunger+'%';}
  if(d.thirst!=null&&PREV.th!==d.thirst){PREV.th=d.thirst;EL.drinkFill.style.height=d.thirst+'%';}

  /* Oxygen */
  if(d.oxygen!=null&&PREV.ox!==d.oxygen){
    PREV.ox=d.oxygen;
    EL.oxyFill.style.height=d.oxygen+'%';
    EL.oxyFill.style.background=d.oxygen<30?'var(--red)':'var(--cyan)';
  }

  /* Stress colour (red when high, like qbx_hud) */
  if(d.stress!=null){
    if(d.stress>60){EL.stressFillEl.classList.add('stress-high');}
    else{EL.stressFillEl.classList.remove('stress-high');}
  }

  /* Armed pill */
  if(d.armed!==undefined&&PREV.arm!==d.armed){
    PREV.arm=d.armed;
    if(d.armed){
      EL.armedPill.className='status-pill pill-active';
      EL.armedLbl.textContent='ARMED';
    } else {
      EL.armedPill.className='status-pill pill-off';
      EL.armedLbl.textContent='ARMED';
    }
  }

  /* Parachute pill */
  if(d.parachute!==undefined&&PREV.prch!==d.parachute){
    PREV.prch=d.parachute;
    if(d.parachute>=0){
      EL.chutePill.className='status-pill '+(d.parachute===2?'pill-active':'pill-warn');
      EL.chuteLbl.textContent=d.parachute===2?'OPEN':'CHUTE';
    } else {
      EL.chutePill.className='status-pill pill-off';
      EL.chuteLbl.textContent='CHUTE';
    }
  }

  /* Mic fallback from Lua */
  if(d.talking!==undefined&&!pmaTalking&&d.micLevel!=null){const lvl=d.talking?Math.max(0,Math.min(100,d.micLevel)):0;pmaTalking=d.talking&&lvl>0;pmaVoiceMode=lvl>66?2:lvl>33?1:0;updateMicWidget();}

  /* Radio - removed from HUD */

  /* Job - elements removed from HUD */

  /* Vehicle show/hide */
  const vs=d.inVehicle?'1':'0';
  if(PREV.vs!==vs){PREV.vs=vs;EL.hwSpeedometer.style.opacity=vs;if(d.inVehicle){rpmT=0;if(!rpmR)rpmR=requestAnimationFrame(lerpRpm);}}

  /* Vehicle data */
  if(d.inVehicle){
    const unit=d.speedUnit||'KM/H';
    if(PREV.unit!==unit){PREV.unit=unit;EL.spdUnitBadge.textContent=unit;}

    const spd=d.speed||0;
    const s3=String(Math.round(spd)).padStart(3,'0');
    if(EL.dg0.textContent!==s3[0])EL.dg0.textContent=s3[0];
    if(EL.dg1.textContent!==s3[1])EL.dg1.textContent=s3[1];
    if(EL.dg2.textContent!==s3[2])EL.dg2.textContent=s3[2];

    if(d.vehicleClass&&EL.carClass.textContent!==d.vehicleClass)EL.carClass.textContent=d.vehicleClass;
    if(d.gear&&EL.gearBadge.textContent!==d.gear)EL.gearBadge.textContent=d.gear;

    setRpmT(spd,d.speedMax||160,d.gear);

    if(d.fuel!=null&&PREV.fl!==d.fuel){PREV.fl=d.fuel;updateFuelVisuals(d.fuel);}

    /* NOS */
    if(d.nos!=null){
      const hasN=d.nos>0;
      EL.nosRow.classList.toggle('nos-hidden',!hasN);
      if(hasN){const nt=Math.round(d.nos)+'%';if(PREV.nt!==nt){PREV.nt=nt;EL.nosVal.textContent=nt;EL.nosFill.style.width=nt;}}
    }

    /* Engine */
    const ec=!!d.engineOn;
    if(PREV.ec!==ec){PREV.ec=ec;updateEngineVisual(ec);}

    /* Seatbelt */
    if(PREV.sbt!==d.seatbeltOn||PREV.spd!==spd){PREV.sbt=d.seatbeltOn;PREV.spd=spd;updateSeatbeltVisual(spd,d.seatbeltOn);}

    /* Cruise */
    const crc=!!d.cruiseOn;
    if(PREV.crc!==crc){PREV.crc=crc;updateCruiseVisual(crc);}
  }
});

window.openHudEditor  = openEditor;
window.closeHudEditor = closeEditor;
