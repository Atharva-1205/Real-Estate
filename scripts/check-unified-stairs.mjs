import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const out=process.env.CHECK_OUTPUT;fs.mkdirSync(out,{recursive:true});
const base=process.env.VIEWER_ORIGIN||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11']});
const page=await browser.newPage({viewport:{width:1000,height:800}});page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/property/three-storey-house/?debug3d',{waitUntil:'domcontentloaded'});
 const canvas=page.locator('canvas');await canvas.waitFor();await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.unifiedModel==='true');
 await page.getByRole('button',{name:'Floor plan',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Viewing mode"] button:last-child')?.getAttribute('aria-pressed')==='true'&&getComputedStyle(document.querySelector('.view-curtain')).opacity==='0');
 await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 const plan=JSON.parse(fs.readFileSync('public/plans/three-storey-house.json','utf8')).floors[0];
 const hall=plan.rooms.find(r=>r.id==='room10'),b=plan.bounds;
 const zoom=Math.min(box.width,box.height)/(Math.max(b.maxX-b.minX,b.maxZ-b.minZ)+3);
 await page.mouse.click(box.x+box.width/2+(hall.x-(b.minX+b.maxX)/2)*zoom,box.y+box.height/2+(hall.z-(b.minZ+b.maxZ)/2)*zoom);
 await page.waitForFunction(()=>document.querySelector('[aria-label="Viewing mode"] button')?.getAttribute('aria-pressed')==='true'&&getComputedStyle(document.querySelector('.view-curtain')).opacity==='0');
 await page.getByRole('button',{name:'Enter fullscreen',exact:true}).click();
 const state=()=>canvas.evaluate(c=>({p:JSON.parse(c.dataset.camera),q:JSON.parse(c.dataset.quaternion),level:+c.dataset.activeLevel}));
 const trace=[];
 async function face(x,z){
  for(let i=0;i<8;i++){
   const {p,q}=await state();const current=Math.atan2(2*(q[0]*q[2]+q[3]*q[1]),1-2*(q[0]*q[0]+q[1]*q[1]));const desired=Math.atan2(-(x-p[0]),-(z-p[2]));let delta=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));if(Math.abs(delta)<.018)return;
   const b=await canvas.boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2,dx=Math.max(-b.width*.4,Math.min(b.width*.4,-delta/.0022));
   await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+dx,cy,{steps:8});await page.mouse.up();await page.waitForTimeout(350);
  }
 }
 async function move(x,z){
  let previous=100,stuck=0;
  for(let i=0;i<80;i++){
   let s=await state();let distance=Math.hypot(s.p[0]-x,s.p[2]-z);if(distance<.07){trace.push({target:[x,z],...s});return;}
   if(Math.abs(distance-previous)<.008)stuck++;else stuck=0;if(stuck>6)throw Error('Blocked '+JSON.stringify({target:[x,z],state:s}));previous=distance;
   await face(x,z);await canvas.focus();await page.keyboard.down('w');await page.waitForTimeout(Math.min(400,Math.max(60,distance/1.35*700)));await page.keyboard.up('w');await page.waitForTimeout(150);
  }throw Error('Target timeout');
 }
 const up=async level=>{
  await move(1.75,4.40);await move(1.75,.52);await move(1.17,.52);await move(.76,.72);await move(.61,1.18);
  await face(.61,4.40);await page.screenshot({path:out+'/flight-'+level+'.png'});
  await move(.61,4.40);
 };
 const down=async()=>{await move(.61,1.18);await move(.76,.72);await move(1.17,.52);await move(1.75,.52);};
 await up(0);assert.equal((await state()).level,1);
 await face(.61,2.3);
 await page.screenshot({path:out+'/first-landing.png'});
 await up(1);assert.equal((await state()).level,2);
 await face(.61,2.3);await page.screenshot({path:out+'/second-landing.png'});
 await down();assert.equal((await state()).level,1);
 await move(1.75,4.40);await move(.61,4.40);await down();assert.equal((await state()).level,0);
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/stair-browser-check.json',JSON.stringify({passed:true,trace,errors},null,2));console.log('Both flights traversed up and down with real keyboard and mouse controls.');
}catch(e){await page.screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/stair-browser-check.json',JSON.stringify({passed:false,error:String(e),errors},null,2));throw e;}
finally{await browser.close();}
