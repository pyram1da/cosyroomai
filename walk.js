'use strict';

// First-person view shares the exact plan coordinates. A 40 cm square keeps
// the eye out of walls and furniture. The separate route tool uses 60–90 cm.
function walk() {
  const door=Engine.zones(project).door;
  const eye={x:door.x+45,y:door.y+45,z:146,
    yaw:{bottom:0,top:Math.PI,left:Math.PI/2,right:-Math.PI/2}[project.doorWall]};
  const entry={...eye};
  const blocks=items().map(p=>({x:p.x,y:p.y,w:p.rotated?p.d:p.w,d:p.rotated?p.w:p.d}));
  if(project.block) blocks.push(project.block);
  popup('Прогулка по комнате',`<div class="walk-view"><canvas id="eye" tabindex="0" aria-label="Вид от первого лица"></canvas>
      <svg class="mini" viewBox="-8 -8 ${project.width+16} ${project.depth+16}" aria-label="Ваше положение на плане">
        <rect width="${project.width}" height="${project.depth}" fill="#fffcf3" stroke="#264838" stroke-width="8"/>
        ${blocks.map(b=>`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.d}" fill="#a5ad9b"/>`).join('')}
        <g id="here"><path d="M0 -47 L26 -7 L-26 -7Z" fill="#c86733"/><circle r="19" fill="#214d3d" stroke="#fff" stroke-width="5"/></g>
      </svg>
    </div>
    <div class="walk-nav"><div>
      <p>Потяните за картинку, чтобы осмотреться. Движение — WASD или стрелки. Стрелки влево и вправо поворачивают камеру.</p>
      <button id="restart-walk" class="plain">${icon('home')}К двери</button>
    </div><div class="walk-pad">${[['ArrowLeft','Влево','↶'],['KeyW','Вперёд','↑'],['ArrowRight','Вправо','↷'],['KeyA','Шаг влево','←'],['KeyS','Назад','↓'],['KeyD','Шаг вправо','→']].map(([key,title,s])=>`<button aria-label="${title}" data-walk="${key}" title="${title}">${s}</button>`).join('')}</div></div>`,'walk');
  const canvas=$('#eye'),marker=$('#here');
  const keys=new Set(), allowed=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight']);
  let frame=0,previous=0,drag=null;
  function paint(fast) {
    if(!canvas.isConnected||!modal.open)return;
    previewScene(canvas,items(),{eye,fast});
    marker.setAttribute('transform',`translate(${eye.x} ${eye.y}) rotate(${eye.yaw*180/Math.PI})`);
  }
  function free(x,y) {
    return x>=20&&y>=20&&x<=project.width-20&&y<=project.depth-20&&
      !blocks.some(b=>x+20>b.x&&x-20<b.x+b.w&&y+20>b.y&&y-20<b.y+b.d);
  }
  function tick(now) {
    frame=0;
    if(!canvas.isConnected||!modal.open)return;
    const dt=previous?Math.min(.06,(now-previous)/1000):.025;
    previous=now;
    const held=k=>Number(keys.has(k));
    eye.yaw+=(held('ArrowRight')-held('ArrowLeft'))*2.15*dt;
    const forward=Math.max(held('KeyW'),held('ArrowUp'))-Math.max(held('KeyS'),held('ArrowDown'));
    const strafe=held('KeyD')-held('KeyA');
    const scale=dt*140/Math.max(1,Math.hypot(forward,strafe));
    const dx=(Math.sin(eye.yaw)*forward+Math.cos(eye.yaw)*strafe)*scale;
    const dy=(-Math.cos(eye.yaw)*forward+Math.sin(eye.yaw)*strafe)*scale;
    if(free(eye.x+dx,eye.y))eye.x+=dx;
    if(free(eye.x,eye.y+dy))eye.y+=dy;
    paint(!!keys.size||!!drag);
    if(keys.size)frame=requestAnimationFrame(tick);
    else previous=0;
  }
  function start(key) {
    keys.add(key);
    if(!frame)tick(performance.now());
  }
  function keypress(e) {
    if(!allowed.has(e.code)||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    if(e.type==='keydown')start(e.code);else keys.delete(e.code);
  }
  function stop() {
    keys.clear();drag=null;
    if(frame) cancelAnimationFrame(frame);
    frame=previous=0;
  }
  function refresh(){if(!frame)frame=requestAnimationFrame(tick)}
  window.addEventListener('keydown',keypress);
  window.addEventListener('keyup',keypress);
  window.addEventListener('blur',stop);
  const resize=new ResizeObserver(refresh);
  resize.observe(canvas);
  modal.addEventListener('close',()=>{
    stop();resize.disconnect();
    window.removeEventListener('keydown',keypress);
    window.removeEventListener('keyup',keypress);
    window.removeEventListener('blur',stop);
  },{once:true});
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,yaw:eye.yaw};
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    eye.yaw=drag.yaw+(drag.x-e.clientX)*.008;
    refresh();
  };
  canvas.onlostpointercapture=()=>{drag=null;refresh()};
  for (const btn of modal.querySelectorAll('[data-walk]')) {
    btn.onpointerdown=e=>{
      btn.setPointerCapture(e.pointerId);
      start(btn.dataset.walk);
    };
    btn.onlostpointercapture=()=>keys.delete(btn.dataset.walk);
    btn.onclick=e=>{
      if(!e.detail){start(btn.dataset.walk);setTimeout(()=>keys.delete(btn.dataset.walk),120)}
    };
  }
  $('#restart-walk').onclick=()=>{stop();Object.assign(eye,entry);paint(false)};
  paint(false);
  canvas.focus({preventScroll:true});
}
