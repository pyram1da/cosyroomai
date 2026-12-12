'use strict';

const $ = selector => document.querySelector(selector);
const workspace = $('#workspace'), modal = $('#dialog');
const fmt = n => Number(n).toLocaleString('ru-RU');
const money = n => fmt(n) + ' ₽';
const escapeText = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const size = p => `${p.w} × ${p.d} см`;
const styleNames = ['Сканди','Минимализм','Лофт'];
const roomNames = {living:'Гостиная',bed:'Спальня'};
const furniture = {sofa:['Диван',200,90],bed:['Кровать',160,205],desk:['Стол',110,55],shelf:['Стеллаж',80,35],lamp:['Торшер',35,35],chair:['Кресло',75,75]};
const doors = {left:'Слева',center:'По центру',right:'Справа'};
const storageKey = 'cosy-room-1';
const initial = () => ({
  ...baseRoom(),room:'living',width:420,depth:360,door:'center',budget:65000,style:0,keep:[],
  name:'Новый проект',photos:[],variants:[],variant:0,id:null,custom:[]
});
let project = initial(), step = 0, selected = 0, activePhoto = 0, timer, dirty = false;
let saved = [], storageOK = true;
try {
  const data = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(data)) throw Error();
  saved = data.map(restore);
} catch { storageOK = false; }

function restore(record) {
  // Only restore catalogue references and validated values from persistent storage.
  const {room,width,depth,door,budget,style,id,date,name,variant} = record;
  const valid = (n,low,high) => Number.isInteger(n) && n>=low && n<=high;
  if (typeof room!=='string' || typeof door!=='string' || !Array.isArray(record.keep) ||
      record.keep.length>5 || !Array.isArray(record.variants) || !Object.hasOwn(roomNames,room) || !Object.hasOwn(doors,door) ||
      !valid(style,0,2) || !valid(width,250,800) || !valid(depth,250,800) ||
      !valid(budget,1000,500000) || !valid(id,1,Number.MAX_SAFE_INTEGER) ||
      !valid(variant,0,record.variants.length-1) || record.variants.length>3) throw Error();
  const keep = record.keep.map(p => {
    if (typeof p.kind!=='string'|| !Object.hasOwn(furniture,p.kind) || !valid(p.w,10,600) || !valid(p.d,10,600)) throw Error();
    return ownItem(p.kind,p.w,p.d);
  });
  const main=room==='bed'?'bed':'sofa';
  const allowed=new Set([main,'desk','shelf','lamp','chair']);
  if(new Set(keep.map(p=>p.kind)).size!==keep.length||keep.some(p=>!allowed.has(p.kind)))throw Error();
  const result = {...initial(),...geometries(record),name:String(name).slice(0,42),room,width,depth,door,budget,style,id,date:String(date),variant,keep};
  result.custom=catalogFrom(record.custom);
  result.variants = record.variants.map(list => {
    if (!Array.isArray(list)||list.length>5) throw Error();
    const items = list.map(({id,x,y,rotated})=>{
      const item = [...keep,...CATALOG,...result.custom].find(p=>p.id===id);
      if (!item || !valid(x,0,width) || !valid(y,0,depth)) throw Error();
      return {...item,x,y,rotated:!!rotated};
    });
    const kinds=new Set(items.map(p=>p.kind));
    if (!kinds.has(main)||kinds.size!==items.length||items.some(p=>!allowed.has(p.kind))||
        keep.some(p=>!items.some(i=>i.id===p.id))||Engine.check(result,items).length) throw Error();
    return items;
  });
  return result;
}

const items = () => project.variants[project.variant];
const source = () => project.photos[activePhoto] || (project.room==='bed'?'assets/bedroom.jpg':'assets/example.png');
const reference = () => `assets/rooms/${project.room}-${project.style}.jpg`;
const label = () => project.name==='Новый проект'?`${roomNames[project.room]} · ${styleNames[project.style]}`:project.name;
const button = (action,body,cls='',attrs='') => `<button type="button" class="${cls}" data-do="${action}" ${attrs}>${body}</button>`;
const tool = (action,key,name,attrs='') => button(action,icon(key),'tool',`title="${name}" aria-label="${name}" ${attrs}`);
const notice = text => {
  clearTimeout(timer);
  $('#toast').textContent = text;
  $('#toast').classList.add('visible');
  timer = setTimeout(()=>$('#toast').classList.remove('visible'),3600);
};
function popup(title,body,cls='') {
  modal.className=cls;
  modal.innerHTML=`<div class="modal-head"><h2 id="modal-heading">${title}</h2>${tool('close','close','Закрыть')}</div>${body}`;
  if (!modal.open) modal.showModal();
  modal.scrollTop=0;
}
function render(scroll=false) {
  renderer?.dispose();renderer=null;
  document.body.classList.remove('large-model');
  $('#project-name').textContent=project.name;
  $('#count').textContent=saved.length;
  $('#count').hidden=!saved.length;
  $('#steps').innerHTML=['Комната','Расстановка','Покупки'].map((name,i)=>button('step',
    `<b>${i<step?icon('check'):i+1}</b><span>${name}</span>`,
    i===step?'current':i<step?'done':'',`data-i="${i}" ${i===step?'aria-current="step"':''} ${i>step && !project.variants.length?'disabled':''}`)).join('<em></em>');
  workspace.innerHTML=[roomPage,layoutPage,shoppingPage][step]();
  if (step===0) {
    bindInputs();
    updatePalette();
  } else if (step===1) bindPlan();
  else previewScene($('#summary-scene'),items());
  if (step) refreshHistory();
  if (scroll) window.scrollTo(0,0);
}
function inputNumber(key,title,value,unit,min,max) {
  return `<label class="numeric">${title}<span><input id="${key}" type="number" inputmode="numeric" min="${min}" max="${max}" required value="${value}" aria-label="${title}"><small>${unit}</small></span></label>`;
}
function roomPage() {
  const p=project;
  return `<div class="builder">
    <div class="photo-col">
      <div id="drop" class="scene">
        <img id="photo" src="${source()}" alt="${p.photos.length?'Фото комнаты '+(activePhoto+1):'Пример интерьера'}">
        <div class="photo-top">
          <span class="badge">${icon('image')}${p.photos.length?`Фото ${activePhoto+1} из ${p.photos.length}`:'Пример комнаты'}</span>
          <div class="inline">${p.photos.length?tool('remove','bin','Убрать фото'):''}${tool('zoom','expand','Открыть фотографию')}</div>
        </div>
        <div class="photo-bottom">
          ${p.photos.length?button('paint',icon('sparkle')+'Примерить цвет стен','paint-photo'):''}
          ${p.photos.length>1?`<div class="thumbs">${p.photos.map((src,i)=>button('photo',`<img src="${src}" alt="Фото ${i+1}">`,i===activePhoto?'chosen':'',`data-i="${i}"`)).join('')}</div>`:''}
          ${p.photos.length<3?button('upload',icon('up')+(p.photos.length?'Добавить фото':'Загрузить свои фото'),'upload'):''}
          ${p.photos.length<3?'<small>JPG, PNG или WebP · до 3 фото по 10 МБ</small>':''}
        </div>
        <input id="upload" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
      </div>
      <div class="palette"><span>Цвета комнаты</span><div id="colors"></div></div>
      <p class="muted hint">${icon('lock')}Фото остаются только в этой вкладке</p>
    </div>
    <div class="settings">
      <div class="line"><h2>Параметры комнаты</h2><span class="city">${icon('pin')}Москва</span></div>
      <div class="choices">${Object.entries(roomNames).map(([id,name])=>button('room',icon(id==='bed'?'bed':'sofa')+name,'option',`data-room="${id}" aria-pressed="${id===p.room}"`)).join('')}</div>
      <div class="measure">
        ${inputNumber('width','Ширина',p.width,'см',250,800)}
        ${inputNumber('depth','Длина',p.depth,'см',250,800)}
        <label>Дверь <span class="select"><select id="door" aria-label="Положение двери">${choices(sideLabels(p.doorWall),p.door)}</select>${icon('chevron')}</span></label>
      </div>
      <div class="budget">
        <div class="line"><label for="budget">Бюджет на мебель</label><span class="amount"><input id="budget" inputmode="numeric" maxlength="9" value="${fmt(p.budget)}" aria-describedby="range-help"> ₽</span></div>
        <input id="range" type="range" min="1000" max="200000" step="1000" aria-label="Выбрать бюджет" value="${p.budget}">
        <div class="ends"><span>1 000 ₽</span><span id="range-help">Вручную до 500 000 ₽</span><span>200 000 ₽</span></div>
      </div>
      <div><h3>Стиль интерьера</h3>
        <div class="styles">${styleNames.map((name,i)=>button('style',`<img alt="" src="assets/rooms/${p.room}-${i}.jpg"><span>${name}</span><b>${icon('check')}</b>`,'style',`data-i="${i}" aria-pressed="${p.style===i}"`)).join('')}</div>
      </div>
      <div class="more-options">
        ${button('geometry',icon('ruler')+'Дверь и окно'+icon('chevron'),'keep')}
        ${button('keep',icon('sofa')+(p.keep.length?`Своя мебель · ${p.keep.length}`:'Своя мебель')+icon(p.keep.length?'pen':'add'),'keep')}
      </div>
      <div><div class="error" id="errors" role="alert"></div>
        ${button('generate',icon('sparkle')+'Подобрать расстановку в 3D'+icon('next'),'primary wide')}
      </div>
    </div>
  </div>`;
}
function change() {
  resetStudio();
  dirty=true;
  project.variants=[];
  project.variant=0;
  document.querySelectorAll('#steps [data-i]:not([data-i="0"])').forEach(b=>b.disabled=true);
  if ($('#errors')) $('#errors').textContent='';
}
function bindInputs() {
  const budget=$('#budget'),range=$('#range');
  const paint=()=>range.style.setProperty('--pos',((range.value-1000)/199000*100)+'%');
  paint();
  range.oninput=()=>{
    budget.value=fmt(+range.value);project.budget=+range.value;paint();change();
  };
  budget.onfocus=()=>{budget.value=project.budget||'';budget.select()};
  budget.oninput=()=>{
    const clean=budget.value.replace(/\s/g,'');
    project.budget=/^\d+$/.test(clean)?Number(clean):0;
    range.value=project.budget;paint();change();
  };
  budget.onblur=()=>budget.value=fmt(project.budget);
  for (const key of ['width','depth']) $('#'+key).oninput=e=>{
    project[key]=+e.target.value;change();
  };
  $('#door').onchange=e=>{project.door=e.target.value;change()};
  $('#upload').onchange=e=>{
    const files=[...e.target.files];
    e.target.value='';
    readPhotos(files);
  };
  const drop=$('#drop');
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('hover')};
  drop.ondragleave=()=>drop.classList.remove('hover');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('hover');readPhotos([...e.dataTransfer.files])};
}
function generate() {
  const {width,depth,budget,keep,room}=project;
  let error='';
  if (![width,depth].every(n=>Number.isInteger(n)&&n>=250&&n<=800)) error='Укажите ширину и длину целыми числами от 250 до 800 см.';
  else if (!Number.isInteger(budget)||budget<1000||budget>500000) error='Введите бюджет от 1 000 до 500 000 ₽ целыми рублями.';
  else if (Engine.geometryErrors(project).length) error=Engine.geometryErrors(project)[0]+' Откройте «Дверь и окно».';
  else {
    if (!project.variants.length) project.variants=Engine.generate(project);
    if (!project.variants.length) {
      const kind=room==='living'?'sofa':'bed';
      const min=Math.min(...CATALOG.filter(p=>p.kind===kind).map(p=>p.price));
      error=!keep.some(p=>p.kind===kind) && budget<min
        ? `Для покупки ${kind==='bed'?'кровати':'дивана'} нужно от ${money(min)}. Увеличьте бюджет или оставьте свой предмет.`
        : 'Не нашли расстановку со свободными проходами. Проверьте размеры, положение двери и свою мебель или увеличьте бюджет.';
    }
  }
  if (error) {
    $('#errors').textContent=error;
    $('#errors').scrollIntoView({block:'nearest'});
  } else {
    dirty=true;step=1;selected=0;render(true);
  }
}

function ownItem(kind,w,d) {
  return {id:'my-'+kind,kind,name:furniture[kind][0]+' · свой предмет',w,d,kept:true,price:0,color:'#b3c9b9'};
}
function keepDialog() {
  const kinds=[project.room==='bed'?'bed':'sofa','desk','shelf','chair','lamp'];
  popup('Своя мебель',`<p>Отметьте, что хотите оставить. Укажите ширину и глубину в сантиметрах. Покупать эти вещи не придётся.</p>
    ${kinds.map(k=>{
      const p=project.keep.find(i=>i.kind===k);
      return `<div class="keeper">
        <label><input type="checkbox" value="${k}" ${p?'checked':''}> ${furniture[k][0]}</label>
        ${inputNumber(k+'W','Ширина',p?.w??furniture[k][1],'см',10,600)}
        ${inputNumber(k+'D','Глубина',p?.d??furniture[k][2],'см',10,600)}
      </div>`;
    }).join('')}
    <div class="error" role="alert"></div>${button('applyKeep','Применить','primary wide')}`);
  for (const box of modal.querySelectorAll('[type=checkbox]')) {
    box.onchange=()=>box.closest('.keeper').querySelectorAll('[type=number]').forEach(n=>n.disabled=!box.checked);
    box.onchange();
  }
}
function applyKeep() {
  const next=[...modal.querySelectorAll(':checked')].map(({value:k})=>ownItem(k,+$('#'+k+'W').value,+$('#'+k+'D').value));
  if (next.some(i=>![i.w,i.d].every(n=>Number.isInteger(n)&&n>=10&&n<=600))) {
    modal.querySelector('.error').textContent='Допустимы целые размеры от 10 до 600 см.';return;
  }
  if (JSON.stringify(project.keep)!==JSON.stringify(next)) {project.keep=next;change()}
  modal.close();render();
}


function updatePalette() {
  const img=$('#photo');
  function paint(colors) {
    if (img.isConnected && project.photos.length) photoColors.set(source(),colors);
    if (img.isConnected) $('#colors').innerHTML=colors.map(c=>`<span style="background:${c}" title="${c}"></span>`).join('');
  }
  if (!project.photos.length) {
    paint(project.room==='bed'?['#e6c6a9','#cf9262','#a9592e','#644533','#353023']:['#e4d7c6','#c8ae8d','#a8704b','#898966','#494a32']);
    return;
  }
  // Estimate five tonal bands locally. Only user-selected blob URLs enter canvas.
  const analyze=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=40;
    const c=canvas.getContext('2d');
    c.fillStyle='white';c.fillRect(0,0,40,40);c.drawImage(img,0,0,40,40);
    const pixels=c.getImageData(0,0,40,40).data;
    const rgb=[];
    for (let i=0;i<pixels.length;i+=4) rgb.push([pixels[i],pixels[i+1],pixels[i+2]]);
    const light=([r,g,b])=>r*.3+g*.6+b*.1;
    rgb.sort((a,b)=>light(b)-light(a));
    paint([0,1,2,3,4].map(i=>{
      const band=rgb.slice(i*320,i*320+320);
      return '#'+[0,1,2].map(k=>Math.round(band.reduce((n,x)=>n+x[k],0)/320).toString(16).padStart(2,'0')).join('');
    }));
  };
  if(img.complete && img.naturalWidth) analyze(); else img.onload=analyze;
}
async function readPhotos(files) {
  if (!files.length) return;
  const target=project, urls=[];
  const fail=msg=>{
    urls.forEach(url=>URL.revokeObjectURL(url));
    if (target===project) notice(msg);
  };
  if (target.photos.length+files.length>3) return fail('Можно добавить до трёх фото. Уберите лишние файлы.');
  for (const f of files) {
    if (f.size>10*1024*1024) return fail('Файл больше 10 МБ. Выберите фото поменьше.');
    if (!['image/jpeg','image/webp','image/png'].includes(f.type)) return fail('Подойдут только JPG, PNG или WebP.');
    let bytes;
    try {bytes=await f.slice(0,12).arrayBuffer()} catch {return fail('Не удалось прочитать файл. Выберите его заново.')}
    const sig=Array.from(new Uint8Array(bytes)).map(n=>n.toString(16).padStart(2,'0')).join('');
    if (!/^(ffd8ff|89504e470d0a1a0a|52494646........57454250)/.test(sig)) return fail('Фото повреждено или формат не поддерживается.');
    const img=new Image();
    img.src=URL.createObjectURL(f);urls.push(img.src);
    try {await img.decode()} catch {return fail('Не удалось открыть фото. Попробуйте другое.')}
  }
  if(target!==project || target.photos.length+urls.length>3) return fail('Повторите выбор фото.');
  activePhoto=target.photos.length;
  target.photos.push(...urls);
  render();notice('Палитра обновлена. Для плана используем ваши замеры.');
}
function planMarkup(print=false) {
  const {width:w,depth:d}=project;
  return `<div class="board"><div class="plan" style="aspect-ratio:${w}/${d};width:min(100%, ${(print?300:400)*w/d}px);background-size:${5000/w}% ${5000/d}%">
    <span class="wx">${w} см</span><span class="dy">${d} см</span>
    ${structure(project)}
    ${items().map((p,i)=>button('select',footprint(p)+`<b>${i+1}</b>`,'piece'+(!print&&i===selected?' selected':''),
      `data-i="${i}" style="${position(p)};background-color:${p.color}" title="${escapeText(p.name)} · ${size(p)}" aria-label="${escapeText(p.name)}, ${size(p)}"`)).join('')}
  </div></div>`;
}
function position(p) {
  const pw=project.width, pd=project.depth;
  return `left:${100*p.x/pw}%;top:${100*p.y/pd}%;width:${100*(p.rotated?p.d:p.w)/pw}%;height:${100*(p.rotated?p.w:p.d)/pd}%`;
}
function totalLine() {
  const sum=Engine.total(items());
  return `<div class="total"><div class="line"><strong>${money(sum)}</strong><span>из ${money(project.budget)}</span></div>
    <div class="meter"><div style="width:${sum/project.budget*100}%"></div></div>
    Остаток бюджета · ${money(project.budget-sum)}</div>`;
}
function layoutPage() {
  const p=project;
  return `<div class="variant-bar"><div class="variants">${p.variants.map((list,i)=>button('variant',
    `Вариант ${i+1}<span>${money(Engine.total(list))}</span>`,'option',`data-i="${i}" aria-pressed="${p.variant===i}"`)).join('')}</div>
    ${p.variants.length>1?button('compare',icon('compare')+'Сравнить','outline'):''}</div>
  <div class="builder result">
    <div class="plan-wrap">
      ${studioView()}
      <div class="status" role="status" id="status">${icon('check')}Между предметами от 60 см. Вход свободен.</div>
      <div class="placement" id="placement"></div>
      <p class="muted hint">${icon('cross')}${mode==='3d'?'Тяните за пол, чтобы вращать вид, или за предмет, чтобы сдвинуть его.':mode==='path'?'Выберите предмет для проверки пути от входа.':'Перетаскивайте мебель или двигайте её стрелками на клавиатуре.'}</p>
    </div>
    <div class="selection">
      <div class="line"><h2>${roomNames[p.room]} · ${styleNames[p.style]}</h2>${button('step',icon('pen')+'Изменить','plain','data-i="0"')}</div>
      <div class="references">
        ${button('zoom',`<img src="${source()}" alt=""><span>${p.photos.length?'Ваше фото':'Пример комнаты'}</span>`)}
        ${button('inspiration',`<img src="${reference()}" alt=""><span>Пример стиля</span>`)}
      </div>
      <div class="list">${items().map((p,i)=>button('select',
        `<b>${i+1}</b><span>${escapeText(p.name)}<small>${size(p)} ${p.kept?'': '· '+styleNames[p.style]}</small></span><strong>${p.kept?'Своя':money(p.price)}</strong>`,'row',`data-i="${i}"`)).join('')}</div>
      ${button('advice',icon('check')+'Проверка проекта'+icon('chevron'),'keep analysis')}
      ${totalLine()}
      ${button('shopping','К списку покупок'+icon('next'),'primary wide')}
      <p class="hint muted">Модели и цены учебные. Фотографии служат ориентиром.</p>
    </div>
  </div>`;
}
function markSelected(index) {
  selected=index;
  renderer?.update();
  if (mode==='path') refreshRoute();
  const item=items()[selected];
  for (const el of workspace.querySelectorAll('[data-do="select"]')) {
    el.classList.toggle('selected',+el.dataset.i===index);
    el.setAttribute('aria-pressed',+el.dataset.i===index);
  }
  $('#placement').innerHTML=`<span><b>${escapeText(item.name)}</b><small>${size(item)} · слева ${item.x} см, сверху ${item.y} см</small></span>${button('turn',icon('turn')+'Повернуть','outline')}`;
}
function redrawPiece(node,p) {
  node.style.cssText=position(p)+';background-color:'+p.color;
  node.querySelector('svg').outerHTML=footprint(p);
}
function movePiece(node,p,preview=false) {
  const next=items().slice();
  next[selected]=p;
  const message=Engine.check(project,next)[0];
  const status=$('#status');
  status.classList.toggle('bad',!!message);
  status.innerHTML=message?icon('help')+message:icon('check')+'Между предметами от 60 см. Вход свободен.';
  node.classList.toggle('bad',!!message&&preview);
  if (!preview && !message && ['x','y','rotated'].some(k=>items()[selected][k]!==p[k])) {
    remember();items()[selected]=p;dirty=true;
  }
  if(preview) renderer?.update(next);
  redrawPiece(node,preview?p:items()[selected]);
  if (!preview) markSelected(selected);
}
function bindPlan() {
  if (mode==='3d') bindCanvas();
  if (mode==='path') $('#reach').onchange=e=>{reach=+e.target.value;refreshRoute()};
  markSelected(selected);
  const plan=$('.plan');
  for (const node of plan.querySelectorAll('.piece')) {
    const index=+node.dataset.i;
    node.onfocus=()=>markSelected(index);
    node.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (!delta) return;
      e.preventDefault();markSelected(index);
      const p=items()[index],inc=e.shiftKey?1:5;
      movePiece(node,{...p,x:p.x+delta[0]*inc,y:p.y+delta[1]*inc});
    };
    node.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0) return;
      node.setPointerCapture(e.pointerId);
      markSelected(index);
      const original=items()[index],rect=plan.getBoundingClientRect();
      let candidate=original;
      node.onpointermove=event=>{
        if(event.pointerId!==e.pointerId) return;
        const x=original.x+Math.round((event.clientX-e.clientX)*project.width/rect.width);
        const y=original.y+Math.round((event.clientY-e.clientY)*project.depth/rect.height);
        candidate={...original,x,y};
        movePiece(node,candidate,true);
      };
      node.onpointerup=node.onpointercancel=event=>{
        if(event.pointerId!==e.pointerId) return;
        node.onpointerup=node.onpointercancel=node.onpointermove=null;
        movePiece(node,event.type==='pointercancel'?original:candidate);
      };
    };
  }
}
function turn() {
  const p=items()[selected];
  const next={...p,rotated:!p.rotated};
  next.x=Math.min(p.x,project.width-(next.rotated?p.d:p.w));
  next.y=Math.min(p.y,project.depth-(next.rotated?p.w:p.d));
  movePiece($('.piece.selected'),next);
  $('[data-do=turn]').focus({preventScroll:true});
}


function shoppingPage() {
  const count=items().filter(i=>!i.kept).length;
  return `<div class="builder shopping">
    <div><div class="line"><h2>Список покупок · ${count}</h2>${button('step',icon('back')+'К плану','plain','data-i="1"')}</div>
    <p class="muted note">В каталоге учебные цены и ссылки на аналоги. Через «Заменить» можно добавить свой товар. Сверьте габариты, наличие и цены у продавца. Доставка в сумму не входит.</p>
    ${!count?'<p>Покупать ничего не нужно. В этом варианте только ваши вещи.</p>':''}
    <div class="products">${items().map((p,i)=>`<article>
      ${illustration(p)}
      <div><b>${i+1}. ${escapeText(p.name)}</b><small>${size(p)}${p.kept?'':' · '+styleNames[p.style]}</small>
      ${p.kept?'':p.url?`<a href="${escapeText(p.url)}" target="_blank" rel="noopener noreferrer">${p.custom?escapeText(new URL(p.url).hostname):'Аналоги в '+p.shop} ${icon('link')}</a>`:'<small>Мой товар</small>'}</div>
      <div class="price">${p.kept?'Своя':money(p.price)}${p.kept?'':button('swap',icon('swap')+'Заменить','plain',`data-i="${i}"`)}</div>
    </article>`).join('')}</div></div>
    <div class="summary">
      <button class="cover" data-do="step" data-i="1" aria-label="Вернуться к расстановке"><canvas id="summary-scene"></canvas></button>
      <div class="summary-body"><h2>${roomNames[project.room]} · ${styleNames[project.style]}</h2>
        <p class="muted">Вариант ${project.variant+1} · ${project.width} × ${project.depth} см · Москва</p>
        ${totalLine()}
        <div class="saving-line">${count?button('economy',icon('sparkle')+'Снизить стоимость','plain'):''}${historyButtons()}</div>
        ${button('save',icon('save')+(project.id?(dirty?'Сохранить изменения':'Проект сохранён'):'Сохранить проект'),'primary wide')}
        <div class="exports">${button('download',icon('down')+'Скачать TXT','outline')}${button('print',icon('print')+'PDF и печать','outline')}</div>
        ${button('fileshare',icon('share')+'Скачать проект для команды','plain wide')}
        <p class="hint muted">Проект сохраняется в этом браузере без ваших фотографий.</p>
      </div>
    </div>
  </div>`;
}
function swaps(index) {
  const old=items()[index];
  const options=[...project.custom,...CATALOG].filter(p=>p.kind===old.kind&&p.id!==old.id).sort((a,b)=>a.price-b.price);
  popup('Заменить предмет',`<p>Сейчас — ${escapeText(old.name)}, ${money(old.price)}. Остальная мебель сохранит свои места.</p>
    ${button('newProduct',icon('add')+'Добавить свой товар','outline wide',`data-i="${index}"`)}
    <div class="alternatives">${options.map(p=>{
      const delta=p.price-old.price;
      const possible=Engine.swap(project,items(),index,p);
      const reason=Engine.total(items())+delta>project.budget?'Выше бюджета':'Нет места';
      return button('replace',`${illustration(p)}<span><b>${escapeText(p.name)}</b><small>${size(p)} · ${p.custom?'Мой товар':styleNames[p.style]}</small></span>
        <span class="price">${money(p.price)}<small>${possible?(delta>0?'+':'')+money(delta):reason}</small></span>`,'alternative',`data-id="${p.id}" data-i="${index}" ${possible?'':'disabled'}`);
    }).join('')}</div>
    <p>Замена может сдвинуться или повернуться. Проверьте расположение на плане.</p>`);
}
function download() {
  const rows=items().map((p,i)=>`${i+1}. ${p.name} · ${size(p)} · ${p.kept?'своя мебель':money(p.price)+' · '+p.shop+' '+p.url}
   Отступ слева ${p.x} см, сверху ${p.y} см. Поворот ${p.rotated?'90°':'0°'}.`);
  const text=`Cosy Room AI — ${label()}
Москва · ${roomNames[project.room]} · ${project.width} × ${project.depth} см · дверь · ${wallNames[project.doorWall].toLowerCase()} стена, ${sideLabels(project.doorWall)[project.door].toLowerCase()}
Окно · ${wallNames[project.windowWall].toLowerCase()} стена, ${sideLabels(project.windowWall)[project.windowPos].toLowerCase()}${project.block?`\nВыступ ${size(project.block)}, слева ${project.block.x} см, сверху ${project.block.y} см`:``}
${styleNames[project.style]} · Вариант ${project.variant+1}
${rows.join('\n\n')}

Покупки без доставки — ${money(Engine.total(items()))} из ${money(project.budget)}
Учебные модели и цены. Перед покупкой проверьте габариты, наличие и стоимость аналогов у продавца.`;
  const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download='CosyRoomAI.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function printProject() {
  Report.print(project,items(),label(),{wall:project.wall,light:project.light},planMarkup(true));
}
function write(records) {
  try {
    if (!storageOK) throw Error();
    localStorage.setItem(storageKey,JSON.stringify(records));
    saved=records;
    return true;
  } catch {
    const message='Сохранение недоступно. Разрешите локальное хранилище или скачайте список в TXT.';
    if(modal.open) popup('Мои проекты',`<p>${message}</p>`); else notice(message);
    return false;
  }
}
function save() {
  const id=project.id||Date.now();
  const copy=structuredClone({...project,id,name:label(),photos:[],date:new Date().toLocaleDateString('ru-RU')});
  if (!write([copy,...saved.filter(p=>p.id!==id)])) return;
  project.id=id;project.name=copy.name;dirty=false;
  render();notice('Проект сохранён на этом устройстве без фотографий.');
}
function projects() {
  popup('Мои проекты',`<p>${!storageOK?'Хранилище недоступно. На шаге «Покупки» можно скачать TXT.':saved.length?'Проекты в этом браузере. Загруженные фото не сохраняются.':'Пока здесь пусто. Сохраните первый проект на шаге «Покупки».'}</p>
    ${saved.map((p,i)=>`<div class="saved">
      ${button('open',`<img src="assets/rooms/${p.room}-${p.style}.jpg" alt=""><span>${escapeText(p.name)}<small>${escapeText(p.date)} · ${money(Engine.total(p.variants[p.variant]))}</small></span>`,'',`data-i="${i}"`)}
      ${tool('delete','bin','Удалить проект',`data-i="${i}"`)}
    </div>`).join('')}
    ${button('new',icon('add')+'Новый проект','primary wide')}
    ${button('import',icon('up')+'Открыть файл проекта','plain wide')}
    <input type="file" id="import-file" accept=".json" hidden><div id="import-error" class="error" role="alert"></div>`);
  $('#import-file').onchange=e=>readShared(e.target.files[0]);
}
function openProject(index,confirmed=false) {
  if (!confirmed && (dirty||project.photos.length)) {
    popup('Покинуть проект?',`<p>Несохранённые изменения и загруженные фото будут потеряны.</p>${button('confirmOpen','Продолжить','primary wide',`data-i="${index}"`)}${button('close','Отмена','plain wide')}`);
    return;
  }
  project.photos.forEach(url=>{photoColors.delete(url);URL.revokeObjectURL(url)});
  resetStudio();
  clearImages();
  project=index<0?initial():structuredClone(saved[index]);
  dirty=false;step=index<0?0:1;selected=activePhoto=0;
  modal.close();render(true);
}
const actions={
  ...studioActions,
  help:()=>popup('Как это работает',`<ol>
    <li><b>Опишите комнату.</b> Оставьте пример или загрузите фото и примерьте цвет стен. Введите замеры вручную, укажите, где дверь и окно, выберите стиль и отметьте свою мебель.</li>
    <li><b>Сравните планы.</b> Сервис рассчитывает до трёх схем по размерам и бюджету. Вращайте 3D-модель, меняйте свет и цвет стен. Нажмите «Проход», чтобы увидеть путь от двери до выбранной вещи. Фотографии иллюстрируют стиль, генерации по снимку здесь нет.</li>
    <li><b>Соберите список.</b> Можно снизить стоимость, добавить товар через «Заменить» и сохранить PDF. Чтобы передать копию, скачайте файл проекта. Получатель откроет его в разделе «Мои проекты».</li>
    </ol><p>Бесплатный прототип для Москвы. Работает без регистрации. Оплата и заказ товаров не предусмотрены.</p>${button('close','Понятно','primary wide')}`),
  roomInfo:()=>popup('Как читать план',`<p>Размеры указаны в сантиметрах. Клетка — 50 × 50 см. Свободная зона у входа — 90 × 90 см. У окна шириной 140 см оставляем 60 см до стеллажа.</p>
    <p>Между каждой парой предметов нужен зазор от 60 см хотя бы по одной оси. В режиме «Проход» ищем путь на сетке от входа до любой стороны предмета. Ширину можно менять от 60 до 90 см. Открывание ящиков и дверок проверьте отдельно.</p>
    <p>Стрелки сдвигают выбранный предмет на 5 см. Удерживайте Shift для шага 1 см. Если место занято, предмет вернётся обратно.</p>`),
  projects,save,print:printProject,download,generate,keep:keepDialog,applyKeep,turn,
  close:()=>modal.close(),
  rename:()=>{
    popup('Название проекта',`<form id="rename"><input aria-label="Название проекта" autocomplete="off" required maxlength="42" value="${escapeText(project.name)}"><button class="primary wide">Готово</button></form>`);
    const input=$('#rename input');input.select();
    $('#rename').onsubmit=e=>{
      e.preventDefault();
      if(!input.value.trim()) {input.value='';input.reportValidity();return}
      project.name=input.value.trim();dirty=true;modal.close();render();
    };
  },
  room:(_,el)=>{
    if(project.room===el.dataset.room) return;
    if(project.keep.some(p=>['sofa','bed'].includes(p.kind))) notice('При смене комнаты убрали из плана прежнее спальное место. Остальная мебель сохранена.');
    project.room=el.dataset.room;
    project.keep=project.keep.filter(p=>!['sofa','bed'].includes(p.kind));
    change();render();
  },
  style:i=>{if(i!==project.style){project.style=i;change();render()}},
  upload:()=>$('#upload').click(),
  photo:i=>{activePhoto=i;render()},
  remove:()=>{
    photoColors.delete(source());URL.revokeObjectURL(project.photos.splice(activePhoto,1)[0]);
    activePhoto=0;render();
  },
  zoom:()=>popup(project.photos.length?'Ваше фото':'Пример комнаты',`<img src="${source()}" alt="Комната">`,'lightbox'),
  inspiration:()=>popup('Пример стиля · '+styleNames[project.style],`<img src="${reference()}" alt="Пример стиля"><p>Это пример оформления. Размеры и конкретные предметы смотрите на плане.</p>`,'lightbox'),
  step:i=>{if(i===0||project.variants.length){step=i;render(true)}},
  variant:i=>{project.variant=i;selected=0;dirty=true;render()},
  select:i=>markSelected(i),
  shopping:()=>{step=2;render(true)},
  swap:swaps,
  replace:(i,el)=>{
    const replacement=[...CATALOG,...project.custom].find(p=>p.id===el.dataset.id);
    const next=Engine.swap(project,items(),i,replacement);
    if (!next) return;
    remember();project.variants[project.variant]=next;
    dirty=true;selected=i;modal.close();render();notice('Предмет заменён. Новый итог — '+money(Engine.total(next)));
  },
  new:()=>openProject(-1),
  open:i=>openProject(i),
  confirmOpen:i=>openProject(i,true),
  delete:i=>popup('Удалить проект?',`<p>«${escapeText(saved[i].name)}» исчезнет из этого браузера.</p>${button('confirmDelete','Удалить','primary wide',`data-i="${i}"`)}${button('projects','Отмена','plain wide')}`),
  confirmDelete:i=>{
    if(!write(saved.filter((_,k)=>k!==i))) return;
    if(!saved.some(s=>s.id===project.id)) project.id=null;
    render();projects();
  }
};
document.addEventListener('click',e=>{
  const el=e.target.closest('button[data-do]');
  if(el&&!el.disabled) actions[el.dataset.do](Number(el.dataset.i),el);
});
modal.addEventListener('close',()=>{if(!modal.open) modal.replaceChildren()});
modal.addEventListener('click',e=>{
  if(e.target!==modal) return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close();
});
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
render();
