import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const url=new URL('/property/three-storey-house/?debug3d',process.env.VIEWER_ORIGIN||'http://127.0.0.1:3002');
try {
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:430,height:870}:{width:1200,height:800},hasTouch:touch,isMobile:touch});
    // Exercise the CSS fallback used on phones without element fullscreen.
    if(touch)await page.addInitScript(()=>{Element.prototype.requestFullscreen=undefined;});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    const viewer=page.locator('#tour'),canvas=viewer.locator('canvas');
    await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.unifiedModel==='true',null,{timeout:120000});
    assert.equal(await viewer.locator('select').count(),0);
    assert.equal(await viewer.getByText(/3D asset credits|Property overview/i).count(),0);
    for(const mode of touch?['Walkthrough']:['Walkthrough','Dollhouse','Floor plan']){
      const modeButton=viewer.getByRole('button',{name:mode,exact:true});
      if(await modeButton.getAttribute('aria-pressed')!=='true'){
        await modeButton.click();
        await page.waitForFunction(()=>document.querySelector('.viewer-stage')?.getAttribute('aria-busy')==='false');
      }
      await viewer.getByRole('button',{name:'Enter fullscreen'}).click();
      const exit=viewer.getByRole('button',{name:'Exit fullscreen'});
      await exit.waitFor();
      assert.equal(await viewer.getByRole('button').count(),1);
      await page.waitForFunction(()=>{
        const r=document.querySelector('#tour canvas').getBoundingClientRect();
        return Math.abs(r.left)+Math.abs(r.top)<2&&Math.abs(r.width-innerWidth)<2&&Math.abs(r.height-innerHeight)<2;
      }).catch(async error=>{
        console.error(await canvas.evaluate(c=>({
          viewport:[innerWidth,innerHeight],visual:[visualViewport.width,visualViewport.height],
          elements:[c,c.closest('.viewer-stage'),c.closest('#tour')].map(e=>[e.className,e.getBoundingClientRect().toJSON()])
        })));
        throw error;
      });
      assert.equal(await page.evaluate(()=>!!document.fullscreenElement),!touch);
      if(mode==='Walkthrough'){
        await canvas.focus();
        const initial=await canvas.evaluate(c=>JSON.parse(c.dataset.camera));
        if(touch){
          const cdp=await page.context().newCDPSession(page);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:110,y:400}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:110,y:325}]});
          await page.waitForTimeout(750);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }else{
          await page.keyboard.down('w');await page.waitForTimeout(750);await page.keyboard.up('w');
        }
        await page.waitForFunction(p=>{
          const next=JSON.parse(document.querySelector('canvas').dataset.camera);
          return Math.hypot(next[0]-p[0],next[2]-p[2])>.1;
        },initial);
      }
      if(mode==='Floor plan'||touch)await page.keyboard.press('Escape');else await exit.click();
      await viewer.getByRole('button',{name:'Enter fullscreen'}).waitFor();
      assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(touch?'Touch fullscreen fallback and gesture movement passed.':'All three native fullscreen modes and keyboard movement passed.');
  }
} finally {await browser.close();}
