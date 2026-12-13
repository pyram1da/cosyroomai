const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../catalog.js');
require('../engine.js');
const { zones, geometryErrors, generate, check, route, total, cheaper } = Engine;
const config = { mainKind: 'sofa', width: 420, depth: 360, style: 0, budget: 65000 };
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;
const rect = i => i.rotated ? { ...i, w: i.d, d: i.w } : i;

test('Старые проекты сохраняют геометрию, обе боковые стены поддерживают верхний и нижний отступ', () => {
  assert.deepEqual(zones(config), {
    door: { x: 165, y: 270, w: 90, d: 90 }, window: { x: 140, y: 0, w: 140, d: 60 }
  });
  assert.deepEqual(zones({ ...config, doorWall: 'right', door: 'left', windowWall: 'left', windowPos: 'right' }), {
    door: { x: 330, y: 15, w: 90, d: 90 }, window: { x: 0, y: 205, w: 60, d: 140 }
  });
  assert.deepEqual(zones({ ...config, doorWall: 'top', door: 'right', windowWall: 'bottom', windowPos: 'left' }), {
    door: { x: 315, y: 0, w: 90, d: 90 }, window: { x: 15, y: 300, w: 140, d: 60 }
  });
  assert.deepEqual(zones({ ...config, doorWall: 'left', windowWall: 'right' }), {
    door: { x: 0, y: 135, w: 90, d: 90 }, window: { x: 360, y: 110, w: 60, d: 140 }
  });
});

test('Геометрия отклоняет перекрытие зон проёмов и некорректные препятствия', () => {
  const invalid = [
    { doorWall: 'top' },
    { doorWall: 'right', door: 'left', windowPos: 'right' },
    { doorWall: 'outside' },
    { block: { x: 10, y: 10, w: -1, d: 50 } },
    { block: { x: 10, y: NaN, w: 40, d: 40 } },
    { block: { x: 0, y: 0, w: 450, d: 50 } },
    { block: { x: 254, y: 301, w: 90, d: 40 } },
    { block: { x: 240, y: 59, w: 75, d: 90 } }
  ];
  for (const changes of invalid) {
    const request = { ...config, ...changes };
    assert.ok(geometryErrors(request).length);
    assert.deepEqual(check(request, []), geometryErrors(request));
    assert.deepEqual(generate(request), []);
  }
  assert.deepEqual(geometryErrors({ ...config, block: { x: 200, y: 60, w: 30, d: 210 } }), []);
  assert.deepEqual(geometryErrors({ ...config, doorWall: 'top', door: 'left', windowPos: 'right' }), []);
});

test('У колонны нет дополнительного отступа. Стеллаж не встаёт у бокового окна', () => {
  const request = { ...config, block: { x: 150, y: 150, w: 120, d: 60 }, windowWall: 'right' };
  const item = { kind: 'chair', x: 270, y: 150, w: 50, d: 40, price: 5000 };
  assert.deepEqual(check(request, [item]), []);
  assert.match(check(request, [{ ...item, x: 269 }]).join(), /препятствие/);
  assert.deepEqual(check(request, [{ ...item, x: 360 }]), []);
  assert.match(check(request, [{ ...item, x: 311, kind: 'shelf' }]).join(), /окна/);
  assert.deepEqual(check(request, [{ ...item, x: 310, kind: 'shelf' }]), []);
});

// Independently check the entire area swept by each segment of the square.
function verifyPath(request, items, index, span) {
  const points = route(request, items, index, span);
  assert.ok(points?.length, 'Ожидался доступный маршрут');
  const bodies = items.map(rect);
  if (request.block) bodies.push(request.block);
  const first = points[0], door = zones(request).door;
  assert.ok(first.x >= door.x && first.x <= door.x + door.w && first.y >= door.y && first.y <= door.y + door.d);
  for (const [i, p] of points.entries()) {
    const prev = points[i - 1] ?? p;
    const dx = Math.abs(p.x - prev.x), dy = Math.abs(p.y - prev.y);
    assert.ok(dx * dy === 0 && dx + dy <= 5);
    const swept = { x: Math.min(p.x, prev.x) - span / 2, y: Math.min(p.y, prev.y) - span / 2,
      w: dx + span, d: dy + span };
    assert.ok(swept.x >= 0 && swept.y >= 0 && swept.x + swept.w <= request.width && swept.y + swept.d <= request.depth);
    assert.ok(bodies.every(b => !overlap(swept, b)));
  }
  const last = points.at(-1), target = bodies[index];
  const xGap = Math.max(last.x - target.x - target.w, target.x - last.x);
  const yGap = Math.max(last.y - target.y - target.d, target.y - last.y);
  assert.equal(Math.max(xGap, yGap), span / 2);
}

test('Рассчитанные планы соблюдают зоны и вырез угла, маршрут идёт от двери любой стены', () => {
  const opposite = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };
  for (const doorWall of Object.keys(opposite)) {
    const request = { ...config, width: 421, depth: 357, doorWall, windowWall: opposite[doorWall],
      block: { x: 0, y: 0, w: 45, d: 55 } };
    const choices = generate(request);
    assert.equal(choices.length, 3);
    for (const items of choices) {
      assert.deepEqual(check(request, items), []);
      for (const item of items) {
        assert.ok(!overlap(request.block, rect(item)));
        assert.ok(!overlap(zones(request).door, rect(item)));
        if (item.kind === 'shelf') assert.ok(!overlap(zones(request).window, rect(item)));
      }
    }
    verifyPath(request, [{ x: 150, y: 140, w: 80, d: 115, rotated: true }], 0, 60);
  }
});

test('Проход шириной ровно 60 см вне сетки доступен. 61 см и сплошную стену не пройти', () => {
  const request = { ...config, block: { x: 0, y: 150, w: 113, d: 50 } };
  const items = [
    { kind: 'chair', x: 280, y: 0, w: 100, d: 60 },
    { kind: 'sofa', x: 173, y: 150, w: 50, d: 247, rotated: true }
  ];
  verifyPath(request, items, 0, 60);
  assert.equal(route(request, items, 0, 61), null);
  assert.equal(route(request, items, 0, 91), null);
  assert.equal(route(request, items, 9), null);
  assert.equal(route({ ...config, block: { x: 0, y: 150, w: 420, d: 1 } }, [items[0]], 0), null);
  const [standard] = generate(config);
  standard.forEach((_, i) => verifyPath(config, standard, i, 60));
});

test('Экономия до цели или до минимальной доступной суммы сохраняет состав и исходные данные', () => {
  const plans = generate(config);
  const before = structuredClone(plans);
  assert.deepEqual(plans.map(total), [35250, 49950, 56750]);
  const discounted = plans.map(items => cheaper(config, items));
  assert.deepEqual(discounted.map(total), [32550, 39950, 43250]);
  for (const [n, list] of discounted.entries()) {
    assert.deepEqual(check(config, list), []);
    assert.deepEqual(list.map(i => i.kind), plans[n].map(i => i.kind));
    list.forEach((item, k) => assert.ok(item.price <= plans[n][k].price));
  }
  assert.equal(discounted[1].filter((i, k) => i.id !== plans[1][k].id).length, 1);
  assert.equal(cheaper(config, discounted[0]), discounted[0]);
  assert.equal(cheaper(config, plans[0], 0), plans[0]);
  assert.deepEqual(plans, before);
});

test('Снижение цены учитывает препятствие и оставляет собственную мебель на месте', () => {
  const request = { ...config, keep: [{ id: 'my-desk', kind: 'desk', w: 110, d: 60 }],
    block: { x: 0, y: 0, w: 90, d: 100 } };
  for (const items of generate(request)) {
    const next = cheaper(request, items, 50000);
    assert.ok(total(next) <= total(items));
    const k = items.findIndex(i => i.kept);
    assert.equal(next[k], items[k]);
    assert.deepEqual(check(request, next), []);
  }
});
