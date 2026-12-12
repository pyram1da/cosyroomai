(function (root) {
  'use strict';

  // Only compare facing edges. A diagonal distance is not a passage width.
  function closest(items) {
    const boxes = items.map(i => ({
      x: i.x, y: i.y, right: i.x + (i.rotated ? i.d : i.w), bottom: i.y + (i.rotated ? i.w : i.d)
    }));
    let best;
    boxes.forEach((a, i) => {
      for (let j = 0; j < i; j++) {
        const b = boxes[j];
        const dx = Math.max(a.x - b.right, b.x - a.right);
        const dy = Math.max(a.y - b.bottom, b.y - a.bottom);
        if (dx >= 0 && dy >= 0) continue;
        const gap = Math.max(dx, dy);
        if (!best || gap < best.gap) best = { a: j + 1, b: i + 1, gap };
      }
    });
    return best;
  }

  function open(project, items) {
    const floor = project.width * project.depth - (project.block ? project.block.w * project.block.d : 0);
    const free = floor - items.reduce((area, i) => area + i.w * i.d, 0);
    const meters = n => (n / 10000).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
    const bought = items.filter(i => !i.kept);
    const mismatch = bought.filter(i => i.style !== project.style);
    const style = bought.length
      ? `${bought.length - mismatch.length} из ${bought.length}`
      : 'Только свои вещи';
    const styleTip = mismatch.length
      ? `У №${items.indexOf(mismatch[0])+1} другой стиль. В списке покупок проверьте замену в стиле «${styleNames[project.style]}».`
      : 'В 3D сравните оттенок стен при дневном и вечернем свете.';

    const sizes = [55, 60, 65].map(span => ({
      span, missing: items.filter((_, i) => !Engine.route(project, items, i, span))
    }));
    const problem = sizes[1].missing.length ? sizes[1] : sizes[2];
    const blocked = problem.missing.map(item =>
      `№${items.indexOf(item)+1} ${escapeText(item.name)}`).join(', ');
    const routeTip = blocked
      ? `Маршрут шириной ${problem.span} см не найден — ${blocked}. Попробуйте сдвинуть мебель ближе ко входу.`
      : 'Для каждого предмета найден путь шириной 65 см. Проверьте отдельно, как открываются ящики.';
    const pair = closest(items);
    const gapTip = pair
      ? `Между №${pair.a} и №${pair.b} на плане ${pair.gap} см. Если зазор на 5 см меньше, останется <b>${pair.gap-5} см</b>.` +
        (pair.gap < 65 ? ' Перепроверьте этот замер.' : '')
      : 'Проверьте на месте, останется ли проход в 60 см с учётом плинтусов и выступов.';

    popup('Проверка проекта', `<div class="review-room">
      <div class="review-summary">
        <div>Свободный пол<strong>${meters(free)} из ${meters(floor)} м²</strong></div>
        <div>Покупки в стиле «${styleNames[project.style]}»<strong>${style}</strong></div>
      </div>
      <h3>Если замер отличается на 5 см</h3>
      <p>${gapTip}</p>
      <h3>К скольким предметам можно пройти от двери</h3>
      <div class="review-paths">${sizes.map(({span, missing}) =>
        `<div class="${missing.length ? 'review-tight' : ''}">${span} см<strong>${items.length - missing.length} из ${items.length}</strong></div>`
      ).join('')}</div>
      <p>${routeTip}</p>
      <p>${styleTip}</p>
      <small>По плану движется квадрат указанной ширины. Сравнение не учитывает одновременные ошибки нескольких замеров.</small>
    </div>`);
  }

  root.Advice = { open };
})(window);
