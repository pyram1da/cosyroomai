// Both sheets are built synchronously so printing stays inside the user's click.
(function () {
  'use strict';

  const escape = value => String(value).replace(/[&<>"']/g, ch =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
  const money = value => value.toLocaleString('ru-RU') + ' ₽';
  const hex = value => /^#[0-9a-f]{6}$/i.test(value) ? value : '#e5dace';
  const styles = ['Сканди', 'Минимализм', 'Лофт'];
  const lightNames = { day:'Дневной', morning:'Утренний', evening:'Вечерний' };

  function opening(wall, position) {
    const walls = { top:'Верхняя', bottom:'Нижняя', left:'Левая', right:'Правая' };
    const side = wall === 'left' || wall === 'right';
    const places = { left:side ? 'сверху' : 'слева', center:'по центру', right:side ? 'снизу' : 'справа' };
    return walls[wall] + ' стена, ' + places[position || 'center'];
  }

  function shopLink(item) {
    if (item.kept) return 'Уже есть';
    if (!/^https:\/\//i.test(item.url)) return item.custom ? 'Мой товар' : '—';
    return `<a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.shop)} ↗</a>`;
  }

  function furnitureRow(item, index) {
    return `<tr>
      <td><b class="rp-number">${index + 1}</b></td>
      <td>${escape(item.name)}</td>
      <td>${item.w} × ${item.d}</td>
      <td>${item.x} / ${item.y}${item.rotated ? ' · 90°' : ''}</td>
      <td>${shopLink(item)}</td>
      <td>${item.kept ? '0 ₽' : money(item.price)}</td>
    </tr>`;
  }

  function print(project, items, label, options, planHtml) {
    const paper = document.getElementById('paper');
    const { width, depth, budget, block } = project;
    const total = window.Engine.total(items);
    const kept = items.filter(item => item.kept).length;
    const custom = items.some(item => item.custom);
    const demo = items.some(item => !item.custom && !item.kept);
    const area = ((width * depth - (block ? block.w * block.d : 0)) / 10000)
      .toLocaleString('ru-RU', { maximumFractionDigits:2 });
    const room = project.room === 'bed' ? 'Спальня' : 'Гостиная';
    const style = styles[project.style];
    const wall = hex(options.wall);
    const date = new Date().toLocaleDateString('ru-RU', { day:'numeric', month:'long', year:'numeric' });
    const head = `<div class="rp-head">
        <div class="rp-brand">Cosy Room AI</div>
        <div>Москва · ${date}</div>
      </div>`;
    const foot = i => `<div class="rp-foot">
        <span>${room} · ${style} · Вариант ${project.variant + 1}</span><b>0${i} / 02</b>
      </div>`;
    const swatches = items.map((item, index) =>
      `<span style="background:${hex(item.color)}"><b>${index + 1}</b></span>`).join('');

    // planHtml is the app's own planMarkup(true). The title is always text.
    paper.innerHTML = `
      <section class="rp-page">
        ${head}
        <div class="rp-kicker">Дизайн-проект · Вариант ${project.variant + 1}</div>
        <h1 class="${label.length > 23 ? 'rp-long' : ''}"></h1>
        <div class="rp-meta">${label === room + ' · ' + style ? '' : room + ' · ' + style + ' · '}${width} × ${depth} см · ${area} м²${block ? ' без выступа' : ''}</div>
        <canvas width="1500" height="1020" aria-label="Трёхмерная модель комнаты"></canvas>
        <div class="rp-caption">
          <span>Трёхмерная модель · ${lightNames[options.light] || 'Дневной'} свет</span>
          <span><i style="background:${wall}"></i>Стены ${wall.toUpperCase()}</span>
        </div>
        <div class="rp-palette">
          <div><h2>Палитра мебели</h2>Номера соответствуют плану на второй странице.</div>
          <div class="rp-swatches">${swatches}</div>
        </div>
        <div class="rp-budget">
          <div class="rp-kicker">Бюджет на мебель</div>
          <div class="rp-pair">
            <div class="rp-value">${money(total)} <span>из ${money(budget)}</span></div>
            <div>Остаток <b>${money(budget - total)}</b></div>
          </div>
          <div class="rp-bar"><div style="width:${100 * total / budget}%"></div></div>
          <div class="rp-pair">
            <span>К покупке · ${items.length - kept} &nbsp; / &nbsp; Своя мебель · ${kept}</span>
            <span>${demo && !custom ? 'Учебные цены без доставки' : 'Без учёта доставки'}</span>
          </div>
        </div>
        ${foot(1)}
      </section>
      <section class="rp-page">
        ${head}
        <h2 class="rp-heading">План расстановки</h2>
        <div class="rp-plan">
          ${planHtml}
          <div class="rp-rules">
            <div><b>Дверь · 90 см</b>${opening(project.doorWall || 'bottom', project.door)}</div>
            <div><b>Окно · 140 см</b>${opening(project.windowWall || 'top', project.windowPos)}</div>
            ${block ? `<div><b>Выступ · ${block.w} × ${block.d} см</b>Слева ${block.x} см, сверху ${block.y} см</div>` : ''}
            <div><b>Сетка · 50 × 50 см</b>Между предметами от 60 см по одной из осей. Перед дверью свободно 90 × 90 см.</div>
          </div>
        </div>
        <h2 class="rp-heading">${kept === items.length ? 'Своя мебель' : 'Мебель и смета'}</h2>
        <p>Размеры и отступы указаны в сантиметрах. Отступы измеряются от левой и верхней стен до ближайшего края предмета. Поворот относительно исходного положения отмечен знаком 90°.</p>
        <table class="${custom ? 'rp-custom' : ''}">
          <thead><tr><th>№</th><th>Предмет</th><th>Ш × Г</th><th>Слева / сверху</th><th>Источник</th><th>Цена</th></tr></thead>
          <tbody>${items.map(furnitureRow).join('')}</tbody>
          <tfoot><tr><td colspan="5">${kept === items.length ? 'Покупки не нужны' : 'Итого без доставки'}</td><td>${money(total)}</td></tr></tfoot>
        </table>
        <div class="rp-advice">
          ${demo ? 'Цены каталога учебные. Ссылки магазинов ведут на аналоги. ' : ''}
          ${custom ? 'Ссылки на добавленные товары указаны вручную. ' : ''}
          ${kept < items.length ? 'Уточните размеры, цену и наличие у продавца. ' : ''}
          Проверьте проходы и открывание дверец и ящиков в самой комнате.
        </div>
        ${foot(2)}
      </section>`;
    try {
      paper.querySelector('h1').textContent = label;
      const logo = document.querySelector('.brand img');
      if (logo) paper.querySelectorAll('.rp-brand').forEach(el => el.prepend(logo.cloneNode()));
      window.Scene.draw(paper.querySelector('canvas'), project, items, {
        ...options, yaw:-0.55, pitch:0.65, zoom:1, selected:-1
      });
      window.print();
    } finally {
      paper.replaceChildren();
    }
  }

  window.Report = { print };
})();
