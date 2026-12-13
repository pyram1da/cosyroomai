'use strict';

const Tour = (() => {
  const flag='cosy-room-tour-seen';
  function invite() {
    try { if (localStorage.getItem(flag)) return; } catch {}
    $('#tour-invite').hidden=false;
  }
  function dismiss() {
    $('#tour-invite').hidden=true;
    try { localStorage.setItem(flag,'1'); } catch {}
  }

  // Keep the example isolated, even if the user's dimensions are incomplete.
  function start() {
    dismiss();
    const example=initial();
    const variants=Engine.generate(example);
    let variant=0;
    const slides=[
      ['Задайте размеры и бюджет',
       'Введите замеры, сумму и выберите стиль. Настройте проёмы в разделе «Дверь и окно». Откройте «Мебель», чтобы выбрать кровать вместо дивана и отметить свои вещи.'],
      ['Сравните расстановки',
       'Переключите варианты под моделью. В проекте можно двигать мебель, менять свет и гулять по комнате. Режим «Проход» покажет путь от двери до выбранной вещи.'],
      ['Проверьте список покупок',
       'В разделе «Покупки» можно заменить товар, снизить стоимость комплекта и сохранить смету в PDF. Цены в примере учебные. Файл проекта можно передать команде.']
    ];
    popup('Как это работает',`<div class="tour-progress" aria-hidden="true">${slides.map(()=>'<i></i>').join('')}</div>
      <section id="tour-slide" aria-live="polite"></section>
      <div class="tour-nav">
        <button class="plain" id="tour-back"></button>
        <button class="primary" id="tour-next"></button>
      </div>`,'tour-dialog');
    const content=$('#tour-slide'),back=$('#tour-back'),next=$('#tour-next');
    function show(i) {
      const [headline,details]=slides[i];
      const list=variants[variant];
      modal.querySelectorAll('.tour-progress i').forEach((el,k)=>el.classList.toggle('filled',k<=i));
      content.innerHTML=`<small>Пример · Шаг ${i+1} из ${slides.length}</small>
        <h3>${headline}</h3>
        ${i===2?`<div class="tour-items">${list.map(p=>`<div>${productPicture(p)}<span>${escapeText(p.name)}</span><b>${money(p.price)}</b></div>`).join('')}
            <div class="tour-total">Итого <b>${money(Engine.total(list))} из ${money(example.budget)}</b></div></div>`:
          `<canvas width="960" height="490" aria-label="${i?'Вариант '+(variant+1):'Комната без мебели'}"></canvas>
           ${i?`<div class="tour-options">${variants.map((v,k)=>`<button class="option" aria-pressed="${variant===k}">Вариант ${k+1}<small>${money(Engine.total(v))}</small></button>`).join('')}</div>`:
           `<div class="tour-example">${example.width} × ${example.depth} см · ${styleNames[example.style]} · ${money(example.budget)}</div>`}`}
        <p>${details}</p>`;
      if (i!==2) {
        const canvas=content.querySelector('canvas');
        const preview=()=>Scene.draw(canvas,example,i?variants[variant]:[],{...cameraHome(),wall:example.wall,light:example.light,selected:-1});
        preview();
        const options=content.querySelectorAll('button');
        options.forEach((b,k)=>b.onclick=()=>{
          variant=k;
          options.forEach(el=>el.setAttribute('aria-pressed',el===b));
          canvas.setAttribute('aria-label',`Вариант ${k+1}`);
          preview();
        });
      }
      back.textContent=i?'Назад':'Пропустить';
      next.innerHTML=i===slides.length-1?'К проекту'+icon('check'):'Далее'+icon('next');
      back.onclick=()=>i?show(i-1):modal.close();
      next.onclick=()=>i===slides.length-1?modal.close():show(i+1);
      modal.scrollTop=0;
    }
    show(0);
    next.focus({preventScroll:true});
  }
  return {invite,dismiss,start};
})();
