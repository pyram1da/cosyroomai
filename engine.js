// All geometry uses centimetres, with (0, 0) in the top left of the plan.
(function (root) {
  'use strict';

  const GAP = 60;
  const DOOR = 90;
  const WINDOW = 140;
  const total = items => items.reduce((sum, item) => sum + (item.kept ? 0 : item.price), 0);
  const width = item => item.rotated ? item.d : item.w;
  const depth = item => item.rotated ? item.w : item.d;
  const positive = n => Number.isFinite(n) && n > 0;
  const vertical = wall => wall === 'left' || wall === 'right';

  function zones(config) {
    const { width, depth } = config;
    function opening(wall, pos, size, inset) {
      const length = vertical(wall) ? depth : width;
      const start = pos === 'left' ? 15 : pos === 'right' ? length - size - 15 : (length - size) / 2;
      return vertical(wall)
        ? { x: wall === 'right' ? width - inset : 0, y: start, w: inset, d: size }
        : { x: start, y: wall === 'bottom' ? depth - inset : 0, w: size, d: inset };
    }
    return {
      door: opening(config.doorWall ?? 'bottom', config.door, DOOR, DOOR),
      window: opening(config.windowWall ?? 'top', config.windowPos, WINDOW, GAP)
    };
  }

  function geometryErrors(config) {
    const { width, depth, block } = config;
    if (!positive(width) || !positive(depth)) return ['Укажите размеры комнаты.'];
    const errors = [];
    const valid = (value, choices) => value === undefined || choices.includes(value);
    if (![config.doorWall, config.windowWall].every(v => valid(v, ['left','right','bottom','top'])) ||
        ![config.door, config.windowPos].every(v => valid(v, ['left','right','center']))) {
      errors.push('Выберите стену и положение каждого проёма.');
    }
    const inside = r => r.x >= 0 && r.y >= 0 && r.x + r.w <= width && r.y + r.d <= depth;
    const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
    const { door, window } = zones(config);
    if (!inside(door) || !inside(window)) errors.push('Проёмы выходят за границы комнаты.');
    if (overlaps(door, window)) errors.push('Зоны двери и окна пересекаются. Сдвиньте один из проёмов.');
    if (block != null) {
      if (!Number.isFinite(block.x) || !Number.isFinite(block.y) || !positive(block.w) || !positive(block.d)) {
        errors.push('Проверьте размеры и положение препятствия.');
      } else if (!inside(block)) {
        errors.push('Препятствие выходит за границы комнаты.');
      } else {
        if (overlaps(block, door)) errors.push('Препятствие закрывает зону двери.');
        if (overlaps(block, window)) errors.push('Препятствие закрывает зону окна.');
      }
    }
    return errors;
  }

  function obstacles(config, items, kind) {
    const { door, window } = zones(config);
    const area = ({ x, y, w, d }, error) => ({ l: x, r: x + w, t: y, b: y + d, error });
    const result = [area(door, 'Оставьте свободными 90 × 90 см у двери.')];
    if (kind === 'shelf' || kind === 'wardrobe') {
      result.push(area(window, 'Отодвиньте высокую мебель от окна на 60 см.'));
    }
    if (config.block) result.push(area(config.block, 'Мебель пересекает препятствие.'));
    for (const item of items) {
      result.push({ l: item.x - GAP, r: item.x + width(item) + GAP,
        t: item.y - GAP, b: item.y + depth(item) + GAP,
        error: 'Оставьте проход не менее 60 см между предметами.' });
    }
    return result;
  }

  function conflict(x, y, w, d, zones) {
    for (const z of zones) {
      if (x < z.r && x + w > z.l && y < z.b && y + d > z.t) return z.error;
    }
    return null;
  }

  function check(config, items) {
    const errors = new Set(geometryErrors(config));
    if (!Number.isFinite(total(items)) || !positive(config.budget) || total(items) > config.budget) {
      errors.add('Стоимость подборки превышает бюджет.');
    }
    items.forEach((item, index) => {
      const { x, y } = item;
      const w = width(item), d = depth(item);
      if (!positive(w) || !positive(d) || !Number.isFinite(x) || !Number.isFinite(y)) {
        errors.add('Проверьте размеры и положение мебели.');
      } else if (x < 0 || y < 0 || x + w > config.width || y + d > config.depth) {
        errors.add('Мебель выходит за границы комнаты.');
      } else {
        const error = conflict(x, y, w, d, obstacles(config, items.slice(0, index), item.kind));
        if (error) errors.add(error);
      }
    });
    return [...errors];
  }

  // Every free rectangle is bounded by the room or obstacles. Their edges give
  // us feasible placements without scanning each square centimetre.
  function* placements(config, items, item, previous) {
    const zones = obstacles(config, items, item.kind);
    if (!positive(item.w) || !positive(item.d)) return;
    for (const rotated of [false, true]) {
      if (rotated && item.w === item.d) continue;
      const w = rotated ? item.d : item.w;
      const d = rotated ? item.w : item.d;
      const right = config.width - w, bottom = config.depth - d;
      if (right < 0 || bottom < 0) continue;
      const xs = new Set([0, right, Math.floor(right / 2)]);
      const ys = new Set([0, bottom, Math.floor(bottom / 2)]);
      if (previous) {
        xs.add(previous.x);
        ys.add(previous.y);
      }
      for (const z of zones) {
        xs.add(Math.floor(z.l - w)).add(Math.ceil(z.r));
        ys.add(Math.floor(z.t - d)).add(Math.ceil(z.b));
      }
      for (const x of xs) {
        if (x < 0 || x > right) continue;
        for (const y of ys) {
          if (y < 0 || y > bottom || conflict(x, y, w, d, zones)) continue;
          yield { x, y, rotated };
        }
      }
    }
  }

  function swap(config, items, index, product) {
    const old = items[index];
    if (!old || old.kept || !product || old.kind !== product.kind || product.kept) return null;
    const rest = items.filter((_, i) => i !== index);
    if (total(rest) + product.price > config.budget) return null;
    let best, distance = Infinity;
    for (const pos of placements(config, rest, product, old)) {
      const cost = (pos.x - old.x) ** 2 + (pos.y - old.y) ** 2 + (pos.rotated !== old.rotated ? 0.5 : 0);
      if (cost < distance) {
        distance = cost;
        best = pos;
      }
    }
    if (!best) return null;
    const result = items.slice();
    result[index] = { ...product, ...best };
    return check(config, result).length ? null : result;
  }

  function preference(config, item, pos, corner) {
    const w = pos.rotated ? item.d : item.w;
    const d = pos.rotated ? item.w : item.d;
    const right = config.width - w, bottom = config.depth - d;
    const x = corner % 2 ? right - pos.x : pos.x;
    const y = corner >= 2 ? bottom - pos.y : pos.y;
    // Keep the centre open, put a writing desk in natural light.
    if (item.kind === 'desk') {
      const wall = config.windowWall ?? 'top';
      const { window } = zones(config);
      const distance = { left: pos.x, right: right - pos.x, top: pos.y, bottom: bottom - pos.y }[wall];
      const offset = vertical(wall)
        ? pos.y + d / 2 - window.y - window.d / 2
        : pos.x + w / 2 - window.x - window.w / 2;
      return distance * 3 + Math.abs(offset) + (pos.rotated !== vertical(wall) ? 80 : 0);
    }
    const side = pos.x === 0 || pos.x === right;
    const front = pos.y === 0 || pos.y === bottom;
    const cornerCost = x + y;
    if (item.kind === 'sofa' || item.kind === 'bed') {
      return cornerCost + (pos.rotated === (corner < 2) ? 0 : 100);
    }
    // Keep storage against a wall and distribute seating around the room.
    const wall = item.kind === 'shelf' ? (pos.rotated ? side : front) : (side || front);
    return cornerCost + (wall ? 0 : 2000) + (side && front ? 0 : 350);
  }

  const profiles = [
    { extras: ['desk', 'shelf', 'chair', 'lamp'], premium: [] },
    { extras: ['chair', 'lamp', 'shelf', 'desk'], premium: ['sofa', 'bed', 'desk'] },
    { extras: ['shelf', 'desk', 'lamp', 'chair'], premium: ['shelf', 'chair', 'lamp'] }
  ];

  function generate(config) {
    const main = config.room === 'bed' ? 'bed' : 'sofa';
    const kept = (config.keep || []).map(item => ({ ...item, kept: true, price: 0 }));
    const owned = new Set(kept.map(item => item.kind));
    const results = [];
    if (check(config, []).length) return results;

    for (const [profileIndex, profile] of profiles.entries()) {
      function models(kind) {
        const order = profile.premium.includes(kind) ? -1 : 1;
        return root.CATALOG.filter(item => item.kind === kind && item.price <= config.budget)
          .sort((a, b) => Number(b.style === config.style) - Number(a.style === config.style)
            || order * (a.price - b.price));
      }

      const required = kept.map(item => [item]);
      if (!owned.has(main)) required.push(models(main));
      if (required.some(group => !group.length)) return [];
      required.sort((a, b) => b[0].w * b[0].d - a[0].w * a[0].d);
      const extras = profile.extras.filter(kind => !owned.has(kind)).map(models);

      for (let attempt = 0; attempt < 4; attempt++) {
        const corner = (attempt + profileIndex) % 4;
        const items = [];
        function candidates(item) {
          const cost = pos => preference(config, item, pos, corner);
          return [...placements(config, items, item)].sort((a, b) => cost(a) - cost(b));
        }

        // Backtrack for mandatory items only. Bound the effort for dense rooms.
        let remaining = 120;
        function placeRequired(index) {
          if (index === required.length) return true;
          if (--remaining < 0) return false;
          for (const item of required[index]) {
            for (const pos of candidates(item)) {
              items.push({ ...item, ...pos });
              if (placeRequired(index + 1)) return true;
              items.pop();
              if (remaining < 0) return false;
            }
          }
          return false;
        }
        if (!placeRequired(0)) continue;
        for (const group of extras) {
          for (const item of group) {
            if (total(items) + item.price > config.budget) continue;
            const pos = candidates(item)[0];
            if (!pos) continue;
            items.push({ ...item, ...pos });
            break;
          }
        }
        if (check(config, items).length) continue;
        const key = items.map(i => [i.id, i.x, i.y, i.rotated].join(':')).sort().join('|');
        if (results.some(result => result.key === key)) continue;
        const matching = items.filter(i => !i.kept && i.style === config.style).length;
        results.push({ key, items, profileIndex, score: items.length * 10 + matching });
      }
    }
    // Prefer a complete set in the requested style, then diversify alternatives.
    results.sort((a, b) => b.score - a.score);
    const chosen = [];
    while (results.length && chosen.length < 3) {
      const next = results.findIndex(r => !chosen.some(c => c.profileIndex === r.profileIndex));
      chosen.push(...results.splice(next < 0 ? 0 : next, 1));
    }
    return chosen.map(result => result.items);
  }

  // Search for a path of the centre of a square footprint. Unlike placement
  // checks, this uses physical outlines only: the square supplies its own gap.
  function route(config, items, index, span = GAP) {
    if (!items[index] || !positive(span) || span > DOOR || geometryErrors(config).length ||
        config.width > 800 || config.depth > 800) return null;
    const half = span / 2;
    const { door } = zones(config);
    const wall = config.doorWall ?? 'bottom';
    const startX = wall === 'left' ? half : wall === 'right' ? config.width - half : door.x + DOOR / 2;
    const startY = wall === 'top' ? half : wall === 'bottom' ? config.depth - half : door.y + DOOR / 2;
    const bodies = items.map(i => ({ x: i.x, y: i.y, w: width(i), d: depth(i) }));
    if (config.block) bodies.push(config.block);
    if (bodies.some(b => !positive(b.w) || !positive(b.d) ||
        !Number.isFinite(b.x) || !Number.isFinite(b.y))) return null;
    const solid = bodies.map(b => ({
      l: b.x - half, r: b.x + b.w + half, t: b.y - half, b: b.y + b.d + half
    }));
    const target = solid[index], item = bodies[index];
    // Aim at the face of the object rather than skimming one corner. A small
    // lamp against a wall may be narrower than half the footprint.
    const clampX = x => Math.max(half, Math.min(x, config.width - half));
    const clampY = y => Math.max(half, Math.min(y, config.depth - half));
    function reached(x, y) {
      return ((x === target.l || x === target.r) && y >= clampY(item.y) && y <= clampY(item.y + item.d)) ||
             ((y === target.t || y === target.b) && x >= clampX(item.x) && x <= clampX(item.x + item.w));
    }

    // Include exact contact coordinates, so a 60 cm passage starting e.g. at
    // 113 cm stays traversable even when it falls between regular grid lines.
    function axis(length, start, lo, hi) {
      const points = new Set([start, length - half, target[lo] + half, target[hi] - half]);
      for (let value = half; value < length - half; value += 5) points.add(value);
      for (const body of solid) points.add(body[lo]).add(body[hi]);
      return [...points].filter(v => v >= half && v <= length - half).sort((a, b) => a - b);
    }
    const xs = axis(config.width, startX, 'l', 'r');
    const ys = axis(config.depth, startY, 't', 'b');
    const cols = xs.length;
    const queue = new Int32Array(cols * ys.length);
    const prev = new Int32Array(queue.length).fill(-1);
    const start = ys.indexOf(startY) * cols + xs.indexOf(startX);
    queue[0] = prev[start] = start;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const current = queue[head];
      const col = current % cols, row = Math.floor(current / cols);
      const x = xs[col], y = ys[row];
      if (reached(x, y)) {
        const path = [];
        for (let i = current; ; i = prev[i]) {
          path.push({ x: xs[i % cols], y: ys[Math.floor(i / cols)] });
          if (i === start) return path.reverse();
        }
      }
      function visit(c, r) {
        const next = r * cols + c;
        if (prev[next] !== -1) return;
        // Test the whole swept segment, including both endpoints.
        const l = Math.min(x, xs[c]), right = Math.max(x, xs[c]);
        const t = Math.min(y, ys[r]), bottom = Math.max(y, ys[r]);
        for (const b of solid) {
          if (l < b.r && right > b.l && t < b.b && bottom > b.t) return;
        }
        queue[tail++] = next;
        prev[next] = current;
      }
      if (row > 0) visit(col, row - 1);
      if (row + 1 < ys.length) visit(col, row + 1);
      if (col > 0) visit(col - 1, row);
      if (col + 1 < cols) visit(col + 1, row);
    }
    return null;
  }

  function cheaper(config, items, target = 10000) {
    if (!positive(target) || check(config, items).length) return items;
    // Try only lower prices, keeping the project and every unmodified item intact.
    const choices = items.map(item => item.kept ? [] : root.CATALOG
      .filter(p => p.kind === item.kind && p.price < item.price)
      .sort((a, b) => a.price - b.price));
    const bestPossible = Array(items.length + 1).fill(0);
    for (let i = items.length - 1; i >= 0; i--) {
      bestPossible[i] = bestPossible[i + 1] + (choices[i].length ? items[i].price - choices[i][0].price : 0);
    }
    const goal = Math.min(target, bestPossible[0]);
    let best = items, savings = 0, changes = Infinity, styleChanges = Infinity;
    function search(list, index, amount, count, styles) {
      if (amount >= goal || index === list.length) {
        const better = savings < goal ? amount > savings : amount >= goal && (
          count < changes || (count === changes && (styles < styleChanges ||
            (styles === styleChanges && amount < savings))));
        if (better) {
          best = list;
          savings = amount;
          changes = count;
          styleChanges = styles;
        }
        return;
      }
      if (amount + bestPossible[index] < Math.min(goal, savings) || (savings >= goal && count >= changes)) return;
      search(list, index + 1, amount, count, styles);
      const old = items[index];
      for (const choice of choices[index]) {
        const next = swap(config, list, index, choice);
        if (next) search(next, index + 1, amount + old.price - choice.price, count + 1,
          styles + Number(choice.style !== old.style));
      }
    }
    if (goal > 0) search(items, 0, 0, 0, 0);
    return best;
  }

  root.Engine = { generate, check, total, swap, zones, geometryErrors, route, cheaper };
})(globalThis);
