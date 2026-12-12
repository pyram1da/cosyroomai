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

  function obstacles(config, items, kind) {
    const { width: w, depth: d, door } = config;
    const x = door === 'left' ? 15 : door === 'right' ? w - 15 - DOOR : (w - DOOR) / 2;
    const zones = [{ l: x, r: x + DOOR, t: d - DOOR, b: d, error: 'Оставьте свободными 90 × 90 см у двери.' }];
    if (kind === 'shelf' || kind === 'wardrobe') {
      zones.push({ l: (w - WINDOW) / 2, r: (w + WINDOW) / 2, t: 0, b: GAP,
        error: 'Отодвиньте высокую мебель от окна на 60 см.' });
    }
    for (const item of items) {
      zones.push({ l: item.x - GAP, r: item.x + width(item) + GAP,
        t: item.y - GAP, b: item.y + depth(item) + GAP,
        error: 'Оставьте проход не менее 60 см между предметами.' });
    }
    return zones;
  }

  function conflict(x, y, w, d, zones) {
    for (const z of zones) {
      if (x < z.r && x + w > z.l && y < z.b && y + d > z.t) return z.error;
    }
    return null;
  }

  function check(config, items) {
    const errors = new Set();
    if (!positive(config.width) || !positive(config.depth)) errors.add('Укажите размеры комнаты.');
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
    if (item.kind === 'desk') return pos.y * 3 + Math.abs(pos.x - right / 2) + (pos.rotated ? 80 : 0);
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

  root.Engine = { generate, check, total, swap };
})(globalThis);
