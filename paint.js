// Manual wall preview. The source blob belongs to the project, never to this dialog.
(function (root) {
  'use strict';
  const paints = [
    ['Молочный', '#f7eedb'], ['Песок', '#dabb95'], ['Терракота', '#c87858'],
    ['Шалфей', '#a8b399'], ['Хвоя', '#436957'], ['Дымчатый синий', '#839bad']
  ];

  function open(src, initialHex, applyColor) {
    const dialog = document.createElement('dialog');
    dialog.className = 'cr-paint';
    dialog.setAttribute('aria-labelledby', 'cr-paint-title');
    dialog.innerHTML = `
      <div class="cp-head"><h2 id="cr-paint-title">Примерка цвета стен</h2>
        <button type="button" class="cp-close" aria-label="Закрыть примерку">×</button></div>
      <div class="cp-grid">
        <div class="cp-work">
          <div class="cp-view"><canvas hidden tabindex="0" aria-label="Фото комнаты. Стрелки перемещают указатель, Enter ставит точку."></canvas></div>
          <div class="cp-tools">
            <button type="button" class="cp-undo">↶ Отменить точку</button>
            <button type="button" class="cp-clear">Сбросить</button>
            <label><input type="checkbox" checked> Контур</label>
          </div>
          <div class="cp-status" role="status">Открываем фото…</div>
        </div>
        <div class="cp-options">
          <div class="cp-toggle">
            <button type="button" class="cp-before" aria-pressed="false">До</button>
            <button type="button" class="cp-after" aria-pressed="true">После</button>
          </div>
          <div class="cp-color">
            <label>Цвет стены <span><input type="color" aria-label="Свой оттенок"><output></output></span></label>
            <div class="cp-palette">${paints.map(([name, value]) =>
              `<button type="button" title="${name}" aria-label="${name}" value="${value}" style="background:${value}"></button>`
            ).join('')}</div>
          </div>
          <label class="cp-strength">Плотность краски <output></output>
            <input type="range" min="10" max="100" step="1" value="90"></label>
          <div class="cp-actions">
            <button type="button" class="cp-save">Скачать PNG</button>
            <button type="button" class="cp-apply">Применить к 3D</button>
          </div>
          <small>В 3D оттенок изменится у всех стен. До закрытия окна скачайте примерку в PNG с длинной стороной до 2560 пикселей.</small>
        </div>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    const img = new Image();
    const preview = document.createElement('canvas');
    const canvas = find('canvas'), color = find('[type=color]'), guide = find('[type=checkbox]');
    const strength = find('[type=range]'), status = find('.cp-status');
    const undo = find('.cp-undo'), clear = find('.cp-clear'), save = find('.cp-save');
    const before = find('.cp-before'), after = find('.cp-after'), apply = find('.cp-apply');
    const points = [];
    let original = false, busy = false, cursor = null;
    color.value = /^#[0-9a-f]{6}$/i.test(initialHex) ? initialHex : '#a8b399';

    function resize(sheet, limit) {
      const ratio = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
      sheet.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      sheet.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    }

    function render(sheet, tint, markers) {
      const ctx = sheet.getContext('2d');
      const { width: w, height: h } = sheet;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sheet === canvas ? preview : img, 0, 0, w, h);
      const path = new Path2D();
      points.forEach(({x, y}) => path.lineTo(x * w, y * h));
      if (points.length >= 3) path.closePath();
      if (tint) {
        ctx.save();
        ctx.clip(path);
        // Remove the previous hue and tint the remaining light and shadow.
        // Multiplication preserves detail that an opaque fill would erase.
        ctx.globalAlpha = +strength.value / 100;
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = color.value;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      if (!markers) return;
      const scale = w / Math.max(1, sheet.getBoundingClientRect().width);
      ctx.save();
      ctx.strokeStyle = '#153b32';
      ctx.lineWidth = 3 * scale;
      ctx.stroke(path);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 1.5 * scale;
      ctx.setLineDash([6 * scale, 4 * scale]);
      ctx.stroke(path);
      ctx.setLineDash([]);
      for (const point of cursor ? [...points, cursor] : points) {
        ctx.beginPath();
        ctx.arc(point.x * w, point.y * h, (point === cursor ? 7 : 4) * scale, 0, 2 * Math.PI);
        ctx.fillStyle = point === cursor ? '#193f32' : '#c2693c';
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    function selectionError() {
      if (points.length < 3) return '';
      // Reject crossed contours and lines with no enclosed area.
      const turn = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
      let area = 0;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i+1) % points.length];
        area += a.x*b.y - b.x*a.y;
        for (let j = i + 2; j < points.length; j++) {
          const c = points[j], d = points[(j+1) % points.length];
          if (turn(a,b,c)*turn(a,b,d) < 0 && turn(c,d,a)*turn(c,d,b) < 0) {
            return 'Контур пересёкся. Отмените последнюю точку.';
          }
        }
      }
      return Math.abs(area) < 0.00001 ? 'Отметьте ещё один угол, чтобы выделить площадь стены.' : '';
    }

    function update() {
      const n = points.length, error = selectionError();
      const valid = n >= 3 && !error;
      if (!valid) original = false;
      undo.disabled = clear.disabled = !n;
      save.disabled = !valid || busy;
      apply.disabled = canvas.hidden;
      before.disabled = after.disabled = !valid;
      before.setAttribute('aria-pressed', original);
      after.setAttribute('aria-pressed', !original);
      guide.disabled = original;
      canvas.classList.toggle('cp-original', original);
      find('.cp-color output').textContent = color.value.toUpperCase();
      find('.cp-strength output').textContent = strength.value + '%';
      for (const button of dialog.querySelectorAll('.cp-palette button')) {
        button.setAttribute('aria-pressed', button.value === color.value);
      }
      if (canvas.hidden) return;
      render(canvas, valid && !original, !original && (guide.checked || !valid));
      status.classList.toggle('cp-error', !!error);
      status.textContent = error || (original ? 'Исходное фото. Нажмите «После», чтобы продолжить.' :
        !n ? 'Отметьте углы стены по порядку, обходя мебель. Цвет появится после третьей точки.' :
        !valid ? (n === 1 ? 'Отметьте ещё минимум два угла.' : 'Отметьте третий угол, чтобы увидеть цвет.') :
        'Углов в контуре — ' + n + '. Можно добавить ещё. PNG сохранится без разметки.');
    }

    function addPoint(x, y) {
      if (original) return;
      const last = points.at(-1);
      if (last && last.x === x && last.y === y) return;
      points.push({ x, y });
      guide.checked = true;
      update();
    }
    canvas.onclick = e => {
      const rect = canvas.getBoundingClientRect();
      cursor = null;
      addPoint((e.clientX-rect.left)/rect.width, (e.clientY-rect.top)/rect.height);
    };
    canvas.onkeydown = e => {
      if (original) return;
      const delta = {ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0]}[e.key];
      if (e.key === 'Enter' && cursor) return addPoint(cursor.x, cursor.y);
      if (!delta) return;
      e.preventDefault();
      cursor ??= {x:0.5, y:0.5};
      const move = (v, d) => Math.min(1, Math.max(0, v + d * (e.shiftKey ? 0.003 : 0.025)));
      cursor = { x: move(cursor.x, delta[0]), y: move(cursor.y, delta[1]) };
      guide.checked = true;
      update();
    };
    canvas.onblur = () => { if (cursor) { cursor = null; update(); } };
    undo.onclick = () => { points.pop(); original = false; guide.checked = true; update(); };
    clear.onclick = () => { points.length = 0; guide.checked = true; update(); };
    before.onclick = () => { original = true; update(); };
    after.onclick = () => { original = false; update(); };
    guide.onchange = update;
    color.oninput = strength.oninput = () => { original = false; update(); };
    for (const button of dialog.querySelectorAll('.cp-palette button')) {
      button.onclick = () => { color.value = button.value; original = false; update(); };
    }
    find('.cp-close').onclick = () => dialog.close();
    apply.onclick = () => { dialog.close(); applyColor(color.value); };
    save.onclick = () => {
      const output = document.createElement('canvas');
      resize(output, 2560);
      render(output, true, false);
      busy = save.disabled = true;
      output.toBlob(blob => {
        busy = false;
        if (!dialog.open) return;
        update();
        if (!blob) { status.textContent = 'Не удалось сохранить PNG. Попробуйте фото поменьше.'; return; }
        const link = document.createElement('a');
        link.download = 'CosyRoomAI-wall.png';
        link.href = URL.createObjectURL(blob);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      });
    };
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
    update();
    img.onload = () => {
      if (!dialog.open) return;
      resize(canvas, 1280);
      preview.width = canvas.width;
      preview.height = canvas.height;
      preview.getContext('2d').drawImage(img, 0, 0, preview.width, preview.height);
      canvas.hidden = false;
      update();
    };
    img.onerror = () => { status.textContent = 'Не удалось открыть фото. Загрузите его ещё раз.'; };
    img.src = src;
  }
  root.Paint = { open };
})(window);
