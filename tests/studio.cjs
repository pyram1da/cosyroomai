// node tests/studio.cjs [index.html | CosyRoomAI.html] [chrome | msedge]
// Run offline with no GPU, against both the source and the single-file build.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const entry = path.resolve(process.argv[2] || path.join(__dirname, '../index.html'));
const channel = process.argv[3] || 'chrome';
const fixture = path.join(__dirname, '../assets/bedroom.jpg');
const digits = s => Number(s.replace(/\D/g,''));

async function exercise(browser) {
  const context = await browser.newContext({ viewport:{width:1440,height:1000}, offline:true });
  const errors = [];
  context.on('request', r => {
    if (/^https?:/i.test(r.url())) errors.push('External request ' + r.url());
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  const find = s => page.locator(s);
  const control = (key, suffix='') => find('[data-do="'+key+'"]'+suffix);
  const click = (key, suffix) => control(key,suffix).click();
  const sum = async () => digits(await find('.total strong').innerText());
  const model = find('#model');
  async function checkWidth(label) {
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i=>i.decode()));
      const elements = [document.documentElement, document.querySelector('dialog[open]')].filter(Boolean);
      return Math.max(...elements.map(e=>e.scrollWidth-e.clientWidth));
    });
    assert.ok(overflow<=0, label+' — horizontal overflow '+overflow+'px');
  }
  async function checkImage(canvas=model) {
    return canvas.evaluate(async el => {
      // Let the resize observer and any queued frame finish drawing.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const thumb = document.createElement('canvas');
      thumb.width=80; thumb.height=64;
      const ctx = thumb.getContext('2d');
      ctx.drawImage(el,0,0,80,64);
      const data = ctx.getImageData(0,0,80,64).data;
      const colors = new Set(new Uint32Array(data.buffer));
      if (colors.size<80) throw Error('Empty 3D view');
      return thumb.toDataURL();
    });
  }
  async function drag(x,y,dx,dy) {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:4});
    await page.mouse.up();
  }
  async function download(key) {
    const [file] = await Promise.all([page.waitForEvent('download'),click(key)]);
    return { name:file.suggestedFilename(), buffer:await fs.readFile(await file.path()) };
  }
  await page.goto(pathToFileURL(entry).href);
  await click('generate');
  await model.scrollIntoViewIfNeeded();
  const home = await checkImage();
  const box = await model.boundingBox();
  const x = box.x+box.width/2, y = box.y+box.height/2;
  await drag(x,y,54,24);
  assert.notEqual(home,await checkImage(),'Orbit did not change image');
  await click('homeCamera');
  assert.equal(home,await checkImage());
  await click('zoomIn');
  assert.notEqual(home,await checkImage());
  await click('homeCamera');
  await click('fullscreen');
  assert.ok(await find('.viewport.maximized').isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await find('.viewport.maximized').count(),0);
  await model.scrollIntoViewIfNeeded();
  await checkImage();
  // Default living-room view. Drag near the centre of the first sofa cushion.
  const rect = await model.boundingBox();
  const origin = await find('#placement').innerText();
  assert.match(origin,/Диван.+Лён/);
  assert.ok(await control('undo').isDisabled());
  await drag(rect.x+rect.width/2-rect.height*.18,rect.y+rect.height*.41,7,3);
  const moved = await find('#placement').innerText();
  assert.match(moved,/слева [1-9]\d* см/);
  await click('undo');
  assert.equal(await find('#placement').innerText(),origin);
  await click('redo');
  assert.equal(await find('#placement').innerText(),moved);
  await page.keyboard.press('Control+z');
  assert.equal(await find('#placement').innerText(),origin);
  await click('mode','[data-mode=path]');
  await find('.trail polyline').first().waitFor();
  assert.match(await find('#route-result').innerText(),/найден/);
  await find('#reach').selectOption('70');
  assert.equal(await find('.trail polyline').first().getAttribute('stroke-width'),'70');
  await click('mode','[data-mode="3d"]');
  const png = await download('saveScene');
  assert.match(png.name,/\.png$/i);
  assert.ok(png.buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
  assert.ok(png.buffer.readUInt32BE(16)>=1000);
  console.log('OK — 3D, поворот, масштаб, полный экран, drag, отмена и повтор, проход, PNG');

  await page.reload();
  await find('#upload').setInputFiles(fixture);
  await find('#toast.visible').filter({hasText:'Палитра обновлена'}).waitFor();
  await click('geometry');
  const field = (id,val)=>find('#'+id).selectOption(val);
  async function invalid(message) {
    assert.ok(await find('#apply-geometry').isDisabled());
    assert.match(await find('#geo-error').innerText(),message);
  }
  await field('doorWall','top');
  await invalid(/пересекаются/);
  await field('doorWall','right');
  await field('entryPos','left');
  await field('windowWall','left');
  await field('windowPos','right');
  await find('#hasBlock').check();
  await find('#block-w').fill('9');
  await invalid(/10/);
  await find('#block-w').fill('36');
  await find('#block-d').fill('52');
  await find('#block-x').fill('419');
  await invalid(/границы/);
  await find('#block-x').fill('370');
  await invalid(/двери/);
  await find('#block-x').fill('240');
  await find('#block-y').fill('160');
  await find('#apply-geometry').click();
  await click('generate');
  const day = await checkImage();
  await click('light','[data-light=evening]');
  const evening = await checkImage();
  assert.notEqual(day,evening);
  await click('finish');
  await find('[data-wall="#b2c5ce"]').first().click();
  await find('#commit-wall').click();
  assert.notEqual(evening,await checkImage());
  await click('compare');
  assert.equal(await find('.comparison').count(),3);
  for(const image of await find('.comparison canvas').all()) await checkImage(image);
  assert.match(await find('.comparison').nth(1).innerText(),/Путь 60 см/);
  await click('chooseVariant','[data-i="1"]');
  assert.equal(await sum(),49950);
  await click('shopping');
  await click('economy');
  await find('[data-target="10000"]').click();
  assert.equal(digits(await find('.gain strong').innerText()),10000);
  await find('#accept-offer').click();
  assert.equal(await sum(),39950);
  await click('undo');
  assert.equal(await sum(),49950);
  await click('redo');
  assert.equal(await sum(),39950);
  console.log('OK — выступ и проёмы, ошибки геометрии, свет, стены, сравнение, экономия 10 000 ₽');

  const file = await download('fileshare');
  assert.match(file.name,/\.json$/i);
  const raw = file.buffer.toString('utf8');
  assert.doesNotMatch(raw,/blob:|data:image|https?:|bedroom\.jpg/);
  const saved = JSON.parse(raw);
  assert.equal(saved.format,'CosyRoomAI/2');
  assert.equal(saved.variant,1);
  assert.deepEqual(saved.block,{x:240,y:160,w:36,d:52});
  assert.deepEqual([saved.doorWall,saved.door,saved.windowWall,saved.windowPos],
    ['right','left','left','right']);
  assert.deepEqual([saved.wall,saved.light],['#b2c5ce','evening']);
  await page.reload();
  await click('projects');
  const upload = buffer=>find('#import-file').setInputFiles({name:file.name,mimeType:'application/json',buffer});
  await upload(Buffer.from('{bad JSON'));
  await find('#import-error').filter({hasText:'Не удалось'}).waitFor();
  await page.keyboard.press('Escape');
  await click('projects');
  await upload(Buffer.from(JSON.stringify({...saved,block:{...saved.block,x:420}})));
  await find('#import-error').filter({hasText:'Не удалось'}).waitFor();
  await upload(file.buffer);
  await click('confirmShared');
  assert.equal(await sum(),39950);
  assert.ok(await find('[data-light="evening"][aria-pressed=true]').isVisible());
  await click('mode','[data-mode=plan]');
  for(const s of ['.entry.right','.glazing.left','.column'])assert.ok(await find(s).isVisible());
  await click('shopping');
  const roundTrip = await download('fileshare');
  assert.deepEqual(JSON.parse(roundTrip.buffer.toString('utf8')),saved);
  console.log('OK — проект JSON без фотографий, отклонение ошибок, перенос расстановки, цвета и суммы');

  await page.reload();
  await page.setViewportSize({width:360,height:800});
  await click('generate');
  await click('advice');
  await checkWidth('Проверка проекта');
  assert.match(await find('.review-room').innerText(),/12,3 из 15,12 м²/);
  await page.keyboard.press('Escape');
  await click('shopping');
  await click('swap','[data-i="0"]');
  await click('newProduct');
  await checkWidth('Свой товар');
  const myName='Диван <b>Тест</b> 180';
  await find('#own-name').fill(myName);
  await find('#own-w').fill('180');
  await find('#own-url').fill('http://example.org/');
  await find('.own-product button').click();
  await find('#own-error').filter({hasText:'https'}).waitFor();
  await find('#own-url').fill('https://example.org/sofa');
  await find('#own-price').fill('65000');
  await find('.own-product button').click();
  await find('#own-error').filter({hasText:'бюджет'}).waitFor();
  await find('#own-price').fill('15990');
  await find('#own-pic').setInputFiles(fixture);
  await find('.own-product button').click();
  await find('.products img.product-img').waitFor();
  assert.equal(await sum(),34250);
  assert.ok((await find('.products').innerText()).includes(myName));
  await checkWidth('Моя позиция');
  const own=await download('fileshare');
  assert.doesNotMatch(own.buffer.toString(),/data:image|blob:/);
  const wrong=JSON.parse(own.buffer.toString());
  wrong.custom[0].url='file:///bad';
  await page.reload();
  await click('projects');
  await upload(Buffer.from(JSON.stringify(wrong)));
  await find('#import-error').filter({hasText:'Не удалось'}).waitFor();
  await upload(own.buffer);
  await click('confirmShared');
  assert.equal(await sum(),34250);
  assert.ok((await find('.list').innerText()).includes(myName));
  await click('shopping');
  assert.equal(await find('.products a').first().getAttribute('href'),'https://example.org/sofa');
  await click('save');
  await page.reload();
  await click('projects');
  await click('open');
  assert.equal(await sum(),34250);
  console.log('OK — рекомендация, собственный товар с фото, цена, ссылка, импорт и восстановление');

  for(const width of [360,768,1440]) {
    await page.setViewportSize({width,height:820});
    await page.reload();
    await checkWidth('Параметры');
    await click('geometry');
    await find('#hasBlock').check();
    await checkWidth('Геометрия');
    await page.keyboard.press('Escape');
    await click('generate');
    await checkImage();
    await checkWidth('3D');
    await click('finish');
    await checkWidth('Стены');
    await page.keyboard.press('Escape');
    await click('compare');
    await checkWidth('Сравнение');
    await click('chooseVariant','[data-i="1"]');
    await click('mode','[data-mode=path]');
    await checkWidth('Проход');
    await click('shopping');
    await checkWidth('Покупки');
    await click('economy');
    await checkWidth('Экономия');
    await page.keyboard.press('Escape');
    console.log('OK — без горизонтальной прокрутки, ширина',width);
  }
  assert.deepEqual(errors,[]);
  console.log('OK — ошибок браузера и внешних запросов нет');
}

(async()=>{
  const browser = await chromium.launch({channel,headless:true,args:['--disable-gpu','--disable-webgl']});
  console.log(channel,browser.version(),path.basename(entry));
  try { await exercise(browser); }
  finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
