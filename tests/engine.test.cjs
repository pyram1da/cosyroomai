// Run with Node.js 20+ from the project directory: node --test tests/engine.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
require('../catalog.js');
require('../engine.js');
const { generate, check, total, swap } = globalThis.Engine;

const config = {
  room: 'living', width: 420, depth: 360, door: 'center',
  style: 0, budget: 65000, keep: []
};
const chair = { id: 'a', kind: 'chair', w: 70, d: 90, x: 0, y: 0, price: 7000 };
const signature = items => JSON.stringify(items.map(i => [i.id, i.x, i.y, i.rotated]).sort());

test('Для каждого типа комнаты и стиля есть три разных варианта без изменения входных данных', () => {
  const original = structuredClone(CATALOG);
  for (const room of ['living', 'bed']) {
    for (const style of [0, 1, 2]) {
      const request = { ...config, room, style };
      const options = generate(request);
      assert.equal(options.length, 3);
      assert.equal(new Set(options.map(signature)).size, 3);
      assert.deepEqual(options, generate(request));
      assert.ok(options[0].length >= 4);
      for (const items of options) {
        assert.deepEqual(check(request, items), []);
        assert.ok(items.some(i => i.kind === (room === 'living' ? 'sofa' : 'bed') && i.style === style));
        assert.equal(new Set(items.map(i => i.kind)).size, items.length);
        assert.equal(items.reduce((sum, i) => sum + i.price, 0), total(items));
        assert.ok(total(items) <= request.budget);
      }
    }
  }
  assert.deepEqual(CATALOG, original);
});

test('Нельзя выйти за бюджет или потерять обязательный предмет', () => {
  const min = Math.min(...CATALOG.filter(i => i.kind === 'sofa').map(i => i.price));
  assert.deepEqual(generate({ ...config, budget: min - 1 }), []);
  const [compact] = generate({ ...config, budget: min });
  assert.equal(compact.length, 1);
  assert.equal(compact[0].kind, 'sofa');
  assert.equal(total(compact), min);
  assert.match(check({ ...config, budget: min - 1 }, compact).join(), /бюджет/);
});

test('Своя мебель остаётся в плане без дублирования категорий и без расходов', () => {
  const keep = [
    { id: 'my-sofa', kind: 'sofa', w: 200, d: 90, price: 0, kept: true },
    { id: 'my-desk', kind: 'desk', w: 110, d: 60, price: 0, kept: true }
  ];
  const request = { ...config, keep };
  const options = generate(request);
  assert.equal(options.length, 3);
  for (const items of options) {
    assert.deepEqual(check(request, items), []);
    for (const item of keep) {
      const owned = items.filter(i => i.kind === item.kind);
      assert.equal(owned.length, 1);
      assert.equal(owned[0].id, item.id);
      assert.equal(owned[0].price, 0);
      assert.equal(owned[0].kept, true);
      assert.equal(swap(request, items, items.indexOf(owned[0]), CATALOG.find(i => i.kind === item.kind)), null);
    }
  }
  assert.equal(total(generate({ ...request, budget: 1000 })[0]), 0);
  assert.deepEqual(generate({ ...request, keep: [{ ...keep[0], w: 600, d: 500 }] }), []);
});

test('Проход ровно 60 см по любой оси подходит. Поворот меняет ширину и глубину', () => {
  const beside = { ...chair, x: 130 };
  assert.deepEqual(check(config, [chair, beside]), []);
  assert.match(check(config, [chair, { ...beside, x: 129 }]).join(), /60/);
  assert.match(check(config, [beside, { ...chair, rotated: true }]).join(), /60/);
  assert.deepEqual(check(config, [chair, { ...chair, y: 150 }]), []);
  assert.ok(check(config, [chair, { ...chair, y: 149 }]).length);
  assert.deepEqual(check(config, [{ ...chair, x: 350 }]), []);
  assert.match(check(config, [{ ...chair, x: 350, rotated: true }]).join(), /границы/);
  assert.ok(check(config, [{ ...chair, x: -1 }]).length);
  assert.ok(check(config, [{ ...chair, d: 0 }]).length);
});

test('Свободное открывание двери с трёх сторон. Высокая мебель не загораживает окно', () => {
  for (const [door, x] of [['left', 15], ['center', 165], ['right', 315]]) {
    const request = { ...config, door };
    assert.deepEqual(check(request, [{ ...chair, x, y: 180 }]), []);
    assert.match(check(request, [{ ...chair, x, y: 181 }]).join(), /двери/);
    assert.match(check(request, [{ ...chair, x: x + 89, y: 240, w: 10 }]).join(), /двери/);
    assert.deepEqual(check(request, [{ ...chair, x: x + 90, y: 240, w: 10 }]), []);
  }
  const shelf = { ...chair, x: 200, kind: 'shelf' };
  assert.match(check(config, [shelf]).join(), /окна/);
  assert.deepEqual(check(config, [{ ...shelf, y: 60 }]), []);
  assert.deepEqual(check(config, [{ ...shelf, kind: 'desk' }]), []);
});

test('Замена перемещает только выбранный предмет и сразу меняет сумму', () => {
  const items = [chair, { ...chair, x: 350, id: 'b' }];
  const before = structuredClone(items);
  const larger = { id: 'c', kind: 'chair', w: 120, d: 95, price: 11000 };
  const result = swap(config, items, 1, larger);
  assert.deepEqual(result[0], items[0]);
  assert.equal(result[1].id, larger.id);
  assert.equal(result[1].x, 325);
  assert.equal(result[1].rotated, true);
  assert.deepEqual(check(config, result), []);
  assert.equal(total(result), 18000);
  assert.equal(swap(config, items, 1, { ...larger, price: 60000 }), null);
  assert.equal(swap(config, items, 1, { ...larger, w: 520 }), null);
  assert.equal(swap(config, items, 1, { ...larger, kind: 'lamp' }), null);
  assert.deepEqual(items, before);
});

test('Граничные размеры, нечётные числа и разные двери', () => {
  for (const width of [250, 355, 800]) {
    for (const depth of [250, 469, 800]) {
      for (const door of ['left', 'center', 'right']) {
        const request = { ...config, width, depth, door };
        const options = generate(request);
        assert.ok(options.length > 0 && options.length <= 3);
        for (const items of options) assert.deepEqual(check(request, items), []);
      }
    }
  }
});
