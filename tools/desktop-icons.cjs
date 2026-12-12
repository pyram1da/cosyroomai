// Run from the project root with Node.js, Playwright and Google Chrome.
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const windows = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const macOS = {
  icp4: 16, icp5: 32, icp6: 64, ic07: 128, ic08: 256, ic09: 512,
  ic11: 32, ic12: 64, ic13: 256, ic14: 512, ic10: 1024
};

async function render(page, svg, sizes, inset) {
  const pngs = await page.evaluate(async ({ svg, sizes, inset }) => {
    const mark = new Image();
    mark.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await mark.decode();
    const pngs = {};
    for (const size of sizes) {
      // Supersample the vector art before resizing, especially for the taskbar.
      const source = document.createElement('canvas');
      source.width = source.height = Math.min(2048, Math.max(256, size * 4));
      const ctx = source.getContext('2d');
      const edge = source.width * (1 - 2 * inset);
      ctx.translate(source.width * inset, source.height * inset);
      ctx.scale(edge, edge);
      ctx.beginPath();
      ctx.roundRect(0, 0, 1, 1, 0.22);
      ctx.fillStyle = '#faf9f5';
      ctx.shadowColor = 'rgba(27, 47, 36, 0.19)';
      ctx.shadowOffsetY = edge * 0.014;
      ctx.shadowBlur = edge * 0.024;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 0.006;
      ctx.strokeStyle = '#e9e5d9';
      ctx.stroke();
      const span = size <= 32 ? 0.93 : 0.84;
      ctx.drawImage(mark, 0.51 - span / 2, 0.54 - span / 2, span, span);

      const target = document.createElement('canvas');
      target.width = target.height = size;
      const output = target.getContext('2d');
      output.imageSmoothingQuality = 'high';
      output.drawImage(source, 0, 0, size, size);
      pngs[size] = target.toDataURL('image/png').split(',')[1];
    }
    return pngs;
  }, { svg, sizes, inset });
  return Object.fromEntries(sizes.map(size => [size, Buffer.from(pngs[size], 'base64')]));
}

function ico(images) {
  const directory = Buffer.alloc(6 + 16 * windows.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(windows.length, 4);
  let offset = directory.length;
  windows.forEach((size, index) => {
    const entry = 6 + 16 * index;
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(images[size].length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += images[size].length;
  });
  return Buffer.concat([directory, ...windows.map(size => images[size])]);
}

function icns(images) {
  function chunk(type, data) {
    const header = Buffer.alloc(8);
    header.write(type, 0, 'ascii');
    header.writeUInt32BE(8 + data.length, 4);
    return Buffer.concat([header, data]);
  }
  const entries = Object.entries(macOS).map(([type, size]) => chunk(type, images[size]));
  return chunk('icns', Buffer.concat(entries));
}

(async () => {
  const svg = await fs.readFile('assets/mark.svg', 'utf8');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 15000 });
  try {
    const page = await browser.newPage({ offline: true });
    const win = ico(await render(page, svg, windows, 0.035));
    const mac = icns(await render(page, svg, [...new Set(Object.values(macOS))], 0.10));
    await fs.mkdir('tmp/desktop', { recursive: true });
    await fs.writeFile('tmp/desktop/CosyRoomAI.ico', win);
    await fs.writeFile('tmp/desktop/CosyRoomAI.icns', mac);
    console.log('CosyRoomAI.ico', win.length, 'bytes / CosyRoomAI.icns', mac.length, 'bytes');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
