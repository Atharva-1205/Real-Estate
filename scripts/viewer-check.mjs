import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {safeRoomPosition,furnitureColliders} from '../lib/collision.mjs';
import {doorColliders} from '../lib/doors.mjs';
const base=process.env.VIEWER_BASE_URL||'http://127.0.0.1:3000';
const touchOnly=process.argv.includes('--touch-only');
const interactionsOnly=touchOnly||process.argv.includes('--interactions-only');
const catalogue=JSON.parse(fs.readFileSync('data/catalogue.json'));
const selected=interactionsOnly?[]:catalogue.filter(p=>!process.env.VIEWER_PROPERTY||p.slug===process.env.VIEWER_PROPERTY);
fs.mkdirSync('test-results',{recursive:true});
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],report=[];let rooms=0,doors=0;
const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
const waitData=async page=>{await page.locator('canvas[data-camera]').waitFor();await page.locator('.viewer-shell').scrollIntoViewIfNeeded();};
const data=page=>page.locator('canvas').evaluate(c=>({camera:JSON.parse(c.dataset.camera),progress:JSON.parse(c.dataset.doorProgress),targets:JSON.parse(c.dataset.doorTargets),quaternion:c.dataset.quaternion,calls:+c.dataset.drawCalls,triangles:+c.dataset.triangles,clickable:JSON.parse(c.dataset.clickableDoors)}));
const settle=async(page,keys,value)=>page.waitForFunction(({keys,value})=>{const c=document.querySelector('canvas');if(!c?.dataset.doorProgress)return false;const p=JSON.parse(c.dataset.doorProgress);return keys.every(k=>Math.abs((p[k]||0)-value)<.001);},{keys,value},{timeout:60000});
try{
  for(const property of selected){
    await page.goto(`${base}/property/${property.slug}/?debug3d`,{waitUntil:'networkidle'});await waitData(page);
    const plan=JSON.parse(fs.readFileSync(`public/plans/${property.slug}.json`));
    assert.deepEqual((await data(page)).targets,{});
    for(let index=0;index<plan.floors.length;index++){
      const floor=plan.floors[index];await page.getByRole('combobox',{name:'Select floor',exact:true}).selectOption(String(index));await page.waitForFunction(()=>document.querySelector('.viewer-stage').getAttribute('aria-busy')==='false');
      await page.getByRole('button',{name:'Dollhouse',exact:true}).click();
      const keys=(floor.doors||[]).filter(d=>d.kind!=='open').map(d=>`${index}:${d.id}`);doors+=keys.length;
      if(keys.length){
        await page.getByRole('button',{name:'Doors',exact:true}).click();
        const first=page.locator(`[data-door-key="${keys[0]}"]`);await first.click();await settle(page,[keys[0]],1);
        const state=await data(page);for(const key of keys.slice(1))assert.ok(!state.targets[key]);
        for(const key of keys.slice(1))await page.locator(`[data-door-key="${key}"]`).click();await settle(page,keys,1);
        for(const key of keys)await page.locator(`[data-door-key="${key}"]`).click();await settle(page,keys,0);
        await page.getByRole('button',{name:'Doors',exact:true}).click();
      }
      if(property.slug==='tiny-house')await page.locator('.viewer-shell').screenshot({path:'test-results/furnished-dollhouse.png'});
      const obstacles=[...floor.walls,...furnitureColliders(floor.furniture),...doorColliders(floor.doors||[],{},index),...(floor.stairs||[]).map(s=>({x:s.x,z:s.z,length:s.width,thickness:s.length,height:s.height,y:s.height/2,angle:s.rotation}))];
      for(const room of floor.rooms){
        await page.getByRole('combobox',{name:'Navigate to room'}).selectOption(room.id);const expected=safeRoomPosition(room,floor,obstacles);assert.ok(expected);
        await page.waitForFunction(({x,z})=>{const c=document.querySelector('canvas');const p=JSON.parse(c.dataset.camera||'[]');return Math.abs(p[0]-x)<.01&&Math.abs(p[1]-1.65)<.01&&Math.abs(p[2]-z)<.01;},expected);rooms++;
        if(property.slug==='tiny-house')await page.locator('.viewer-shell').screenshot({path:`test-results/interior-${room.id}.png`});
      }
      report.push({property:property.slug,floor:floor.name,...await data(page)});
    }
    if(plan.floors.length>1){await page.getByRole('button',{name:'Dollhouse',exact:true}).click();await page.getByRole('button',{name:'Show all floors',exact:true}).click();await page.getByRole('button',{name:'Show selected floor',exact:true}).waitFor();}
    console.log(`PASS ${property.slug}: ${plan.floors.length} floors`);
  }
  if(!touchOnly){
  // Real canvas pointer events: hit the rendered door, then verify a drag cannot toggle it.
  await page.goto(`${base}/property/tiny-house/?debug3d`,{waitUntil:'networkidle'});await waitData(page);
  await page.getByRole('button',{name:'Dollhouse',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.viewer-stage').getAttribute('aria-busy')==='false');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.clickableDoors||'[]').length>0);
  let hit=(await data(page)).clickable[0],bounds=await page.locator('canvas').boundingBox();
  const px=bounds.x+hit.x*bounds.width,py=bounds.y+hit.y*bounds.height;
  await page.mouse.click(px,py);await settle(page,[hit.key],1);
  const beforeDrag=(await data(page)).targets;await page.mouse.move(px,py);await page.mouse.down();await page.mouse.move(px+70,py+30,{steps:12});await page.mouse.up();await page.waitForTimeout(300);assert.deepEqual((await data(page)).targets,beforeDrag);
  await page.getByRole('combobox',{name:'Navigate to room'}).selectOption({label:'Main bedroom'});await page.locator('.door-interact').waitFor();
  await page.waitForFunction(()=>document.querySelector('.viewer-stage').getAttribute('aria-busy')==='false');await page.getByRole('button',{name:'Explore freely',exact:true}).click();await page.locator('canvas').focus();
  const beforeE=(await data(page)).targets;await page.keyboard.press('e');await page.waitForFunction(before=>document.querySelector('canvas').dataset.doorTargets!==JSON.stringify(before),beforeE);assert.notDeepEqual((await data(page)).targets,beforeE);
  const beforeMove=(await data(page)).camera;await page.keyboard.down('s');try{await page.waitForFunction(before=>document.querySelector('canvas').dataset.camera!==JSON.stringify(before),beforeMove,{timeout:20000});}finally{await page.keyboard.up('s');}assert.notDeepEqual((await data(page)).camera,beforeMove);
  // Fetch failure stays recoverable.
  await page.route('**/plans/tiny-house.json',route=>route.fulfill({status:503,body:'unavailable'}));await page.reload({waitUntil:'networkidle'});await page.getByText('The design could not be loaded.',{exact:true}).waitFor();await page.unroute('**/plans/tiny-house.json');await page.getByRole('button',{name:'Try again',exact:true}).click();await waitData(page);
  }
  // Release the desktop WebGL context before testing the next device.
  await page.goto(`${base}/about/`,{waitUntil:'networkidle'});
  for(const viewport of [{width:844,height:390},{width:1024,height:768}]){
    const touch=await browser.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1}),p=await touch.newPage();p.setDefaultTimeout(120000);p.on('pageerror',e=>errors.push(e.message));
    await p.goto(`${base}/property/tiny-house/?debug3d`,{waitUntil:'networkidle'});await waitData(p);await p.locator('.rotate-overlay').waitFor({state:'hidden'});
    await p.getByRole('combobox',{name:'Navigate to room'}).selectOption({label:'Main bedroom'});await p.locator('.door-interact').waitFor();await p.locator('.door-interact').tap();await p.waitForFunction(()=>Object.values(JSON.parse(document.querySelector('canvas').dataset.doorTargets||'{}')).some(Boolean));assert.ok(Object.values((await data(p)).targets).some(Boolean));
    const session=await touch.newCDPSession(p),canvas=await p.locator('canvas').boundingBox();const x=canvas.x+canvas.width*.55,y=Math.min(viewport.height-70,canvas.y+canvas.height*.4);
    const before=await data(p);await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+60,y:y+10,id:1}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForFunction(before=>document.querySelector('canvas').dataset.quaternion!==before,before.quaternion);const after=await data(p);assert.notEqual(after.quaternion,before.quaternion);assert.deepEqual(after.targets,before.targets);
    await p.getByRole('button',{name:'Explore freely',exact:true}).tap();
    const button=await p.getByRole('button',{name:'Move back',exact:true}).boundingBox();await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2,id:2}]});try{await p.waitForFunction(before=>document.querySelector('canvas').dataset.camera!==JSON.stringify(before),after.camera,{timeout:20000});}finally{await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}assert.notDeepEqual((await data(p)).camera,after.camera);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.locator('.viewer-shell').screenshot({path:`test-results/tour-touch-${viewport.width}.png`});await touch.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(interactionsOnly?'test-results/interaction-report.json':'test-results/viewer-report.json',JSON.stringify({properties:selected.length,floors:report.length,rooms,doors,report},null,2));console.log(touchOnly?'Touch checks passed: phone and tablet doors, drag, movement and responsive layout.':interactionsOnly?'Interaction checks passed: mesh click, independent state, drag distinction, E, movement, load retry, phone and tablet touch.':`Viewer checks passed: ${selected.length} properties, ${report.length} floors, ${rooms} rooms, ${doors} doors; desktop and two touch landscape viewports.`);
}catch(error){console.error('Viewer audit failure',page.url(),await data(page).catch(()=>null),errors);await page.screenshot({path:'test-results/viewer-failure.png'}).catch(()=>{});throw error;}finally{await browser.close();}
