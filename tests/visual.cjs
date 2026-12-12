// node tests/visual.cjs tmp/desktop/CosyRoomAI.html chrome
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:process.argv[3]||'chrome',headless:true,args:['--disable-gpu','--disable-webgl']});
  try {
    const page=await browser.newPage({offline:true});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url())});
    const action=name=>page.locator('[data-do="'+name+'"]').click();
    const href=pathToFileURL(path.resolve(process.argv[2]||'index.html')).href;
    async function snap(name) {
      if(process.env.PREVIEW) await page.screenshot({path:'tmp/'+name+'.jpg',quality:92,fullPage:true});
      const width=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
      assert.ok(width<=0,name+' overflow '+width);
    }
    for (const width of [1440,360]) {
      await page.setViewportSize({width,height:860});
      await page.goto(href);
      await page.reload();
      assert.equal(await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl')),false);
      await page.locator('#upload').setInputFiles('assets/rooms/living-0.jpg');
      await action('paint');
      const area=page.locator('.cp-view canvas');
      await area.waitFor();
      const bounds=await area.boundingBox();
      for(const [x,y] of [[.13,.14],[.5,.14],[.48,.5],[.13,.5]]) {
        await area.click({position:{x:x*bounds.width,y:y*bounds.height}});
      }
      await page.locator('.cp-palette button').nth(2).click();
      await snap('paint'+width);
      const [png]=await Promise.all([page.waitForEvent('download'),page.locator('.cp-save').click()]);
      const data=await fs.readFile(await png.path());
      assert.equal(data.readUInt32BE(0),0x89504e47);
      await page.locator('.cp-apply').click();
      await action('generate');
      await page.locator('#model').waitFor();
      assert.equal(await page.evaluate(()=>project.wall),'#c87858');
      await action('walk');
      await snap('walk'+width);
      const where=()=>page.locator('#here').getAttribute('transform');
      const start=await where();
      await page.keyboard.down('w');
      await page.waitForTimeout(500);
      await page.keyboard.up('w');
      assert.notEqual(await where(),start);
      const moved=await where();
      await page.locator('[data-walk=ArrowRight]').click();
      await page.waitForTimeout(100);
      assert.notEqual(await where(),moved);
      await page.locator('#restart-walk').click();
      assert.equal(await where(),start);
      await page.keyboard.press('Escape');
      await page.locator('#eye').waitFor({state:'detached'});
      await action('fullscreen');
      await snap('full'+width);
      await page.keyboard.press('Escape');
      await action('compare');
      await snap('compare'+width);
      await page.keyboard.press('Escape');
      await page.locator('[data-mode=path]').click();
      await snap('route'+width);
      await action('shopping');
      await action('economy');
      await snap('economy'+width);
      await page.keyboard.press('Escape');
      await page.locator('#steps [data-i="0"]').click();
      await action('geometry');
      await page.locator('#hasBlock').check();
      await snap('geometry'+width);
      await page.keyboard.press('Escape');
      console.log(width,'wall preview, PNG, walk, compare, route, geometry OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(err=>{console.error(err); process.exitCode=1});
