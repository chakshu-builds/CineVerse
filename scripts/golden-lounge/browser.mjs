import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {chromium} from "playwright-core";
const [base, label, output] = process.argv.slice(2);
const localBooking = label === "after" && ["localhost", "127.0.0.1"].includes(new URL(base).hostname);
fs.mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",args:["--enable-unsafe-swiftshader","--mute-audio"]});
const report={label,base,devices:{}};
try {
 for(const [name,viewport] of Object.entries({desktop:{width:1440,height:900},mobile:{width:390,height:844}})){
  const context=await browser.newContext({viewport,hasTouch:name==="mobile",isMobile:name==="mobile",reducedMotion:"reduce",...(label==="after"&&name==="desktop"?{recordVideo:{dir:output,size:{width:960,height:600}}}:{})});
  const p=await context.newPage(), errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(() => {
   window.goldenLoungeQA = { auditoriumVideo: null, screenSamples: 0 };
   const createElement = document.createElement;
   document.createElement = function(name, ...args) {
    const element = createElement.call(this, name, ...args);
    if (name === "video") window.goldenLoungeQA.auditoriumVideo = element;
    return element;
   };
   const getImageData = CanvasRenderingContext2D.prototype.getImageData;
   CanvasRenderingContext2D.prototype.getImageData = function(...args) {
    const image = getImageData.apply(this, args);
    if (this.canvas.width === 12 && this.canvas.height === 8) window.goldenLoungeQA.screenSamples++;
    return image;
   };
  });
  const model=p.waitForResponse(r=>r.url().includes("CineVerse_Web.glb"));
  const start=Date.now();
  await p.goto(base+"/book?movie=king",{waitUntil:"domcontentloaded",timeout:90000});
  const response=await model;
  const modelBytes=(await response.body()).byteLength;
  await p.waitForFunction(()=>window.__CINEVERSE_PERF__?.triangles>0,null,{timeout:60000});
  await p.getByText("Entering Auditorium",{exact:true}).waitFor({state:"hidden",timeout:40000});
  const readyMs=Date.now()-start;
  const timing=await p.evaluate(()=>new Promise(resolve=>{
   const start=performance.now(), gaps=[];let last;
   function step(t){
    if(last!==undefined)gaps.push(t-last);
    last=t;
    if(t-start<3500)requestAnimationFrame(step);
    else{
     const s=[...gaps].sort((a,b)=>a-b);
     resolve({meanFrameMs:gaps.reduce((a,b)=>a+b,0)/gaps.length,p95FrameMs:s[Math.floor(s.length*.95)],samples:gaps.length,renderer:window.__CINEVERSE_PERF__});
    }
   }
   requestAnimationFrame(step);
  }));
  const layout=await p.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight}));
  assert.equal(layout.height,layout.scrollHeight);assert.equal(layout.width,layout.scrollWidth);
  await p.screenshot({path:path.join(output,`${label}-${name}-overview.png`)});
  const canvas=p.locator("canvas").first();
  const box=await canvas.boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
  for(let i=0;i<9;i++)await p.mouse.wheel(0,600);
  await p.waitForTimeout(1200);
  const zoomOut=await p.evaluate(()=>window.__CINEVERSE_PERF__.cameraPosition);
  for(let i=0;i<9;i++)await p.mouse.wheel(0,-600);
  await p.waitForTimeout(1100);
  const zoomIn=await p.evaluate(()=>window.__CINEVERSE_PERF__.cameraPosition);
  for(const xyz of [zoomOut,zoomIn]){assert.ok(Math.abs(xyz[0])<=11.051&&xyz[1]<=10.801&&xyz[2]>=-27.951&&xyz[2]<=-1.049);}
  const mode=p.getByRole("button",{name:"Switch to 2D seat map"});
  await mode.click();
  const seats=p.locator('button[aria-pressed][title*="₹"]');assert.equal(await seats.count(),250);
  const sofa=p.locator('button[aria-pressed][title*="Royal Sofa"]:not([disabled])').first();
  await p.keyboard.press("Tab");await sofa.focus();
  await p.getByRole("button",{name:"Preview View",exact:true}).click();

  let video = null;
  if (label !== "before") {
   await p.waitForFunction(() => window.goldenLoungeQA.auditoriumVideo?.readyState >= 2,
    null, { timeout: 30000 });
   await p.evaluate(() => { window.goldenLoungeQA.auditoriumVideo.currentTime = 41; });
   await p.waitForFunction(() => {
    const { auditoriumVideo, screenSamples } = window.goldenLoungeQA;
    return auditoriumVideo.readyState >= 2 && !auditoriumVideo.seeking
     && auditoriumVideo.currentTime > 41.1 && screenSamples > 2;
   }, null, { timeout: 30000 });
   video = await p.evaluate(() => ({
    playbackTime: window.goldenLoungeQA.auditoriumVideo.currentTime,
    screenSamples: window.goldenLoungeQA.screenSamples,
   }));
  } else {
   await p.waitForTimeout(1350);
  }
  await p.screenshot({path:path.join(output,`${label}-${name}-sofa-pov.png`)});
  await p.getByRole("button",{name:"Return to Seats",exact:true}).click();
  if(localBooking&&name==="desktop"){
   await mode.click();await sofa.click();
   const checkout=p.locator("#booking-checkout");
   await checkout.locator('input[type="text"]').fill("CineVerse QA");
   await checkout.locator('input[type="email"]').fill("golden-lounge@example.com");
   await checkout.locator('input[type="tel"]').fill("9876543210");
   const [result]=await Promise.all([p.waitForResponse(r=>r.request().method()==="POST"&&new URL(r.url()).pathname==="/api/bookings"),p.getByRole("button",{name:/Book Now/}).click()]);
   assert.equal(result.status(),201);
   await p.getByRole("img",{name:/QR code for/i}).waitFor();
  }
  report.devices[name]={modelBytes,readyMs,timing,layout,zoomOut,zoomIn,seatCount:250,video,localBooking:localBooking&&name==="desktop",errors};
  await context.close();
  if(p.video())await p.video().saveAs(path.join(output,"golden-lounge-browser.webm"));
  fs.writeFileSync(path.join(output,label+".json"),JSON.stringify(report,null,2));
  console.log(name,JSON.stringify(report.devices[name]));
 }
}finally{await browser.close();}
