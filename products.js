'use strict';

// Custom models belong to one project. Their photos live only in this tab.
const productImages=new Map();
function clearImages() {
  for(const url of productImages.values())URL.revokeObjectURL(url);
  productImages.clear();
}
function illustration(p) {
  return productImages.has(p.id)?`<img class="product-img" alt="" src="${productImages.get(p.id)}">`:productPicture(p);
}
function catalogRecord(raw) {
  const {id,kind,name,price,w,d,style,color,url}=raw;
  const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  if (typeof id!=='string'||!/^mine-\d{1,16}$/.test(id)||typeof kind!=='string'||!Object.hasOwn(furniture,kind)||
      typeof name!=='string'||!name.trim()||name.length>32||/[\0-\x1f]/.test(name)||
      !int(price,1,500000)||!int(w,10,600)||!int(d,10,600)||!int(style,0,2)||
      typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||typeof url!=='string'||url.length>2048) throw Error();
  let link='';
  if (url) {
    const target=new URL(url);
    if(target.protocol!=='https:'||target.username||target.password||target.href.length>2048)throw Error();
    link=target.href;
  }
  return {id,kind,name:name.trim(),w,d,price,style,color,custom:true,url:link,shop:link?'Моя ссылка':'Мой товар'};
}
function catalogFrom(raw=[]) {
  if(!Array.isArray(raw)||raw.length>40)throw Error();
  const result=raw.map(catalogRecord);
  if(new Set(result.map(p=>p.id)).size!==result.length)throw Error();
  return result;
}
function addModel(index) {
  const old=items()[index];
  const kind=furniture[old.kind][0];
  popup('Добавить свой товар',`<p>${kind} заменит выбранную позицию. В 3D используем базовую форму с вашими размерами и цветом.</p>
    <form id="own-product" class="own-product">
      <label>Название<input id="own-name" class="input" required maxlength="32" placeholder="${kind} из магазина"></label>
      <div class="geo-controls">
       ${inputNumber('own-w','Ширина',old.w,'см',10,600)}
       ${inputNumber('own-d','Глубина',old.d,'см',10,600)}
       ${inputNumber('own-price','Цена',old.price,'₽',1,500000)}
       <label>Стиль<span class="select"><select id="own-style">${choices(styleNames,String(old.style))}</select>${icon('chevron')}</span></label>
      </div>
      <label class="picker">Цвет<input id="own-color" type="color" value="${old.color}"></label>
      <label>Ссылка на товар · по желанию<input class="input" type="url" id="own-url" maxlength="2048" placeholder="https://"></label>
      <label>Фото товара · до 10 МБ<input type="file" id="own-pic" accept="image/jpeg,image/png,image/webp"></label>
      <small>Фото видно только в этой вкладке. Ссылка войдёт в файлы проекта и список покупок.</small>
      <div id="own-error" role="alert" class="error"></div>
      <button class="primary wide">Проверить и заменить</button>
    </form>`);
  const form=$('#own-product'),error=$('#own-error');
  form.onsubmit=async e=>{
    e.preventDefault();
    let product;
    const field=key=>$('#own-'+key).value;
    try {
      if(project.custom.length>=40){error.textContent='В этом проекте уже 40 собственных товаров.';return}
      let serial=Date.now();
      while(project.custom.some(p=>p.id==='mine-'+serial))serial++;
      product=catalogRecord({id:'mine-'+serial,kind:old.kind,name:field('name'),price:+field('price'),
        w:+field('w'),d:+field('d'),style:+field('style'),color:field('color'),url:field('url').trim()});
    } catch {error.textContent='Проверьте название и адрес. Подходит только ссылка https:// без данных входа.';return}
    const next=Engine.swap(project,items(),index,product);
    if (!next) {
      error.textContent=Engine.total(items())-old.price+product.price>project.budget?'Покупка превысит бюджет.':'Недостаточно места. Проверьте габариты.';
      return;
    }
    const pic=$('#own-pic').files[0];
    if(pic) {
      if(pic.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(pic.type)) {
        error.textContent='Выберите JPG, PNG или WebP до 10 МБ.';return;
      }
      const url=URL.createObjectURL(pic);
      const img=new Image();
      img.src=url;
      form.querySelector('button').disabled=true;
      try {
        await img.decode();
        if(!form.isConnected||!modal.open){URL.revokeObjectURL(url);return}
        productImages.set(product.id,url);
      } catch {
        error.textContent='Не удалось открыть фото.';
        form.querySelector('button').disabled=false;URL.revokeObjectURL(url);return;
      }
    }
    project.custom.push(product);
    remember();project.variants[project.variant]=next;
    selected=index;dirty=true;modal.close();render();notice('Товар добавлен. Итого '+money(Engine.total(next)));
  };
}
