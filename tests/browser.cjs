// node tests/browser.cjs [path/to/unpacked/index.html]
// Requires Playwright and Chrome (or pass msedge as the second argument).
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const index = path.resolve(process.argv[2] || path.join(__dirname, '../index.html'));
// Single-file release builds have no assets directory. Use source photos
// as user-selected upload fixtures there, never as application resources.
const base = process.argv[4] ? path.resolve(process.argv[4]) : path.dirname(index);
const digits = s => Number(s.replace(/\D/g, ''));

async function exercise(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
  const web = [], errors = [];
  context.on('request', r => { if (/^https?:/i.test(r.url())) web.push(r.url()); });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const find = selector => page.locator(selector);
  const action = (name, suffix = '') => find('[data-do="' + name + '"]' + suffix);
  const click = (name, suffix) => action(name, suffix).click();
  const sum = async () => digits(await find('.total strong').innerText());
  const expectText = async (selector, regex) => assert.match(await find(selector).innerText(), regex);
  const upload = files => find('#upload').setInputFiles(files);
  const preview = path.join(base, 'assets', 'bedroom.jpg');
  const toast = async text => find('#toast.visible').filter({ hasText: text }).waitFor();
  const savedRecords = () => page.evaluate(() => JSON.parse(localStorage.getItem('cosy-room-1')));

  async function checkWidth(stage) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => img.decode()));
    });
    const sizes = await page.evaluate(() => {
      const el = document.documentElement;
      const dialog = document.querySelector('dialog[open]');
      return { viewport: el.clientWidth, page: el.scrollWidth, dialogOverflow: dialog ? dialog.scrollWidth - dialog.clientWidth : 0 };
    });
    assert.ok(sizes.page <= sizes.viewport && sizes.dialogOverflow <= 0,
      stage + ' — есть горизонтальная прокрутка ' + JSON.stringify(sizes));
  }

  await page.goto(pathToFileURL(index).href);
  const removedLabels = /Москв|Гостиная|Спальня/i;
  assert.equal(await find('[data-do="room"], [data-room], .city, #door, #entryPos').count(), 0);
  assert.doesNotMatch(await find('#workspace').innerText(), removedLabels);
  assert.ok(await action('tour').isVisible());
  await click('rename');
  await find('#rename input').fill('На Соколе');
  await find('#rename button').click();
  await find('#width').fill('381');
  await click('tour');
  await expectText('#tour-slide', /Шаг 1 из 3/);
  await find('#tour-next').click();
  await find('.tour-options button').nth(1).click();
  await find('#tour-next').click();
  await expectText('.tour-total', /49\s*950 ₽ из 65\s*000 ₽/);
  await find('#tour-back').click();
  await expectText('.tour-options [aria-pressed=true]', /Вариант 2/);
  await find('#tour-next').click();
  await find('#tour-next').click();
  assert.equal(await find('#width').inputValue(), '381');
  assert.equal(await find('#project-name').innerText(), 'На Соколе');
  assert.ok(await find('#steps [data-i="1"]').isDisabled());
  await page.reload();
  assert.ok(await action('tour').isHidden());
  await click('help');
  assert.doesNotMatch(await find('dialog').innerText(), /Москв/i);
  await expectText('#tour-slide', /Шаг 1 из 3/);
  await find('#tour-back').click();
  assert.ok(await find('dialog').isHidden());
  await page.evaluate(()=>localStorage.removeItem('cosy-room-tour-seen'));
  await page.reload();
  await click('dismissTour');
  await page.reload();
  assert.ok(await action('tour').isHidden());
  console.log('OK — тур, выбор варианта, независимая смета, повторный запуск и пропуск');
  await click('keep');
  await find('input[value="sofa"]').check();
  await find('#sofaW').fill('199');
  await find('[data-main="bed"]').click();
  await find('input[value="bed"]').check();
  await find('[data-main="sofa"]').click();
  assert.equal(await find('#sofaW').inputValue(),'199');
  await page.keyboard.press('Escape');
  await click('keep');
  assert.equal(await find('[data-main="sofa"]').getAttribute('aria-pressed'),'true');
  assert.ok(!await find('input[value="sofa"]').isChecked());
  await page.keyboard.press('Escape');
  assert.ok(await find('#steps [data-i="1"]').isDisabled());
  for (const [field, value, message] of [
    ['#width', '249', /250/], ['#depth', '801', /800/],
    ['#width', '350.5', /целыми/], ['#budget', '500001', /бюджет/], ['#budget', '1000', /дивана/]
  ]) {
    const input = find(field);
    const before = digits(await input.inputValue());
    await input.fill(value);
    await click('generate');
    await expectText('#errors', message);
    await input.fill(String(before));
  }
  await click('keep');
  await find('input[value="sofa"]').check();
  await find('#sofaW').fill('9');
  await click('applyKeep');
  await expectText('dialog .error', /10.+600/);
  await find('#sofaW').fill('590');
  await click('applyKeep');
  await click('generate');
  await expectText('#errors', /проходами/);
  await click('keep');
  await find('input[value="sofa"]').uncheck();
  await click('applyKeep');
  console.log('OK — замеры, бюджет, размеры своей мебели, невозможная расстановка');

  await upload({ name: 'file.txt', mimeType: 'text/plain', buffer: Buffer.from('text') });
  await toast('только JPG');
  await upload({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') });
  await toast('повреждено');
  await upload({ name: 'large.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(10485761) });
  await toast('больше 10 МБ');
  await upload([preview, preview, preview, preview]);
  await toast('до трёх');
  const palette = () => find('#colors span').evaluateAll(nodes => nodes.map(n => n.title));
  const before = await palette();
  await upload([preview, path.join(base, 'assets', 'rooms', 'bed-1.jpg'), preview]);
  await toast('Палитра обновлена');
  await find('#colors span').first().waitFor({ state: 'attached' });
  assert.equal((await palette()).length, 5);
  assert.notDeepEqual(await palette(), before);
  assert.equal(await action('photo').count(), 3);
  assert.equal(await action('upload').count(), 0);
  await click('photo', '[data-i="1"]');
  await click('zoom');
  assert.match(await find('dialog img').getAttribute('src'), /^blob:/);
  await page.keyboard.press('Escape');
  await click('remove');
  assert.equal(await action('photo').count(), 2);
  console.log('OK — формат, повреждение, размер и количество фото, палитра и удаление');

  const title = 'Проект <b>тест</b> & дом';
  await click('rename');
  await find('#rename input').fill(title);
  await find('#rename button').click();
  assert.equal(await find('#project-name').textContent(), title);
  await page.evaluate(() => {
    document.addEventListener('click', () => {
      const start = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => { window.renderMs = performance.now() - start; }));
    }, { capture: true, once: true });
  });
  await click('generate');
  await find('#model').waitFor();
  await page.waitForFunction(() => window.renderMs > 0);
  const ms = await page.evaluate(() => Math.round(window.renderMs));
  console.log('Стандартный подбор и отрисовка плана, мс', ms);
  assert.ok(ms < 1000);
  assert.equal(await action('variant').count(), 3);
  assert.equal(await sum(), 35250);
  await click('variant', '[data-i="1"]');
  assert.equal(await sum(), 49950);
  await click('variant', '[data-i="0"]');
  await click('mode', '[data-mode="plan"]');
  const sofa = find('.piece[data-i="0"]');
  await sofa.press('ArrowLeft');
  await expectText('#status', /границы/);
  await expectText('#placement', /слева 0 см/);
  await sofa.press('ArrowRight');
  await expectText('#placement', /слева 5 см/);
  await sofa.press('Shift+ArrowLeft');
  await expectText('#placement', /слева 4 см/);
  await click('shopping');
  const cards = find('.products article');
  const old = await cards.allInnerTexts();
  assert.equal(old.length, 5);
  await click('swap', '[data-i="0"]');
  await click('replace', '[data-id="sofa-1"]');
  const current = await cards.allInnerTexts();
  assert.notEqual(current[0], old[0]);
  assert.deepEqual(current.slice(1), old.slice(1));
  assert.equal(await sum(), 45250);
  const links = await find('.products a').evaluateAll(nodes => nodes.map(n => n.href));
  assert.equal(links.length, current.length);
  assert.ok(links.every(url => /^https:\/\//.test(url)));
  console.log('OK — варианты, работа стрелками, откат за границей, замена 35 250 → 45 250 ₽');

  await click('save');
  await toast('Проект сохранён');
  const records = await savedRecords();
  assert.equal(records.length, 1);
  assert.equal(records[0].name, title);
  assert.deepEqual(records[0].photos, []);
  assert.doesNotMatch(JSON.stringify(records), /blob:|data:image/i);
  await page.reload();
  await click('projects');
  assert.equal(await find('.saved img').count(), 1);
  await click('open');
  assert.equal(await sum(), 45250);
  await click('shopping');
  assert.deepEqual(await cards.allInnerTexts(), current);
  const [download] = await Promise.all([page.waitForEvent('download'), click('download')]);
  assert.equal(download.suggestedFilename(), 'CosyRoomAI.txt');
  const contents = await fs.readFile(await download.path(), 'utf8');
  assert.ok(contents.includes(title));
  assert.doesNotMatch(contents, removedLabels);
  assert.match(contents, /45\s*250 ₽ из 65\s*000 ₽/);
  assert.ok(links.every(url => contents.includes(url)));
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({width, height: 900});
    await click('projects');
    await checkWidth('Мои проекты');
    await page.keyboard.press('Escape');
  }
  // Inspect the prepared print view without asking the OS to open a print dialog.
  await page.emulateMedia({ media: 'print' });
  const printView = await page.evaluate(() => {
    let view;
    const print = window.print;
    window.print = () => {
      const paper = document.querySelector('#paper');
      view = { text: paper.innerText, pieces: paper.querySelectorAll('.piece').length,
        visible: paper.getBoundingClientRect().height > 0 };
    };
    document.querySelector('[data-do="print"]').click();
    window.print = print;
    return view;
  });
  await page.emulateMedia({ media: 'screen' });
  assert.ok(printView.visible && printView.text.includes(title));
  assert.doesNotMatch(printView.text, removedLabels);
  assert.equal(printView.pieces, current.length);
  assert.match(printView.text, /45\s*250 ₽ из 65\s*000 ₽/);
  await click('projects');
  await click('delete');
  await click('confirmDelete');
  assert.deepEqual(await savedRecords(), []);
  await page.keyboard.press('Escape');
  console.log('OK — сохранение без фотографий, открытие, экспорт TXT, вид для печати, удаление');

  await page.reload();
  await find('#budget').fill('17000');
  await click('generate');
  await click('shopping');
  assert.equal(await sum(), 16990);
  assert.equal(await cards.count(), 1);
  await click('swap');
  assert.ok(await action('replace', '[data-id="sofa-1"]').isDisabled());
  await expectText('[data-id="sofa-1"]', /Выше бюджета/);
  await page.keyboard.press('Escape');
  await find('#steps [data-i="0"]').click();
  await find('#range').press('Home');
  assert.equal(digits(await find('#budget').inputValue()), 1000);
  await click('keep');
  await find('input[value="sofa"]').check();
  await click('applyKeep');
  await click('generate');
  await click('mode', '[data-mode="plan"]');
  const piece = find('.piece');
  const firstPosition = await piece.getAttribute('style');
  await click('turn');
  assert.notEqual(await piece.getAttribute('style'), firstPosition);
  await piece.scrollIntoViewIfNeeded();
  const rect = await piece.boundingBox();
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 25, y + 20, { steps: 4 });
  await page.mouse.up();
  await expectText('#placement', /слева [1-9]\d* см, сверху [1-9]\d* см/);
  await click('shopping');
  assert.equal(await sum(), 0);
  assert.equal(await find('.products a').count(), 0);
  await expectText('.shopping', /только ваши вещи/);
  console.log('OK — ограничение суммы замены, ползунок, вращение, мышь, проект без покупок');

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await page.reload();
    await click('geometry');
    await find('#entryPos').selectOption('left');
    await find('#apply-geometry').click();
    await click('style', '[data-i="2"]');
    await checkWidth('Комната');
    await click('keep');
    await find('[data-main="bed"]').click();
    await checkWidth('Мебель');
    await find('input[value="desk"]').check();
    await click('applyKeep');
    await click('generate');
    await checkWidth('Расстановка');
    await expectText('.selection h2', /Лофт/);
    assert.doesNotMatch(await find('.selection h2').innerText(), removedLabels);
    assert.ok(await sum() <= 65000);
    await click('shopping');
    await checkWidth('Покупки');
    await expectText('.products', /Стол · свой предмет/);
    await expectText('.products', /Кровать/);
    assert.doesNotMatch(await find('.shopping').innerText(), removedLabels);
    await action('swap').first().click();
    await checkWidth('Замена');
    await page.keyboard.press('Escape');
    console.log('OK — кровать со своим столом, без горизонтальной прокрутки, ширина', width);
  }

  const bedItems = await cards.allInnerTexts();
  const bedTotal = await sum();
  await click('save');
  await toast('Проект сохранён');
  const [persistedBed] = await savedRecords();
  assert.equal(persistedBed.room, 'bed', 'Ожидается совместимость с форматом v2');
  assert.equal(persistedBed.mainKind, undefined);
  await page.reload();
  await click('projects');
  await click('open');
  assert.equal(await sum(), bedTotal);
  await click('shopping');
  assert.deepEqual(await cards.allInnerTexts(), bedItems);
  await find('#steps [data-i="0"]').click();
  await click('geometry');
  assert.equal(await find('#entryPos').inputValue(), 'left');
  await page.keyboard.press('Escape');
  await click('keep');
  assert.ok(await find('input[value="desk"]').isChecked());
  await click('applyKeep');
  await click('generate');
  await click('shopping');
  assert.deepEqual(await cards.allInnerTexts(), bedItems);
  console.log('OK — кровать, свой стол и дверь слева после повторного открытия проекта');

  await page.reload();
  await find('#budget').fill('250000');
  await click('generate');
  await expectText('.total', /250\s*000/);
  await click('shopping');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Denied', 'SecurityError'); }; });
  await click('save');
  await toast('Сохранение недоступно');
  const [fallback] = await Promise.all([page.waitForEvent('download'), click('download')]);
  const fallbackText = await fs.readFile(await fallback.path(), 'utf8');
  assert.match(fallbackText, /35\s*250 ₽ из 250\s*000 ₽/);
  assert.ok(links.slice(1).every(url => fallbackText.includes(url)));
  console.log('OK — ручной бюджет, запрет записи, сохранение списка TXT');
  await page.reload();
  await page.evaluate(() => localStorage.setItem('cosy-room-1', 'invalid'));
  await page.reload();
  await click('generate');
  await click('shopping');
  await click('save');
  await toast('Сохранение недоступно');
  assert.ok(await action('download').isEnabled());
  console.log('OK — повреждённое хранилище, доступен экспорт');
  assert.deepEqual(web, [], 'Обнаружены запросы к внешним ресурсам');
  assert.deepEqual(errors, [], 'Ошибки JavaScript или загрузки ресурсов');
  console.log('OK — нет внешних запросов и ошибок браузера');
}

(async () => {
  const channel = process.argv[3] || 'chrome';
  const browser = await chromium.launch({ channel, headless: true, timeout: 15000, args:['--disable-gpu','--disable-webgl'] });
  console.log(channel, browser.version());
  try { await exercise(browser); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
