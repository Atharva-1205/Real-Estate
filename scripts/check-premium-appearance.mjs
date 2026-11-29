import {chromium} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const out=process.env.CHECK_OUTPUT;
fs.mkdirSync(out,{recursive:true});
const base=process.env.VIEWER_ORIGIN||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11']});
const results=[];
try {
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:430,height:870}:{width:1200,height:701},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage();page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/property/three-storey-house/?debug3d',{waitUntil:'domcontentloaded'});
    const canvas=page.locator('canvas');
    await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.unifiedModel==='true');
    const ready=await page.evaluate(()=>Math.round(performance.now()));
    await page.getByRole('button',{name:'Enter fullscreen',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.viewer-stage')?.getAttribute('aria-busy')==='false');
    await page.waitForTimeout(1000);
    if (!mobile) {
      const pose = await canvas.evaluate(c => ({
        position: JSON.parse(c.dataset.camera),
        quaternion: JSON.parse(c.dataset.quaternion),
        verticalFov: Number(c.dataset.verticalFov),
        width: c.clientWidth,
        height: c.clientHeight,
      }));
      fs.writeFileSync(path.join(out, 'camera.json'), JSON.stringify(pose, null, 2));
      await canvas.screenshot({
        path: path.join(out, 'browser-living.png'),
        style: '.exit-fullscreen { visibility: hidden !important; }',
      });
    }
    await canvas.focus();
    if(!mobile)await page.keyboard.down('w');
    const measured=await page.evaluate(()=>new Promise(resolve=>{
      const c=document.querySelector('canvas'),g=c.getContext('webgl2'),dm=g.getExtension('WEBGL_debug_renderer_info');
      const samples=[];let start,prev;
      function frame(now){
        if(start===undefined)start=now;else samples.push(now-prev);
        prev=now;
        if(now-start<5000){requestAnimationFrame(frame);return;}
        samples.sort((a,b)=>a-b);
        const pct=n=>Math.round(samples[Math.min(samples.length-1,Math.floor(samples.length*n))]*100)/100;
        const glb=performance.getEntriesByType('resource').find(r=>r.name.includes('discover_estates_premium.glb'));
        resolve({frames:samples.length,seconds:(now-start)/1000,meanFPS:Math.round(1000*samples.length/(now-start)),medianMs:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),over33ms:samples.filter(f=>f>33.4).length,viewport:[innerWidth,innerHeight],drawingBuffer:[c.width,c.height],gpu:dm?g.getParameter(dm.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),modelBytes:glb?.encodedBodySize,transferMs:Math.round(glb?.duration??0),drawCalls:+c.dataset.drawCalls,triangles:+c.dataset.triangles,standardAO:c.dataset.contactAo,outputSpace:c.dataset.outputSpace});
      }
      requestAnimationFrame(frame);
    }));
    await page.keyboard.up('w');
    if(!mobile){
      await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
      await page.getByRole('button',{name:'Reset camera',exact:true}).click();
      await page.waitForTimeout(700);
      await page.getByRole('button',{name:'Enter fullscreen',exact:true}).click();
      const b=await canvas.boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
      const position=()=>canvas.evaluate(c=>JSON.parse(c.dataset.camera));
      async function face(x,z){
        for(let i=0;i<8;i++){
          const p=await position();
          const yaw=await canvas.evaluate(c=>{const [x,y,z,w]=JSON.parse(c.dataset.quaternion);return Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y));});
          const angle=yaw-Math.atan2(p[0]-x,p[2]-z);
          const dx=Math.max(-450,Math.min(450,Math.atan2(Math.sin(angle),Math.cos(angle))/.0022));
          if(Math.abs(dx)<6)break;
          await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+dx,cy,{steps:10});await page.mouse.up();await page.waitForTimeout(320);
        }
      }
      // Approach via the aisle behind the dining table, then turn towards the hob.
      for(const [x,z] of [[6.9,8.53],[1.4,8.53],[1.35,6.55]]){
        for(let i=0;i<16;i++){
          const p=await position(),distance=Math.hypot(p[0]-x,p[2]-z);
          if(distance<.14)break;
          await face(x,z);await canvas.focus();await page.keyboard.down('w');
          await page.waitForTimeout(Math.min(950,distance/1.35*900));
          await page.keyboard.up('w');await page.waitForTimeout(260);
        }
      }
      await face(1.62,9.15);
      const kitchenPosition=await position();
      if(Math.hypot(kitchenPosition[0]-1.35,kitchenPosition[2]-6.55)>.25)throw Error('Kitchen viewpoint obstructed: '+kitchenPosition);
      await canvas.screenshot({path:path.join(out,'browser-kitchen.png'),style:'.exit-fullscreen{visibility:hidden!important}'});
      await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
      await page.getByRole('button',{name:'Dollhouse',exact:true}).click();
      await page.getByRole('button',{name:'Show all floors',exact:true}).click();await page.waitForTimeout(1250);
      await canvas.screenshot({path:path.join(out,'browser-dollhouse.png')});
      await page.getByRole('button',{name:'Show roof',exact:true}).click();await page.waitForTimeout(1000);
      await canvas.screenshot({path:path.join(out,'browser-building.png')});
    }
    if(!measured.modelBytes||!measured.drawCalls||errors.length)throw Error(JSON.stringify({measured,errors}));
    results.push({device:mobile?'Touch viewport emulation':'Desktop',readyMs:ready,errors,...measured});
    await context.close();
  }
  fs.writeFileSync(path.join(out,'browser-performance.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
} finally {await browser.close();}

