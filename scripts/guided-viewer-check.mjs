import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=process.env.VIEWER_BASE_URL||'http://127.0.0.1:3002';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[];
page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
const settled=async p=>{await p.waitForFunction(()=>document.querySelector('.viewer-stage')?.getAttribute('aria-busy')==='false');await p.waitForFunction(()=>getComputedStyle(document.querySelector('.view-curtain')).opacity==='0');};
const pose=p=>p.locator('canvas').evaluate(c=>JSON.parse(c.dataset.camera));
try{
  await page.goto(`${base}/property/tiny-house/?debug3d`,{waitUntil:'networkidle'});
  await page.locator('canvas[data-camera]').waitFor();await page.locator('.viewer-shell').scrollIntoViewIfNeeded();
  await expect(page.getByRole('button',{name:'Walkthrough',exact:true})).toHaveAttribute('aria-pressed','true');
  assert.equal(await page.locator('.crosshair,.rotate-overlay,.movement-pad').count(),0);
  assert.equal(await page.getByText('WASD',{exact:false}).count(),0);
  const start=await pose(page);assert.equal(start[1],1.65);
  await page.locator('canvas').focus();await page.keyboard.down('w');await page.waitForTimeout(1200);await page.keyboard.up('w');assert.deepEqual(await pose(page),start,'guided view must not move with WASD');
  const room=page.getByRole('combobox',{name:'Navigate to room'}),initial=await room.inputValue();
  await page.getByRole('button',{name:'Next room',exact:true}).click();await settled(page);assert.notEqual(await room.inputValue(),initial);
  await page.getByRole('button',{name:'Previous room',exact:true}).click();await settled(page);assert.equal(await room.inputValue(),initial);
  await room.selectOption({label:'Main bedroom'});await settled(page);
  await page.getByRole('button',{name:'Explore freely',exact:true}).click();await page.locator('canvas').focus();
  const before=await pose(page);await page.keyboard.down('s');try{await page.waitForFunction(before=>document.querySelector('canvas').dataset.camera!==JSON.stringify(before),before,{timeout:20000});}finally{await page.keyboard.up('s');}
  await page.getByRole('button',{name:'Return to guided view',exact:true}).click();
  await page.getByRole('button',{name:'Floor plan',exact:true}).click();await settled(page);
  assert.equal(await page.locator('canvas').getAttribute('data-wall-height'),'0.22');
  await page.locator('.viewer-shell').screenshot({path:'test-results/premium-floor-plan.png'});
  await page.getByRole('button',{name:'Viewing help',exact:true}).click();await expect(page.locator('.viewer-help')).toBeVisible();
  await page.getByRole('button',{name:'Viewing help',exact:true}).click();
  await page.getByRole('button',{name:'Enter fullscreen',exact:true}).click();await expect(page.locator('.viewer-shell')).toHaveClass(/expanded/);
  await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();await expect(page.locator('.viewer-shell')).not.toHaveClass(/expanded/);
  await page.goto(`${base}/property/two-bedroom-duplex/?debug3d`,{waitUntil:'networkidle'});await page.locator('canvas[data-camera]').waitFor();
  await page.getByRole('combobox',{name:'Select floor',exact:true}).selectOption('1');await settled(page);
  await page.getByRole('button',{name:'Dollhouse',exact:true}).click();await settled(page);
  await page.getByRole('button',{name:'Show all floors',exact:true}).click();await settled(page);
  await expect(page.getByRole('button',{name:'Show selected floor',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Show selected floor',exact:true}).click();await settled(page);
  // All routes and original data must remain deployable, including larger plans.
  for(const property of JSON.parse(fs.readFileSync('data/catalogue.json'))){const response=await page.request.get(`${base}/property/${property.slug}/`);assert.equal(response.status(),200,property.slug);}
  const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const mobile=await touch.newPage();mobile.setDefaultTimeout(90000);mobile.on('pageerror',e=>errors.push(e.message));
  await mobile.goto(`${base}/property/tiny-house/?debug3d`,{waitUntil:'networkidle'});await mobile.locator('canvas[data-camera]').waitFor();
  await mobile.locator('.viewer-shell').scrollIntoViewIfNeeded();assert.equal(await mobile.locator('.movement-pad').count(),0);
  await mobile.getByRole('button',{name:'Explore freely',exact:true}).tap();await expect(mobile.locator('.movement-pad')).toBeVisible();
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await mobile.locator('.viewer-shell').screenshot({path:'test-results/premium-portrait.png'});await touch.close();
  const fallback=await browser.newPage();
  await fallback.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:get.call(this,type,...args);};});
  await fallback.goto(`${base}/property/tiny-house/`,{waitUntil:'networkidle'});await expect(fallback.getByRole('link',{name:'Open floor plan',exact:true})).toBeVisible({timeout:30000});await fallback.close();
  assert.deepEqual(errors,[]);console.log('PASS: guided default, safe eye level, room stepping, optional free movement, plan, help, fullscreen, 18 routes, portrait touch controls, WebGL fallback.');
}finally{await browser.close();}
