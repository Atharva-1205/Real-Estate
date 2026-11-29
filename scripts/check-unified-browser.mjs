import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {doorPose} from '../lib/doors.mjs';

const out=process.env.CHECK_OUTPUT;
fs.mkdirSync(out,{recursive:true});
const base=process.env.VIEWER_ORIGIN||'http://127.0.0.1:3000';
const layout=JSON.parse(fs.readFileSync('public/plans/three-storey-house.json','utf8'));
const floors=layout.floors.map((_,i)=>i);
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11']});
const page=await browser.newPage({viewport:{width:1000,height:800}});
page.setDefaultTimeout(120000);
const errors=[],responses=[],views={},rooms=[],doors=[],missingIcons=[],timings={};
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{
  if(message.type()!=='error')return;
  const url=message.location().url;
  if(url===base+'/favicon.ico'&&message.text().includes('404'))missingIcons.push(url);
  else errors.push({url,message:message.text()});
});
page.on('response',r=>{if(r.url().endsWith('.glb'))responses.push({url:r.url(),status:r.status()});});

const canvas=page.locator('canvas');
const button=name=>page.getByRole('button',{name,exact:true});
const floorSelect=page.getByLabel('Select floor',{exact:true});
const roomSelect=page.getByLabel('Navigate to room',{exact:true});
async function settled(){
  await page.waitForFunction(()=>document.querySelector('.viewer-stage')?.getAttribute('aria-busy')==='false'&&getComputedStyle(document.querySelector('.view-curtain')).opacity==='0');
}
async function selectFloor(index){
  if(await floorSelect.inputValue()!==String(index))await floorSelect.selectOption(String(index));
  await page.waitForFunction(f=>document.querySelector('canvas')?.dataset.activeLevel===String(f),index);
  await settled();
}
async function selectRoom(id){
  if(await roomSelect.inputValue()!==id)await roomSelect.selectOption(id);
  await settled();
}
async function visibility(name){
  const visible=await canvas.evaluate(c=>JSON.parse(c.dataset.modelVisibility));
  views[name]=visible;
  return visible;
}
function assertSelected(visible,index){
  for(const floor of floors)for(const role of ['wall','slab','floor','glass']){
    assert.equal((visible[role+'/'+floor]??0)>0,floor===index,role+' visibility on level '+floor);
  }
  assert.ok(visible['stair/-1']&&visible['guard/-1']&&visible['landing/'+index]);
  assert.equal(visible['roof/-1']??0,0);
}
const capture=name=>page.screenshot({path:out+'/'+name+'.png'});
async function measureView(name,orbit=false){
  const sample=canvas.evaluate(c=>new Promise(resolve=>{
    const times=[];
    let start,last;
    function frame(now){
      if(start===undefined)start=now;
      else times.push(now-last);
      last=now;
      if(now-start<3000){requestAnimationFrame(frame);return;}
      times.sort((a,b)=>a-b);
      resolve({meanFPS:Math.round(times.length*1000/(now-start)),p95Ms:+times[Math.floor(times.length*.95)].toFixed(1),
        drawCalls:+c.dataset.drawCalls,triangles:+c.dataset.triangles,drawingBuffer:[c.width,c.height]});
    }
    requestAnimationFrame(frame);
  }));
  if(orbit){
    const box=await canvas.boundingBox(),x=box.x+box.width*.7,y=box.y+box.height*.7;
    await page.mouse.move(x,y);
    await page.mouse.down();
    for(let i=1;i<=60;i++){
      await page.mouse.move(x-i*3,y);
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
  }
  timings[name]=await sample;
}
try {
  await page.goto(base+'/property/three-storey-house/?debug3d',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.unifiedModel==='true');
  await button('Enter fullscreen').click();
  await settled();
  await page.waitForFunction(()=>+document.querySelector('canvas').dataset.drawCalls>=10);
  const metrics=await canvas.evaluate(c=>({...c.dataset}));
  assert.equal(metrics.transmissiveMaterials,'1');
  assert.equal(metrics.environment,'true');
  for(const index of floors){
    await selectFloor(index);
    const visible=await visibility('walk-'+index);
    assertSelected(visible,index);
    for(const other of floors){
      assert.ok(visible['landing/'+other]);
      assert.equal((visible['ceiling/'+other]??0)>0,other===index);
    }
    for(const room of layout.floors[index].rooms){
      await selectRoom(room.id);
      await page.waitForFunction(y=>Math.abs(JSON.parse(document.querySelector('canvas').dataset.camera)[1]-y)<.03,layout.floors[index].elevation+1.65);
      rooms.push(room.id);
      if(room.id===['room13','room74','room114'][index])await capture(index?'floor-'+index:'walk');
    }
  }

  await selectFloor(0);
  await button('Dollhouse').click();
  await settled();
  for(const index of floors){
    await selectFloor(index);
    assertSelected(await visibility('dollhouse-'+index),index);
    await button('Doors').click();
    for(const key of await page.locator('[data-door-key]').evaluateAll(bs=>bs.map(b=>b.dataset.doorKey))){
      await page.locator('[data-door-key="'+key+'"]').click();
      const door=layout.floors[index].doors.find(d=>d.id===key.split(':')[1]);
      const {x,z}=doorPose(door,1);
      await page.waitForFunction(({key,x,z})=>{
        const c=document.querySelector('canvas'),p=JSON.parse(c.dataset.unifiedDoorCenters)[key];
        return JSON.parse(c.dataset.doorProgress)[key]>.99&&Math.hypot(p[0]-x,p[2]-z)<.025;
      },{key,x,z});
      doors.push(key);
    }
    await button('Doors').click();
  }
  await selectFloor(0);
  await button('Show all floors').click();
  await settled();
  const all=await visibility('dollhouse-all');
  for(const floor of floors)assert.ok(all['wall/'+floor]&&all['slab/'+floor]&&all['landing/'+floor]);
  assert.equal(all['roof/-1']??0,0);
  await capture('dollhouse');
  await measureView('all-floor cutaway orbit',true);
  await button('Show roof').click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.modelVisibility)['roof/-1']>0);
  await capture('full-building');
  await button('Hide roof').click();

  await button('Floor plan').click();
  await settled();
  for(const floor of floors){
    await selectFloor(floor);
    const visible=await visibility('plan-'+floor);
    assertSelected(visible,floor);
    for(const other of floors)assert.equal((visible['landing/'+other]??0)>0,other===floor);
    await capture('plan-'+floor);
    await measureView('plan-'+floor);
  }
  fs.writeFileSync(out+'/browser-check.json',JSON.stringify({errors,responses,missingIcons,metrics,rooms,doors,views,timings},null,2));
  assert.deepEqual(errors,[]);
  assert.ok(responses.some(r=>r.status===200&&r.url.endsWith('discover_estates_premium.glb')));
  console.log('Verified',rooms.length,'rooms,',doors.length,'doors, all floor plans and the dollhouse roof control.');
} finally {
  await browser.close();
}

