'use strict';

// All coordinates in the editor are centimetres from the upper-left corner.
const wallNames = {top:'Верхняя',right:'Правая',bottom:'Нижняя',left:'Левая'};
const finishes = ['#e5dace','#c9d4c2','#d3ac93','#b2c5ce','#e8e4dc','#91938e'];
const lighting = {morning:'Утро',day:'День',evening:'Вечер'};
const baseRoom = () => ({doorWall:'bottom',windowWall:'top',windowPos:'center',block:null,wall:finishes[0],light:'day'});
const cameraHome = () => ({yaw:-0.55,pitch:0.65,zoom:1});
let mode='3d', camera=cameraHome(), reach=60, renderer=null;
let histories=new Map(), imported=null;

function resetStudio() {
  histories.clear();
  mode='3d';camera=cameraHome();reach=60;
}
function historyForPlan() {
  if (!histories.has(project.variant)) histories.set(project.variant,{undo:[],redo:[]});
  return histories.get(project.variant);
}
function refreshHistory() {
  for (const key of ['undo','redo']) {
    const control=workspace.querySelector(`[data-do="${key}"]`);
    if(control) control.disabled=!historyForPlan()[key].length;
  }
}
function remember() {
  const h=historyForPlan();
  h.undo.push(items().slice());
  if(h.undo.length>60) h.undo.shift();
  h.redo=[];
  refreshHistory();
}
function travel(from,to) {
  const h=historyForPlan();
  if (!h[from].length) return;
  h[to].push(items());
  project.variants[project.variant]=h[from].pop();
  dirty=true;render();
}
function sideLabels(side) {
  return ['left','right'].includes(side)?{left:'Вверху',center:'По центру',right:'Внизу'}:doors;
}
function choices(options,value) {
  return Object.entries(options).map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${v}</option>`).join('');
}
function geometries(record) {
  const g=baseRoom();
  for (const [k,keys] of Object.entries({doorWall:wallNames,windowWall:wallNames,windowPos:doors,light:lighting})) {
    if (record[k]!==undefined) {
      if(typeof record[k]!=='string'||!Object.hasOwn(keys,record[k])) throw Error('Invalid setting');
      g[k]=record[k];
    }
  }
  if (typeof record.wall==='string' && /^#[\da-f]{6}$/i.test(record.wall)) g.wall=record.wall;
  if (record.block) {
    const {x,y,w,d}=record.block;
    if (![x,y,w,d].every(Number.isInteger) || w<10 || d<10) throw Error('Invalid obstacle');
    g.block={x,y,w,d};
  }
  return g;
}
function structure(config) {
  const {door,window:win}=Engine.zones(config);
  const pos=zone=>`left:${zone.x*100/config.width}%;top:${zone.y*100/config.depth}%;width:${zone.w*100/config.width}%;height:${zone.d*100/config.depth}%`;
  return `<div class="opening glazing ${config.windowWall}" style="${pos(win)}" title="Окно 140 см"><i></i></div>
    <div class="opening entry ${config.doorWall}" style="${pos(door)}" title="Вход 90 см"><i></i><span>Вход</span></div>
    ${config.block?`<div class="column" style="${pos(config.block)}" title="Выступ ${size(config.block)}"></div>`:''}`;
}
function editGeometry() {
  if (![project.width,project.depth].every(n=>Number.isInteger(n)&&n>=250&&n<=800)) return notice('Сначала задайте стороны комнаты от 250 до 800 см.');
  const draft={...geometries(project),width:project.width,depth:project.depth,door:project.door};
  const selector=(id,title,labels)=>`<label>${title}<span class="select"><select id="${id}">${choices(labels,draft[id])}</select>${icon('chevron')}</span></label>`;
  const block=draft.block||{x:0,y:0,w:50,d:50};
  popup('Дверь, окно и выступ',`<div class="geom-grid">
    <div class="geo-preview"><div class="board"><div id="outline" class="plan" style="aspect-ratio:${draft.width}/${draft.depth};width:min(100%, ${200*draft.width/draft.depth}px);background-size:${5000/draft.width}% ${5000/draft.depth}%"></div></div>
    <div class="legend"><span>Вход · 90 см</span><span>Окно · 140 см</span></div></div>
    <div><div class="geo-controls">
      ${selector('doorWall','Стена с дверью',wallNames)}
      ${selector('entryPos','Положение двери',sideLabels(draft.doorWall))}
      ${selector('windowWall','Стена с окном',wallNames)}
      ${selector('windowPos','Положение окна',sideLabels(draft.windowWall))}
    </div>
    <label class="tick"><input id="hasBlock" type="checkbox" ${draft.block?'checked':''}>Выступ или колонна</label>
    <div class="geo-controls" id="block-edit">
      ${inputNumber('block-w','Ширина',block.w,'см',10,draft.width)}
      ${inputNumber('block-d','Глубина',block.d,'см',10,draft.depth)}
      ${inputNumber('block-x','Отступ слева',block.x,'см',0,draft.width)}
      ${inputNumber('block-y','Отступ сверху',block.y,'см',0,draft.depth)}
    </div></div>
    </div><div id="geo-error" class="error" role="alert"></div>
    <button class="primary wide" id="apply-geometry">Применить</button>`,'geometry');
  $('#entryPos').value=draft.door;
  function preview() {
    draft.door=$('#entryPos').value;
    draft.windowPos=$('#windowPos').value;
    for(const key of ['doorWall','windowWall']) draft[key]=$('#'+key).value;
    $('#entryPos').innerHTML=choices(sideLabels(draft.doorWall),draft.door);
    $('#windowPos').innerHTML=choices(sideLabels(draft.windowWall),draft.windowPos);
    const enabled=$('#hasBlock').checked;
    $('#block-edit').hidden=!enabled;
    draft.block=enabled ? Object.fromEntries(['x','y','w','d'].map(k=>[k,$('#block-'+k).valueAsNumber])) : null;
    const err=enabled && [...modal.querySelectorAll('input[type=number]')].some(el=>!el.validity.valid)
      ? 'Введите размеры от 10 см и отступы от 0 см целыми числами.' : Engine.geometryErrors(draft)[0];
    $('#geo-error').textContent=err||'';
    $('#apply-geometry').disabled=!!err;
    $('#outline').innerHTML=`<span class="wx">${draft.width} см</span><span class="dy">${draft.depth} см</span>`+structure(err?{...draft,block:null}:draft);
  }
  modal.querySelector('.geom-grid').addEventListener('input',preview);
  preview();
  $('#apply-geometry').onclick=()=>{
    if(Object.keys(draft).some(k=>JSON.stringify(draft[k])!==JSON.stringify(project[k]))) {
      Object.assign(project,draft);change();
    }
    modal.close();render();
  };
}

function indicators(config,list) {
  const block=config.block;
  const used=list.reduce((sum,p)=>sum+p.w*p.d,block?block.w*block.d:0);
  return ((config.width*config.depth-used)/10000).toLocaleString('ru-RU',{maximumFractionDigits:2});
}
function routeMarkup() {
  return `<div class="route-controls"><label>Ширина прохода <select id="reach">${choices({'60':'60 см','70':'70 см','80':'80 см','90':'90 см'},String(reach))}</select></label>
    <span id="route-result" role="status"></span></div>`;
}
function refreshRoute() {
  if(!$('#route-result'))return;
  const path=Engine.route(project,items(),selected,reach);
  const result=$('#route-result');
  result.classList.toggle('warn',!path);
  result.textContent=path?'Путь до предмета найден':'Проход не найден. Попробуйте меньшую ширину.';
  $('.plan .trail')?.remove();
  if (!path) return;
  const points=path.map(p=>p.x+','+p.y).join(' ');
  const end=path[path.length-1];
  $('.plan').insertAdjacentHTML('beforeend',`<svg class="trail" viewBox="0 0 ${project.width} ${project.depth}" preserveAspectRatio="none" aria-hidden="true">
     <polyline points="${points}" stroke="#489877" fill="none" opacity=".18" stroke-linecap="round" stroke-linejoin="round" stroke-width="${reach}"/>
     <polyline points="${points}" stroke="#206d51" fill="none" stroke-width="4" stroke-dasharray="7 6"/>
     <circle cx="${end.x}" cy="${end.y}" r="7" stroke="white" fill="#206d51" stroke-width="3"/></svg>`);
}

function previewScene(canvas,list,opts={}) {
  const scale=Math.min(2,window.devicePixelRatio || 1.5);
  const w=Math.round(canvas.clientWidth*scale)||720,h=Math.round(canvas.clientHeight*scale)||440;
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  return Scene.draw(canvas,project,list,{...cameraHome(),wall:project.wall,light:project.light,selected:-1,...opts});
}
function compare() {
  const price=Engine.total(items());
  popup('Сравнение вариантов',`<div class="comparisons">${project.variants.map((list,i)=>{
    const total=Engine.total(list),delta=total-price;
    const reachable=list.filter((_,k)=>Engine.route(project,list,k,60)).length;
    return `<div class="comparison ${i===project.variant?'active':''}"><canvas aria-label="Объёмный вид варианта ${i+1}"></canvas>
      <section><h3>Вариант ${i+1}</h3>
      <strong>${money(total)}</strong><small>${i===project.variant?'Сейчас на плане':delta===0?'Та же сумма':(delta>0?'+':'')+money(delta)+' к выбранному'}</small>
      <dl><dt>Свободно</dt><dd>${indicators(project,list)} м²</dd><dt>Путь 60 см</dt><dd>${reachable} из ${list.length}</dd></dl>
      <div class="compare-items">${list.map(p=>`<span>${escapeText(p.name)}</span>`).join('')}</div>
      ${button('chooseVariant',i===project.variant?'Вернуться':'Выбрать',i===project.variant?'outline wide':'primary wide',`data-i="${i}"`)}</section></div>`;
  }).join('')}</div><p>Свободная площадь указана без мебели и выступа. Путь проверяем от входа до каждой вещи для прохода шириной 60 см.</p>`,'compare-dialog');
  modal.querySelectorAll('canvas').forEach((canvas,i)=>previewScene(canvas,project.variants[i]));
}

function economy() {
  const current=items();
  popup('Снизить стоимость',`<p>Поищем замены в каталоге. Вся ваша мебель и все категории останутся в плане. Часть вещей может переместиться или сменить стиль.</p>
    <div class="save-target">${[5000,10000,20000].map(n=>`<button class="option" data-target="${n}">−${money(n)}</button>`).join('')}</div>
    <div id="offer"></div><button id="accept-offer" class="primary wide">Применить</button>`,'saving');
  function offer(target) {
    modal.querySelectorAll('[data-target]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.target===target));
    const next=Engine.cheaper(project,current,target);
    const gain=Engine.total(current)-Engine.total(next);
    $('#offer').innerHTML=gain<=0?'<p>Это самый доступный из найденных комплектов с теми же категориями. Выберите другой вариант для сравнения.</p>':
      `<div class="gain"><strong>Экономия ${money(gain)}</strong>
        <span>${money(Engine.total(current))} → ${money(Engine.total(next))}</span></div>
        ${gain<target?'<p>Полную сумму сэкономить не удалось. Вот лучшая найденная замена.</p>':''}
        ${next.map((p,i)=>current[i].id===p.id?'':`<div class="offer-row">${illustration(p)}<div>${escapeText(current[i].name)} → ${escapeText(p.name)}<small>${size(p)} · ${styleNames[p.style]}</small></div><b>−${money(current[i].price-p.price)}</b></div>`).join('')}`;
    $('#accept-offer').hidden=gain<=0;
    $('#accept-offer').onclick=()=>{
      if(gain<=0)return;
      remember();project.variants[project.variant]=next;
      dirty=true;modal.close();render();notice('Сэкономили '+money(gain)+'. Проверьте обновлённый план.');
    };
  }
  modal.querySelectorAll('[data-target]').forEach(el=>el.onclick=()=>offer(+el.dataset.target));
  offer(10000);
}

function fileshare() {
  // Built-in models use IDs. Include custom entries but never the photo blobs.
  const variantData=project.variants.map(list=>list.map(({id,x,y,rotated})=>({id,x,y,rotated})));
  const {name,room,width,depth,door,budget,style,variant}=project;
  const keep=project.keep.map(({kind,w,d})=>({kind,w,d}));
  const payload={format:'CosyRoomAI/2',name,room,width,depth,door,budget,style,variant,keep,
    ...geometries(project),custom:project.custom,variants:variantData};
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  link.download='CosyRoomAI.project.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  notice('Файл проекта без фотографий можно открыть через «Мои проекты».');
}
async function readShared(file) {
  if (!file) return;
  const control=$('#import-file');
  try {
    if (file.size>160000) throw Error();
    const data=JSON.parse(await file.text());
    if(!control.isConnected||!modal.open) return;
    if(data?.format!=='CosyRoomAI/2'||typeof data.name!=='string'||!data.name.trim()||
       !Array.isArray(data.keep)||!Array.isArray(data.variants)||!data.variants.every(Array.isArray))throw Error();
    imported=restore({...data,id:Date.now(),date:new Date().toLocaleDateString('ru-RU')});
    imported.id=null;
    popup('Открыть проект?',`<p>«${escapeText(imported.name)}» · ${roomNames[imported.room]} · ${imported.width} × ${imported.depth} см.</p>
      ${dirty||project.photos.length?'<p>Изменения текущего проекта и фото, которые вы не сохранили, будут потеряны.</p>':''}
      ${button('confirmShared','Открыть копию','primary wide')}${button('projects','Назад','plain wide')}`);
  } catch {
    if (control.isConnected) {
      $('#import-error').textContent='Не удалось прочитать проект. Проверьте формат, размеры и версию файла CosyRoomAI.project.json.';
      control.value='';
    }
  }
}

function historyButtons() {
  return `<div class="history">${tool('undo','undo','Отменить действие')}${tool('redo','redo','Повторить действие')}</div>`;
}
function studioView() {
  return `<div class="editor-bar"><div class="modes">
    ${[['3d','3D'],['plan','План'],['path','Проход']].map(([key,title])=>button('mode',title,'',`aria-pressed="${key===mode}" data-mode="${key}"`)).join('')}
    </div>${historyButtons()}${tool('roomInfo','help','Правила планировки')}</div>
    <div class="viewport" ${mode!=='3d'?'hidden':''}>
      <canvas id="model" tabindex="0" aria-label="Объёмная модель комнаты. Тяните за пол, чтобы вращать вид, или за предмет, чтобы переместить его."></canvas>
      ${button('walk',icon('walk')+'Прогулка','walk-start')}
      <div class="orbit">${tool('zoomIn','add','Приблизить')}${tool('zoomOut','minus','Отдалить')}${tool('homeCamera','home','Исходный ракурс')}</div>
      <div class="scene-tools">${tool('saveScene','down','Скачать изображение PNG')}${tool('fullscreen','expand','На весь экран')}</div>
    </div>
    ${mode==='3d'?`<div class="settings-scene"><div class="modes lights">${Object.entries(lighting).map(([v,n])=>button('light',n,'',`aria-pressed="${project.light===v}" data-light="${v}"`)).join('')}</div>
       ${button('finish',`<i style="background:${project.wall}"></i>Стены`,'plain wall-btn')}</div>`:''}
    <div class="topview" ${mode==='3d'?'hidden':''}>${planMarkup()}</div>
    ${mode==='path'?routeMarkup():''}`;
}
function surfaceColor() {
  const tones=[...document.querySelectorAll('#colors span')].map(e=>e.title);
  const dayColors=project.room==='bed'?['#e6c6a9','#cf9262','#a9592e','#644533','#353023']:['#e4d7c6','#c8ae8d','#a8704b','#898966','#494a32'];
  const palette=tones.length?tones:project.photos.length?(photoColors.get(source())||[]):dayColors;
  const row=colors=>`<div class="swatches">${colors.map(c=>`<button aria-label="Цвет ${c}" data-wall="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`;
  popup('Цвет стен',`<canvas class="paint-preview" aria-label="Предпросмотр цвета стен"></canvas><h3>Оттенки для интерьера</h3>${row(finishes)}
    ${palette.length?`<h3>Палитра ${project.photos.length?'вашего фото':'примера'}</h3>${row(palette)}`:''}
    <label class="picker">Свой оттенок<input id="color-picker" type="color" value="${project.wall}"><span></span></label>
    <button class="primary wide" id="commit-wall">Применить цвет</button>`);
  const picker=$('#color-picker');
  const paint=c=>{
    picker.value=c;
    $('.picker span').textContent=c;
    modal.querySelectorAll('[data-wall]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.wall===c));
    previewScene($('.paint-preview'),items(),{...camera,wall:c});
  };
  modal.querySelectorAll('[data-wall]').forEach(el=>el.onclick=()=>paint(el.dataset.wall));
  picker.oninput=()=>paint(picker.value);
  paint(project.wall);
  $('#commit-wall').onclick=()=>{
    project.wall=picker.value;dirty=true;modal.close();render();
  };
}
const photoColors=new Map();
function bindCanvas() {
  const canvas=$('#model');
  let view=null,frame=0,draft=null,dragging=false;
  function paint() {
    frame=0;
    if(!canvas.isConnected||mode!=='3d')return;
    view=previewScene(canvas,draft||items(),{...camera,selected,fast:dragging});
  }
  function update(temp=null) {
    draft=temp;
    if(!frame) frame=requestAnimationFrame(paint);
  }
  const obs=new ResizeObserver(()=>update(draft));
  obs.observe(canvas);
  renderer={update,dispose(){obs.disconnect();cancelAnimationFrame(frame)}};
  paint();
  const point=e=>{
    const rect=canvas.getBoundingClientRect();
    return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
  };
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!view)return;
    canvas.setPointerCapture(e.pointerId);
    const startView=view;
    const i=startView.hit(...point(e));
    const from=startView.floor(...point(e));
    const initial={...camera};
    const original=items()[i];
    let moved=false,candidate=original;
    if(i>=0) markSelected(i);
    canvas.onpointermove=event=>{
      if(event.pointerId!==e.pointerId) return;
      const dx=event.clientX-e.clientX, dy=event.clientY-e.clientY;
      if(!moved&&Math.hypot(dx,dy)<3)return;
      moved=dragging=true;
      if(i<0) {
        camera.yaw=initial.yaw+dx*.009;
        camera.pitch=Math.max(.24,Math.min(1.38,initial.pitch+dy*.007));
        update();return;
      }
      const to=startView.floor(...point(event));
      const w=original.rotated?original.d:original.w, d=original.rotated?original.w:original.d;
      const x=Math.max(0,Math.min(project.width-w,Math.round(original.x+to.x-from.x)));
      const y=Math.max(0,Math.min(project.depth-d,Math.round(original.y+to.y-from.y)));
      candidate={...original,x,y};
      movePiece($('.piece.selected'),candidate,true);
    };
    canvas.onpointerup=canvas.onpointercancel=event=>{
      if(event.pointerId!==e.pointerId)return;
      canvas.onpointerup=canvas.onpointercancel=canvas.onpointermove=null;
      dragging=false;
      if(i>=0&&moved) movePiece($('.piece.selected'),event.type==='pointercancel'?original:candidate);
      else if(moved)update();
    };
  };
  canvas.onkeydown=e=>{
    const deltas={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!deltas)return;
    e.preventDefault();
    const p=items()[selected],inc=e.shiftKey?1:5;
    movePiece($('.piece.selected'),{...p,x:p.x+deltas[0]*inc,y:p.y+deltas[1]*inc});
  };
}
function zoomScene(change) {
  camera.zoom=Math.max(.65,Math.min(2,camera.zoom+change));
  renderer.update();
}
function saveScene() {
  const canvas=document.createElement('canvas');
  canvas.width=2000;canvas.height=1400;
  Scene.draw(canvas,project,items(),{...camera,light:project.light,wall:project.wall,selected:-1});
  canvas.toBlob(blob=>{
    if(!blob) return notice('Не удалось создать изображение.');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='CosyRoomAI.png';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  });
}
function fullscreen() {
  const box=$('.viewport');
  box.classList.toggle('maximized');
  document.body.classList.toggle('large-model',box.classList.contains('maximized'));
  const btn=$('[data-do=fullscreen]');
  btn.title=box.classList.contains('maximized')?'Свернуть':'На весь экран';
  btn.setAttribute('aria-label',btn.title);
  $('#model').focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]'))return;
  if (e.key==='Escape' && $('.viewport.maximized')) fullscreen();
  if (step!==0 && (e.ctrlKey||e.metaKey) && (e.code==='KeyZ'||e.code==='KeyY')) {
    e.preventDefault();
    if(e.shiftKey||e.code==='KeyY') travel('redo','undo');else travel('undo','redo');
  }
});
const studioActions={
  walk,
  advice:()=>Advice.open(project,items()),
  newProduct:addModel,
  paint:()=>Paint.open(source(),project.wall,color=>{
    project.wall=color;dirty=true;notice('Цвет применён к стенам в 3D.');
  }),
  geometry:editGeometry,compare,economy,fileshare,saveScene,fullscreen,finish:surfaceColor,
  chooseVariant:i=>{modal.close();actions.variant(i)},
  light:(_,el)=>{project.light=el.dataset.light;dirty=true;render()},
  mode:(_,el)=>{mode=el.dataset.mode;render()},
  undo:()=>travel('undo','redo'),redo:()=>travel('redo','undo'),
  zoomIn:()=>zoomScene(.15),zoomOut:()=>zoomScene(-.15),homeCamera:()=>{camera=cameraHome();renderer.update()},
  import:()=>$('#import-file').click(),
  confirmShared:()=>{
    if(!imported)return;
    project.photos.forEach(url=>{photoColors.delete(url);URL.revokeObjectURL(url)});
    clearImages();project=imported;imported=null;dirty=true;step=1;selected=activePhoto=0;resetStudio();
    modal.close();render(true);
  }
};
