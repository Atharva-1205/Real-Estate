import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
fs.mkdirSync('test-results',{recursive:true});
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3000/',{waitUntil:'networkidle'});await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(700);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'test-results/home-desktop.png',fullPage:true});
assert.equal(await page.locator('h1').innerText(),'Experience properties\nbefore you visit.');
await page.goto('http://127.0.0.1:3000/explore/?category=Farmhouses',{waitUntil:'networkidle'});await page.waitForTimeout(600);assert.equal(await page.locator('.property-card').count(),3);
await page.getByRole('button',{name:'Reset filters'}).click();assert.equal(await page.locator('.property-card').count(),18);
await page.getByRole('textbox',{name:'Search designs'}).fill('garden cottage');assert.equal(await page.locator('.property-card').count(),1);
await page.goto('http://127.0.0.1:3000/property/tiny-house/',{waitUntil:'networkidle'});await page.locator('canvas').waitFor();await page.waitForTimeout(1800);await page.screenshot({path:'test-results/viewer-desktop.png',fullPage:true});
await page.getByRole('button',{name:'Floor plan',exact:true}).click();await page.waitForTimeout(500);assert.equal(await page.getByRole('button',{name:'Floor plan',exact:true}).getAttribute('aria-pressed'),'true');
await page.getByRole('combobox',{name:'Navigate to room'}).selectOption({label:'Main bedroom'});assert.equal(await page.getByRole('button',{name:'Walkthrough',exact:true}).getAttribute('aria-pressed'),'true');await page.locator('canvas').click();await page.keyboard.down('w');await page.waitForTimeout(350);await page.keyboard.up('w');await page.getByRole('button',{name:'Reset camera'}).click();
await page.goto('http://127.0.0.1:3000/contact/',{waitUntil:'networkidle'});await page.getByRole('button',{name:'Submit demo message'}).click();assert.ok(await page.locator('.field-error').count()>=3);await page.getByLabel('Full name').fill('Demo Visitor');await page.getByLabel('Email address').fill('visitor@example.com');await page.locator('input[name=subject]').fill('Design enquiry');await page.locator('textarea[name=message]').fill('I would like to explore this design.');await page.getByRole('button',{name:'Submit demo message'}).click();await page.getByRole('status').waitFor();
for(const width of [390,768]){await page.setViewportSize({width,height:844});await page.goto('http://127.0.0.1:3000/',{waitUntil:'networkidle'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:`test-results/home-${width}.png`,fullPage:true});await page.goto('http://127.0.0.1:3000/property/tiny-house/',{waitUntil:'networkidle'});await page.locator('.rotate-overlay').waitFor({state:'visible'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
await page.setViewportSize({width:844,height:390});await page.locator('.rotate-overlay').waitFor({state:'hidden'});await page.screenshot({path:'test-results/viewer-landscape.png'});
await browser.close();assert.deepEqual(errors,[]);console.log('Browser checks passed: home, catalogue filtering, three viewer modes, room navigation, contact validation, mobile/tablet portrait and landscape.');
