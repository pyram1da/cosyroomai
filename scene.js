// Centimetres, Z up. Software rasterisation keeps all views, picking and shadows
// independent of GPU support. The same meshes work with both camera projections.
(function(root) {
'use strict';
const {sin,cos,hypot,min,max,abs,round,ceil,floor,PI} = Math;
const clamp = (n,l=0,h=1) => max(l,min(h,n));
const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const tone = (hex,k) => '#' + rgb(hex).map(v=>round(clamp(v*k,0,255)).toString(16).padStart(2,'0')).join('');
const random = seed => () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const cache = new WeakMap();

// Vertex attributes: camera X, Y, depth followed by R,G,B and texture U,V.
// Perspective clipping happens in view space, before dividing by depth.
function renderer(canvas,W,D,options,state) {
  const cw=canvas.width,ch=canvas.height,eye=options.eye;
  const yaw=eye?.yaw ?? options.yaw ?? -.55, pitch=clamp(options.pitch??.65,.08,1.56);
  const c=cos(yaw),s=sin(yaw),cp=cos(pitch),sp=sin(pitch);
  const quality=options.fast?260000:1800000;
  const ratio=min(options.fast?1:1.55,Math.sqrt(quality/(cw*ch)));
  const w=max(1,round(cw*ratio)),h=max(1,round(ch*ratio));
  const zoom=options.zoom||1;
  const scale=zoom*min(w*.93/(abs(c)*(W+22)+abs(s)*(D+22)),
    h*.93/((abs(s)*(W+22)+abs(c)*(D+22))*sp+272*cp));
  const focal=min(w*.79,h*.98)*zoom, horizon=h*.38;
  const camera = eye?[eye.x,eye.y,eye.z??146]:[W*.5,D*.5,119];
  const view = [-s*cp,c*cp,sp];
  const canvas2d=canvas.getContext('2d');
  if (state.frame?.width!==w || state.frame?.height!==h) {
    const layer=document.createElement('canvas');
    layer.width=w;layer.height=h;
    const context=layer.getContext('2d');
    const frame=context.createImageData(w,h);
    Object.assign(state,{layer,context,frame,pixels:new Uint32Array(frame.data.buffer),
      depth:new Float32Array(w*h),ids:new Int16Array(w*h)});
  }
  const {frame,pixels,depth,ids,layer,context}=state;
  pixels.fill(0);depth.fill(-Infinity);ids.fill(-1);

  function transform(x,y,z) {
    x-=camera[0];y-=camera[1];z-=camera[2];
    const a=c*x+s*y,b=-s*x+c*y;
    return eye?[a,-z,-b]:[w/2+a*scale,h/2+(b*sp-z*cp)*scale,b*cp+z*sp];
  }
  function plane(px,py) {
    const u=px*w/cw-w/2,v=py*h/ch;
    if(eye && v<=horizon) return {x:NaN,y:NaN};
    const a=eye?u*camera[2]/(v-horizon):u/scale;
    const b=eye?-focal*camera[2]/(v-horizon):((v-h/2)/scale-camera[2]*cp)/sp;
    return {x:camera[0]+c*a-s*b,y:camera[1]+s*a+c*b};
  }
  function project(p) {
    const k=1/p[2];
    return [w/2+focal*p[0]*k,horizon+focal*p[1]*k,k,p[3]*k,p[4]*k,p[5]*k,p[6]*k,p[7]*k];
  }
  function triangle(a,b,d,tex,id) {
    if(!eye) return scan(a,b,d,tex,id);
    if(min(a[2],b[2],d[2])>=2) return scan(project(a),project(b),project(d),tex,id);
    if(max(a[2],b[2],d[2])<2) return;
    const pts=[];
    let prev=d;
    for(const next of [a,b,d]){
      if((prev[2]>=2)!==(next[2]>=2)){
        const t=(2-prev[2])/(next[2]-prev[2]);
        pts.push(project(prev.map((n,i)=>n+t*(next[i]-n))));
      }
      if(next[2]>=2) pts.push(project(next));
      prev=next;
    }
    for(let i=2;i<pts.length;i++)scan(pts[0],pts[i-1],pts[i],tex,id);
  }
  function scan(a,b,d,tex,id){
    let temp;
    if(a[1]>b[1]){temp=b;b=a;a=temp}
    if(b[1]>d[1]){temp=b;b=d;d=temp}
    if(a[1]>b[1]){temp=b;b=a;a=temp}
    const y0=max(0,ceil(a[1]-.5)),y1=min(h,ceil(d[1]-.5));
    if(y0>=y1)return;
    const ax=a[0],ay=a[1],bx=b[0]-ax,by=b[1]-ay,dx=d[0]-ax,dy=d[1]-ay;
    const area=bx*dy-by*dx;
    if(abs(area)<.00001)return;
    const dL=dy/area,dR=-by/area;
    const dz=dL*(b[2]-a[2])+dR*(d[2]-a[2]);
    const dr=dL*(b[3]-a[3])+dR*(d[3]-a[3]);
    const dg=dL*(b[4]-a[4])+dR*(d[4]-a[4]);
    const db=dL*(b[5]-a[5])+dR*(d[5]-a[5]);
    const du=dL*(b[6]-a[6])+dR*(d[6]-a[6]);
    const dv=dL*(b[7]-a[7])+dR*(d[7]-a[7]);
    const data=tex?.data,tw=tex?.width,th=tex?.height;
    for(let y=y0;y<y1;y++) {
      const t=y+.5-ay;
      const left=ax+dx*t/dy,right=t<by?ax+bx*t/by:b[0]+(dx-bx)*(t-by)/(dy-by);
      const x0=max(0,ceil(min(left,right)-.5)),x1=min(w,ceil(max(left,right)-.5));
      if(x0>=x1)continue;
      const l=((x0+.5-ax)*dy-t*dx)/area, k=(t*bx-(x0+.5-ax)*by)/area, m=1-k-l;
      let z=a[2]*m+b[2]*l+d[2]*k;
      let r=a[3]*m+b[3]*l+d[3]*k,g=a[4]*m+b[4]*l+d[4]*k,bl=a[5]*m+b[5]*l+d[5]*k;
      let u=a[6]*m+b[6]*l+d[6]*k,v=a[7]*m+b[7]*l+d[7]*k;
      for(let j=y*w+x0,end=y*w+x1;j<end;j++,z+=dz,r+=dr,g+=dg,bl+=db,u+=du,v+=dv){
        if(z<=depth[j])continue;
        depth[j]=z;ids[j]=id;
        const f=eye?1/z:1;
        if(data){
          const x=min(tw-1,max(0,(u*f)|0)),y=min(th-1,max(0,(v*f)|0));
          pixels[j]=data[y*tw+x];
        } else {
          const noise=(Math.imul(j^(j>>>11),0x92d68ca3)>>>29)-3;
          pixels[j]=0xff000000|min(255,max(0,r*f+noise))|
            (min(255,max(0,g*f+noise))<<8)|(min(255,max(0,bl*f+noise))<<16);
        }
      }
    }
  }
  function finish() {
    // Outline only visible pixels. Buried parts cannot capture a click.
    if(options.selected>=0) {
      const id=options.selected,p=max(1,round(w*.0025));
      for(let i=p*w+p;i<ids.length-p*w-p;i++) if(ids[i]===id&&
          (ids[i-p]!==id||ids[i+p]!==id||ids[i-p*w]!==id||ids[i+p*w]!==id))pixels[i]=0xff557b19;
    }
    context.putImageData(frame,0,0);
    canvas2d.save();
    canvas2d.setTransform(1,0,0,1,0,0);
    canvas2d.clearRect(0,0,cw,ch);
    if(!eye) {
      // Diffuse ground shadow around the plinth.
      canvas2d.save();
      canvas2d.scale(cw/w,ch/h);
      canvas2d.beginPath();
      for(const [x,y] of [[0,0],[W,0],[W,D],[0,D]]){
        const p=transform(x,y,-14);
        canvas2d.lineTo(p[0],p[1]);
      }
      canvas2d.closePath();
      canvas2d.shadowColor='rgba(55,37,22,.29)';
      canvas2d.shadowBlur=min(cw,ch)*.04;
      canvas2d.shadowOffsetY=ch*.016;
      canvas2d.fillStyle='#987f67';canvas2d.fill();canvas2d.restore();
    }
    canvas2d.drawImage(layer,0,0,cw,ch);canvas2d.restore();
    return {floor:plane,hit(px,py){
      if(px<0||py<0||px>=cw||py>=ch)return -1;
      return max(-1,ids[floor(py*h/ch)*w+floor(px*w/cw)]??-1);
    }};
  }
  return {view,camera,eye,transform,triangle,finish};
}

function texture(width,height,paint){
  const sheet=document.createElement('canvas'),k=min(2.4,1344/max(width,height));
  sheet.width=round(width*k);sheet.height=round(height*k);
  const c=sheet.getContext('2d',{willReadFrequently:true});
  c.scale(sheet.width/width,sheet.height/height);
  paint(c);
  const data=new Uint32Array(c.getImageData(0,0,sheet.width,sheet.height).data.buffer);
  return {width:sheet.width,height:sheet.height,data};
}
function wash(c,x0,y0,x1,y1,stops) {
  const g=c.createLinearGradient(x0,y0,x1,y1);
  stops.forEach(([at,color])=>g.addColorStop(at,color));
  c.fillStyle=g;
}
function halo(c,x,y,rx,ry,color) {
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(1,'#00000000');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function dust(c,w,h,amount=1) {
  const r=random(173);
  c.fillStyle='#56391720';
  for(let i=0;i<w*h*.08*amount;i++) c.fillRect(r()*w,r()*h,.65,.65);
}
function surfaceTexture(W,D,config,items,window,light) {
  return texture(W,D,c=>{
    const seed=random(34),loft=config.style===2;
    const base=loft?'#b08462':config.style===1?'#decebb':'#d6b189';
    c.fillStyle=tone(base,.69);c.fillRect(0,0,W,D);
    for(let y=0;y<D;y+=17) {
      for(let x=-seed()*135;x<W;x+=143){
        const pl=tone(base,.92+seed()*.13);
        wash(c,x,y,x+16,y+18,[[0,tone(pl,1.05)],[.39,pl],[1,tone(pl,.97)]]);
        c.fillRect(x+.42,y+.5,142.58,16.5);
        for(let l=0;l<14;l++){
          const a=x+seed()*73,b=y+1+seed()*14;
          c.strokeStyle=l%3?'#74442120':'#fff6db59';c.lineWidth=.25+seed()*.53;
          c.beginPath();c.moveTo(a,b);c.quadraticCurveTo(a+18,b+2*seed()-1,a+67*seed(),b+1);c.stroke();
        }
      }
    }
    // A flat woven accent under the seating area, entirely decorative.
    const rw=min(216,W*.54),rd=min(157,D*.49),x=(W-rw)/2,y=(D-rd)/2;
    c.save();c.translate(x,y);
    c.fillStyle='#522d143b';c.fillRect(-1,1,rw+3,rd+2);
    c.fillStyle=loft?'#b4a694':'#e9dfc9';c.fillRect(0,0,rw,rd);
    c.strokeStyle=loft?'#69544490':'#a58a698c';
    c.lineWidth=1.6;c.strokeRect(4,4,rw-8,rd-8);
    c.lineWidth=.75;c.strokeRect(8,8,rw-16,rd-16);
    c.lineWidth=1;
    for(let j=2;j<rd-2;j+=2.1){
      c.fillStyle='#7d6a5421';c.fillRect(0,j,rw,.4);
      c.fillStyle='#f0e2cb';c.fillRect(-3-seed(),j,4,1);c.fillRect(rw,j,3+seed(),1);
    }
    for(let i=0;i<5;i++){
      const a=rw*(i+1)/6;
      c.beginPath();c.moveTo(a-12,rd*.5);c.lineTo(a,rd*.5-20);c.lineTo(a+12,rd*.5);
      c.lineTo(a,rd*.5+20);c.closePath();c.stroke();
      c.fillStyle=loft?'#89563f93':'#ae76565e';c.fillRect(a-3,rd*.5-3,6,6);
    }
    c.restore();
    const evening=light==='evening',morning=light==='morning';
    c.fillStyle=evening?'#2a2a4e96':morning?'#cc713226':'#46261714';c.fillRect(0,0,W,D);
    if(!evening){
      const size=morning?1.38:.75;
      c.save();
      const rot={top:0,bottom:PI,left:-PI/2,right:PI/2}[window.side];
      c.translate(window.x,window.y);c.rotate(rot);
      halo(c,0,110,210,270,morning?'#ffcb8f80':'#ffffef69');
      c.transform(1,0,morning?.42:-.25,size,0,0);
      c.fillStyle=morning?'#ffdb98aa':'#fff4c67e';
      c.shadowColor='#fff4cc91';c.shadowBlur=7;
      for(const dx of [-65,3]){
        c.fillRect(dx,87,62,81);c.fillRect(dx,173,62,50);
      }
      c.restore();
    }
    for(const [a,b,p,q] of [[0,0,0,42],[W,0,W-42,0],[0,D,0,D-42],[0,0,42,0]]){
      wash(c,a,b,p,q,[[0,'#2d1f1b66'],[.25,'#39271927'],[1,'#331e0900']]);
      c.fillRect(0,0,W,D);
    }
    for(const p of items) {
      const a=p.rotated?p.d:p.w,b=p.rotated?p.w:p.d;
      const cx=p.x+a*.5,cy=p.y+b*.5;
      if(p.kind==='lamp'&&evening) halo(c,cx,cy,160,160,'#ffb748c7');
      halo(c,cx,cy,a*.72+30,b*.72+25,'#22131280');
      c.save();
      c.shadowColor='#2f1d17ab';c.shadowBlur=17;
      c.fillStyle=p.kind==='desk'?'#3b21121a':'#2e1d1673';
      c.fillRect(p.x+3,p.y+4,max(a-6,1),max(b-6,1));c.restore();
    }
    dust(c,W,D);
  });
}
function wallTexture(length,side,base,openings,items,W,D,light,style) {
  return texture(length,250,c=>{
    const night=light==='evening',morning=light==='morning';
    const color=tone(base,(side==='top'||side==='right'?1:.93)*(night?.67:1));
    wash(c,0,0,0,250,[[0,tone(color,1.05)],[.55,color],[1,tone(color,.83)]]);
    c.fillRect(0,0,length,250);
    for(const x of [0,length]) {
      wash(c,x,0,x?length-64:64,0,[[0,'#2a1c1436'],[1,'#65503a00']]);
      c.fillRect(0,0,length,250);
    }
    const coords=(x,y)=>({top:[x,y],right:[y,W-x],bottom:[W-x,D-y],left:[D-y,x]})[side];
    for(const p of items) {
      const w=p.rotated?p.d:p.w,d=p.rotated?p.w:p.d;
      const [x,dist]=coords(p.x+w/2,p.y+d/2);
      if(dist>100)continue;
      if(p.kind==='lamp'&&night) halo(c,x,105,155,185,'#ffb04ee8');
      if(p.kind!=='lamp'){
        const h={shelf:185,bed:90,desk:76,chair:85,sofa:85}[p.kind]||75;
        const span=side==='top'||side==='bottom'?w:d;
        halo(c,x,250-h/2,span*.7+29,h*.87,'#41251256');
      }
    }
    dust(c,length,250);
    const rand=random(5431);
    for(const opening of openings){
      const center=opening.center;
      c.save();c.translate(center,0);
      if(opening.kind==='door'){
        c.fillStyle='#755b46';c.fillRect(-47,39,94,211);
        c.fillStyle='#f9eddc';c.fillRect(-46,40,92,210);
        c.fillStyle='#644d39';c.fillRect(-41,45,82,205);
        c.fillStyle=style===2?'#956545':'#dcbb92';c.fillRect(-40,46,80,204);
        for(let i=0;i<80;i++){
          c.fillStyle=i%2?'#e4b98e22':'#52371718';
          c.fillRect(-40+rand()*79,46+rand()*100,1,100);
        }
        for(const y of [55,154]){
          c.strokeStyle='#7b543a8a';c.lineWidth=1.6;c.strokeRect(-32,y,64,84);
          c.strokeStyle='#fff9e076';c.strokeRect(-31,y+1,64,84);
        }
        c.fillStyle='#523c2e';c.fillRect(29,143,4,14);c.fillRect(16,144,16,3);
      } else {
        halo(c,0,80,178,205,night?'#5361a671':morning?'#ffcd83bd':'#fffad9b6');
        c.save();c.beginPath();c.rect(-70,24,140,146);c.clip();
        const sky=night?['#25335b','#947684','#49555c']:morning?['#f5c27b','#fff5ca','#b3ac79']:['#9dccdd','#fffdec','#b1c88c'];
        wash(c,0,22,0,170,[[0,sky[0]],[.66,sky[1]],[1,sky[2]]]);c.fillRect(-72,22,144,149);
        for(let i=-74;i<76;i+=18) {
          const y=76+rand()*46;
          c.fillStyle=night?'#45455c':i%4?'#d7c8b3':'#e4d8c3';c.fillRect(i,y,17,100);
          for(let j=0;j<3;j++)for(let v=0;v<8;v++){
            c.fillStyle=night?(rand()>.5?'#e4ba74':'#3b3d51'):'#8296a473';c.fillRect(i+2+j*5,y+4+v*9,3,5);
          }
        }
        for(let i=0;i<110;i++){
          const x=rand()*160-80,y=139+rand()*44-abs(x)*.53;
          c.fillStyle=tone(night?'#29394b':morning?'#889257':'#879d63',.68+rand()*.45);
          c.beginPath();c.arc(x,y,rand()*13+4,0,PI*2);c.fill();
        }
        c.fillStyle=night?'#6785a336':'#fcfff43b';c.fillRect(-71,23,142,146);
        c.restore();
        c.lineWidth=6;c.strokeStyle='#fcf5e6';c.strokeRect(-68,26,136,140);
        c.fillStyle='#fcf5e6';c.fillRect(-2,25,4,144);c.fillRect(-68,69,136,4);
        c.fillStyle='#fffffe26';c.beginPath();c.moveTo(-64,155);c.lineTo(22,28);c.lineTo(55,28);c.lineTo(-42,160);c.fill();
        c.fillStyle='#725843';c.fillRect(-89,13,178,3);
        for(const dir of [-1,1]) {
          for(let j=0;j<5;j++){
            const start=dir*62+dir*j*5,end=start+dir*6;
            wash(c,start,0,end,0,[[0,'#ad9176cc'],[.46,'#ffefd2e6'],[1,'#b79b7ae3']]);
            c.fillRect(start,16,dir*6,211+rand()*5);
          }
        }
      }
      c.restore();
    }
    // Place an art print on an uninterrupted section of wall.
    const options=[.5,.31,.68,.18,.82].map(v=>length*v).filter(x=>x>48&&x<length-48);
    const center=options.find(x=>openings.every(p=>abs(p.center-x)>(p.kind==='door'?100:146)));
    if(center!==undefined){
      c.save();c.translate(center,88);
      c.fillStyle='#3a211b4b';c.fillRect(-37,-46,80,100);
      c.fillStyle=style===2?'#362f29':'#9b7955';c.fillRect(-40,-50,80,100);
      c.fillStyle='#fbf2df';c.fillRect(-37,-47,74,94);
      c.beginPath();c.rect(-30,-40,60,80);c.clip();c.fillStyle='#e7d8b8';c.fillRect(-30,-40,60,80);
      if(side==='left'||side==='right'){
        c.fillStyle=style===1?'#5c7978':'#c67143';c.beginPath();c.arc(-6,-14,13,0,7);c.fill();
        for(const [a,b,col] of [[25,25,'#b29a76'],[-23,38,'#747f64'],[12,54,'#395d50']]){
          c.fillStyle=col;c.beginPath();c.arc(a,b,32,0,7);c.fill();
        }
      } else {
        c.strokeStyle='#8c5a3f';c.lineWidth=2;
        for(let i=0;i<5;i++){
          c.beginPath();c.arc(-18,10,20+i*4,-PI,0);c.lineTo(2+i*4,50);c.stroke();
        }
        c.fillStyle='#597366';c.beginPath();c.arc(22,-29,14,0,7);c.fill();
        c.fillStyle='#b98155';c.beginPath();c.arc(-24,43,21,0,7);c.fill();
      }
      c.restore();
    }
    if(night||morning){c.fillStyle=night?'#44436634':'#ffb04922';c.fillRect(0,0,length,250)}
  });
}

function geometry(config,items,options,state,paint) {
  const {width:W,depth:D,style=0}=config,light=options.light||'day',wall=options.wall||'#e5dace';
  const night=light==='evening', morning=light==='morning';
  const zones=root.Engine?.zones?.(config);
  function opening(kind,side,pos) {
    const horizontal=side==='top'||side==='bottom',length=horizontal?W:D;
    const zone=zones?.[kind],size=kind==='door'?90:140;
    const center=zone?(horizontal?zone.x+zone.w/2:zone.y+zone.d/2):
      pos==='left'?15+size/2:pos==='right'?length-15-size/2:length/2;
    return {kind,side,center:side==='bottom'||side==='left'?length-center:center,
      x:horizontal?center:side==='left'?0:W,y:horizontal?side==='top'?0:D:center};
  }
  const win=opening('window',config.windowWall||'top',config.windowPos);
  const door=opening('door',config.doorWall||'bottom',config.door);
  const lamp=items.find(p=>p.kind==='lamp');
  const bulbs=lamp?[lamp.x+lamp.w/2,lamp.y+lamp.d/2,145]:[W*.5,D*.5,190];
  // During a drag only stationary furniture contributes to baked shadows.
  // Refresh all surfaces on release. Camera motion can reuse every texture.
  const still=options.fast&&options.selected>=0?items.filter((_,i)=>i!==options.selected):items;
  const textureKey=JSON.stringify([W,D,wall,win,door,style,light,still.map(p=>[p.x,p.y,p.w,p.d,p.kind,p.rotated])]);
  if(state.key!==textureKey){
    state.key=textureKey;
    state.maps={};
  }
  const maps=state.maps;
  const {eye,view,camera,transform,triangle}=paint;
  let id=-1,ox=0,oy=0,A=1,B=0,C=0,E=1;
  function basis(x=0,y=0,turn=0,kx=1,ky=1){
    const c=round(cos(turn*PI/2)),s=round(sin(turn*PI/2));
    ox=x;oy=y;A=c*kx;B=-s*ky;C=s*kx;E=c*ky;
  }
  function point(x,y,z){return [ox+A*x+B*y,oy+C*x+E*y,z]}
  function visible(x,y,z,nx,ny,nz){
    const p=point(x,y,z),dx=A*nx+B*ny,dy=C*nx+E*ny;
    return eye?((camera[0]-p[0])*dx+(camera[1]-p[1])*dy+(camera[2]-z)*nz)>0:
      view[0]*dx+view[1]*dy+view[2]*nz>0;
  }
  function texFace(local,tex) {
    const vertices=local.map(([x,y,z],i)=>{
      const p=transform(...point(x,y,z));
      p.push(0,0,0,i===1||i===2?tex.width:0,i>=2?tex.height:0);
      return p;
    });
    const [a,b,c,d]=vertices;
    triangle(a,b,c,tex,id);triangle(c,d,a,tex,id);
  }
  function vertex(x,y,z,nx,ny,nz,color,glow=false){
    const p=point(x,y,z),v=transform(...p);
    const length=hypot(A*nx+B*ny,C*nx+E*ny,nz)||1;
    const u=(A*nx+B*ny)/length,f=(C*nx+E*ny)/length,t=nz/length;
    const how=(source,h)=>{
      const a=source.x-p[0],b=source.y-p[1],c=h-z;
      const dist=hypot(a,b,c)||1;
      return [.16+.84*max(0,(a*u+b*f+c*t)/dist),dist];
    };
    const [br,dist]=how(win,183);
    const shade=clamp(min(p[0],W-p[0],p[1],D-p[1],z)/60);
    let factor=.78+.15*t+.095*shade+br*.27*clamp(1.34-dist/512);
    if(id===-2)factor=.94+.15*t-.08*f;
    if(id===-3)factor=1.13;
    let r=factor,g=factor,b=factor;
    if(night) {
      const [intensity,d]=how({x:bulbs[0],y:bulbs[1]},bulbs[2]);
      const l=(intensity+.64)*clamp(1-d/405);
      r=factor*.58+l*.76;g=factor*.62+l*.48;b=factor*.78+l*.17;
    } else if(morning){r*=1.08;g*=.97;b*=.84}
    if(glow){r=1.55;g=1.32;b=1}
    v.push(color[0]*r,color[1]*g,color[2]*b,0,0);
    return v;
  }
  function quad(a,b,c,d){
    triangle(a,b,c,null,id);triangle(c,d,a,null,id);
  }
  function box(x,y,z,w,d,h,hex,r=0){
    const sizes=[w,d,h],base=[x,y,z],color=rgb(hex);
    r=min(r,w*.47,d*.47,h*.47);
    if(min(w,d,h)<=0)return;
    for(let axis=0;axis<3;axis++)for(const dir of [-1,1]){
      const normal=[0,0,0];normal[axis]=dir;
      const a=(axis+1)%3,b=(axis+2)%3;
      const fixed=dir>0?sizes[axis]:0;
      const face=base.slice();face[axis]+=fixed;
      if(!r&&!visible(...face,...normal))continue;
      const at=(u,v)=>{
        const local=[0,0,0];local[axis]=fixed;local[a]=u;local[b]=v;
        let n=normal;
        if(r){
          n=local.map((p,i)=>p-clamp(p,r,sizes[i]-r));
          const f=r/hypot(...n)-1;
          for(let i=0;i<3;i++)local[i]+=n[i]*f;
        }
        return vertex(x+local[0],y+local[1],z+local[2],...n,color);
      };
      if(!r){quad(at(0,0),at(sizes[a],0),at(sizes[a],sizes[b]),at(0,sizes[b]));continue}
      const steps=s=>[0,r,s-r,s];
      const row=steps(sizes[a]);
      let prev;
      for(const v of steps(sizes[b])){
        const line=row.map(u=>at(u,v));
        if(prev)for(let j=1;j<row.length;j++)quad(prev[j-1],prev[j],line[j],line[j-1]);
        prev=line;
      }
    }
  }
  function spindle(x,y,z,r1,r2,h,hex,glow=false,sections=16){
    const color=rgb(hex),slope=(r1-r2)/h;
    let a,b,cap;
    const center=vertex(x,y,z+h,0,0,1,color,glow);
    for(let j=0;j<=sections;j++){
      const u=cos(j*2*PI/sections),v=sin(j*2*PI/sections);
      const n=vertex(x+r1*u,y+r1*v,z,u,v,slope,color,glow);
      const m=vertex(x+r2*u,y+r2*v,z+h,u,v,slope,color,glow);
      const top=vertex(x+r2*u,y+r2*v,z+h,0,0,1,color,glow);
      if(j){quad(a,b,m,n);triangle(cap,top,center,null,id)}
      a=n;b=m;cap=top;
    }
  }
  function plant(x,y,z,k=1){
    spindle(x,y,z,6*k,9*k,13*k,'#af6743');
    spindle(x,y,z+12*k,9.5*k,9.5*k,2*k,'#d18b65');
    spindle(x,y,z+14*k,8*k,8*k,.5,'#4e3729');
    const base=14*k+z;
    for(let i=0;i<19;i++){
      const t=i*2.4,s=sin(t),c=cos(t),len=(11+i%6)*k,high=(20+(i%4)*4-i*.64)*k;
      const col=rgb(['#41714a','#778e4c','#587849','#35543c'][i%4]);
      const v=(a,b,h)=>vertex(x+c*a-s*b,y+s*a+c*b,base+h,c,s,1,col);
      const bottom=v(0,0,0),top=v(len,0,high),mid=v(len*.5,0,high*.8+3*k);
      for(const sign of [-1,1]) {
        const side=v(len*.48,sign*4*k,high*.65);
        quad(bottom,side,top,mid);
      }
    }
  }
  id=-2;
  box(-9,-9,-14,W+18,D+18,12,'#8e745c');
  box(-9,-9,-3,W+18,D+18,2.9,'#d7c3a9');
  if(eye)box(-1,-1,250,W+2,D+2,3,'#fff5de');
  id=-1;
  maps.floor??=surfaceTexture(W,D,config,still,win,light);
  texFace([[0,0,0],[W,0,0],[W,D,0],[0,D,0]],maps.floor);
  for(const [side,x,y,turn,len] of [['top',0,0,0,W],['right',W,0,1,D],['bottom',W,D,2,W],['left',0,D,3,D]]){
    basis(x,y,turn);
    const openings=[door,win].filter(p=>p.side===side);
    const front=!visible(0,0,0,0,1,0);
    if(!front){
      id=-2;
      box(-9,-9,0,len+18,8.85,250,tone(wall,.89));
      box(-9,-9,250,len+18,9,1.8,'#faf6e9');
      maps[side]??=wallTexture(len,side,wall,openings,still,W,D,light,style);
      texFace([[0,0,250],[len,0,250],[len,0,0],[0,0,0]],maps[side]);
      for(const {kind,center:a} of openings){
        if(kind!=='window')continue;
        id=-3;
        box(a-74,.1,78,148,12,4,'#ecdac7');
        box(a-72,.1,81,3,3,147,'#eee8df');
        box(a+69,.1,81,3,3,147,'#eee8df');
        const [px,py]=point(a-47,6,82);
        if(!items.some(p=>px>p.x-10&&px<p.x+(p.rotated?p.d:p.w)+10&&
           py>p.y-12&&py<p.y+(p.rotated?p.w:p.d)+12))plant(a-47,6,82,.57);
      }
    }
    id=-2;
    const h=front?3:8;
    if(side===door.side) {
      box(0,0,0,door.center-45,2,h,'#f3edde');
      box(door.center+45,0,0,len-door.center-45,2,h,'#f3edde');
      box(door.center-45,-8,0,90,12,.8,'#726250');
    }else box(0,0,0,len,2,h,'#f3edde');
    if(front&&side===win.side)box(win.center-70,-5,0,140,6,1,'#879fa2');
  }
  basis();
  id=-2;
  if(config.block){
    const p=config.block;
    box(p.x,p.y,0,p.w,p.d,250,wall);
    box(p.x,p.y,249,p.w,p.d,3,'#fef9eb');
  }
  function feet(w,d,h,col='#60452d'){
    for(const a of [9,w-9])for(const b of [8,d-8])spindle(a,b,0,2.2,3.8,h,col,false,8);
  }
  function seating(sofa,w,d,col) {
    const feetHeight=style===2?9:14;
    feet(w,d,feetHeight);
    const dark=tone(col,.89),light=tone(col,1.06);
    const arm=sofa?14:11;
    box(1,1,feetHeight,w-2,d-2,21,dark,5);
    box(1,1,23,w-2,17,59,col,6);
    const count=sofa?2:1,span=(w-arm*2)/count;
    for(let i=0;i<count;i++){
      const left=arm+i*span;
      box(left+.7,19,32,span-1.4,d-20,14,light,6);
      box(left+.65,11,45,span-1.3,18,40,col,8);
    }
    for(const a of [0,w-arm])box(a,5,21,arm,d-6,43,col,6);
    const pillow=style===1?'#dad1bd':style===2?'#535c58':'#c56e43';
    if(sofa){
      box(arm+2,29,44,36,19,34,pillow,9);
      box(w-arm-43,30,44,37,17,33,'#eee3c8',8);
      box(w-arm-58,39,44,29,18,24,'#667968',8);
    }else box(18,30,43,36,17,26,'#edcc9d',8);
  }
  function bed(w,d,col) {
    feet(w,d,15);box(2,1,13,w-4,d-2,18,col,4);
    box(0,0,2,w,10,102,col,4);
    for(let i=0;i<6;i++)box(3+i*(w-6)/6,7,40,(w-6)/6-1,8,59,tone(col,1.04),3);
    box(4,11,30,w-8,d-15,21,'#eee7db',8);
    box(2,59,39,w-4,d-60,19,'#f4ecdf',8);
    box(3,60,55,w-6,24,8,'#fffaf1',4);
    const quilt=['#80917a','#999b9b','#ac6243'][style];
    box(1,d-79,43,w-2,57,20,quilt,6);
    for(let i=0;i<5;i++)box(4,d-74+i*10,62.9,w-8,1,.4,tone(quilt,.84));
    for(const a of [9,w/2+3]){
      box(a,14,49,w/2-13,41,17,'#fffff8',8);
      box(a+6,30,57,w/2-25,24,18,'#e5d7bf',8);
    }
    box(w/2-21,45,62,42,19,18,tone(quilt,.92),8);
  }
  function desk(w,d,col){
    const frame=style===2?'#474338':tone(col,.9);
    for(const a of [4,w-8])for(const b of [3,d-8])box(a,b,0,4,5,72,frame);
    box(4,3,61,w-8,4,11,frame);
    box(w-39,6,54,34,d-9,18,frame);
    box(w-38,d-3,55,32,2,15,col,1);
    box(w-27,d-2,62,10,2,2,'#674930');
    box(0,0,72,w,d,4,col,1.5);
    // Closed keyboard tray, display, notebook and a potted plant.
    box(w*.5-17,14,76,34,24,1.4,'#b3b0a7');
    box(w*.5-17,13,76,34,1.5,23,'#454e51');
    box(w*.5-16,14.55,78,32,.2,20,'#779296');
    box(w*.5-15,17,77.45,30,12,.3,'#555758');
    for(let i=0;i<3;i++)box(6,23,76+2*i,17,21,2,['#717a59','#f5e1b5','#a8593b'][i]);
    spindle(w*.77,32,76,3.8,4.4,9,'#f7f1dc');
    plant(w-12,23,76,.8);
  }
  function shelf(w,d,col){
    const metal=style===2?'#454540':col;
    box(1,1,3,w-2,1.5,181,tone(col,.74));
    for(const a of [0,w-3])box(a,0,0,3,d,184,metal);
    const colors=['#586d61','#c18456','#ebd5b3','#9b4e39','#40525c','#b6c096','#f3e7d4'];
    for(let i=0;i<=5;i++){
      const z=4+i*35.4;
      box(0,1,z,w,d-1,3,col);
      if(i===5)continue;
      if(i===0){
        for(const a of [4,w*.5]) {
          box(a,7,7,w*.5-4,d-6,27,tone(col,1.06));
          box(a+11,d+1,25,6,1,2.3,'#583a27');
        }
      } else if(i===3){
        spindle(17,18,z+3,7,10,12,'#8c9f8c');
        spindle(17,18,z+15,10,4,9,'#9db19b');
        spindle(17,18,z+24,4,4,5,'#c4c9ad');
        for(let l=0;l<4;l++)box(w-29,6,z+3+l*3,24,20,3,colors[l+1]);
      }else{
        const rand=random(55*i);
        let x=4;
        for(let j=0;j<(i===4?8:11);j++){
          const bw=2+rand()*3.5,bh=17+rand()*10;
          if(x+bw>w-4)break;
          const y=d-1-rand()*3;
          box(x,y-17,z+3,bw,17,bh,colors[(i+j)%7]);
          box(x+.4,y,z+bh-2,bw-.8,.2,1,'#f1e2b9');x+=bw+.35;
        }
      }
    }
    plant(w*.36,d*.47,184,1);
  }
  function lampMesh(col){
    spindle(18,18,0,15,14,3,'#66543e',false,24);
    spindle(18,18,3,1.8,1.4,139,'#7c613f');
    spindle(18,18,128,18,13,30,night?'#ffe9a7':col,night,32);
    spindle(18,18,158,13,13,1,'#c7af8c');
    spindle(18,18,159,12,12,.3,'#fff1c8',night);
  }
  for(const [i,p] of items.entries()){
    id=i;
    const a=p.rotated?p.d:p.w,b=p.rotated?p.w:p.d;
    // Keep the same bounding rectangle as the plan, face into the room.
    const flip=p.rotated?p.x+a/2>W/2:p.y+b/2>D/2;
    const turn=p.rotated?(flip?1:-1):(flip?2:0);
    const w=({sofa:180,chair:76,bed:155,desk:112,shelf:68,lamp:36})[p.kind];
    const d=({sofa:88,chair:78,bed:209,desk:57,shelf:32,lamp:36})[p.kind];
    basis(p.x+(turn===1||turn===2?a:0),p.y+(turn===-1||turn===2?b:0),turn,p.w/w,p.d/d);
    const col=p.color||'#c6a381';
    if(p.kind==='sofa'||p.kind==='chair') seating(p.kind==='sofa',w,d,col);
    if(p.kind==='bed')bed(w,d,col);
    if(p.kind==='desk')desk(w,d,col);
    if(p.kind==='shelf')shelf(w,d,col);
    if(p.kind==='lamp')lampMesh(col);
  }
}
function draw(canvas,config,items,options={}) {
  const state=cache.get(canvas)||{};
  cache.set(canvas,state);
  const paint=renderer(canvas,config.width,config.depth,options,state);
  geometry(config,items,options,state,paint);
  return paint.finish();
}
root.Scene={draw};
})(globalThis);
