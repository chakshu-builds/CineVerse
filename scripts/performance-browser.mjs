import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { gzipSync } from 'node:zlib';

const label = process.argv[2] || 'baseline';
const base = process.env.CINEVERSE_TEST_URL || 'http://127.0.0.1:3110';
const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--enable-precise-memory-info']});
const browserCDP = await browser.newBrowserCDPSession();
const system = await browserCDP.send('SystemInfo.getInfo');
const report = {label, date:new Date().toISOString(), gpu:system.gpu, devices:{}};
fs.mkdirSync('.performance',{recursive:true});
try {
for (const [device, options] of Object.entries({desktop:{viewport:{width:1440,height:900},deviceScaleFactor:1}, mobile:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}})) {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__measure={frames:[],lcp:0,cls:0,interactions:[],videos:[],gl:[]};
    let previous=performance.now();
    function frame(now){window.__measure.frames.push([now,now-previous]);previous=now;requestAnimationFrame(frame)}requestAnimationFrame(frame);
    for(const [type,handler] of [['largest-contentful-paint',e=>window.__measure.lcp=e.startTime],['layout-shift',e=>{if(!e.hadRecentInput)window.__measure.cls+=e.value}],['event',e=>{if(e.interactionId)window.__measure.interactions.push(e.duration)}]])try{new PerformanceObserver(l=>l.getEntries().forEach(handler)).observe({type,buffered:true,durationThreshold:16})}catch{}
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){const gl=original.apply(this,args);if(gl && String(args[0]).startsWith('webgl')&&!window.__measure.gl.includes(gl))window.__measure.gl.push(gl);return gl};
    const make=document.createElement.bind(document);
    document.createElement=function(...args){const el=make(...args);if(args[0]==='video')track(el);return el};
    function track(v){if(v.__tracked)return;v.__tracked=true;const record={created:performance.now(),playing:[],waiting:[],stalled:[]};window.__measure.videos.push(record);for(const type of ['playing','waiting','stalled'])v.addEventListener(type,()=>record[type].push(performance.now()));}
    new MutationObserver(()=>document.querySelectorAll('video').forEach(track)).observe(document,{childList:true,subtree:true});
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  await page.goto(base,{waitUntil:'load'});
  await page.waitForTimeout(12000);
  const collect=()=>page.evaluate(()=>{
    const m=window.__measure;const frames=m.frames.filter(([t,d])=>t>1000&&d<1000);const resources=performance.getEntriesByType('resource').map(r=>({name:new URL(r.name).pathname,duration:r.duration,bytes:r.encodedBodySize,transfer:r.transferSize}));
    const nav=performance.getEntriesByType('navigation')[0];return {loadMs:nav.loadEventEnd,domContentLoadedMs:nav.domContentLoadedEventEnd,lcpMs:m.lcp,cls:m.cls,interactionMaxMs:Math.max(0,...m.interactions),rafFps:frames.length/(frames.reduce((a,[,d])=>a+d,0)/1000),jsHeapBytes:performance.memory?.usedJSHeapSize,resources,videos:m.videos,renderer:window.__CINEVERSE_PERF__||null,horizontalOverflow:document.documentElement.scrollWidth>innerWidth,glContexts:m.gl.length,lostContexts:m.gl.filter(g=>g.isContextLost()).length};
  });
  const homepage=await collect();
  await page.screenshot({path:`.performance/${label}-${device}-home.png`});
  await page.goto(base+'/book?movie=king',{waitUntil:'load'});
  await page.waitForFunction(()=>!!window.__CINEVERSE_PERF__,{timeout:120000});
  await page.waitForTimeout(12000);
  const theatre=await collect();
  theatre.cdpMetrics=(await cdp.send('Performance.getMetrics')).metrics;
  await page.screenshot({path:`.performance/${label}-${device}-theatre.png`});
  const memoryCycles=[];
  for(let i=0;i<3;i++){
    await page.getByRole('button',{name:'Exit theatre',exact:true}).click();
    await page.waitForURL(base+'/');await page.waitForTimeout(1500);
    await cdp.send('HeapProfiler.collectGarbage');
    memoryCycles.push({phase:'exited',cycle:i,...await collect()});
    const skip=page.getByRole('button',{name:/skip/i});if(await skip.count())await skip.first().click();
    await page.getByRole('button',{name:'Book Tickets',exact:true}).first().click();
    await page.waitForURL(/\/book/);await page.waitForTimeout(10000);
    await cdp.send('HeapProfiler.collectGarbage');
    memoryCycles.push({phase:'entered',cycle:i,...await collect()});
  }
  // Preserve all seats in the accessible map and exercise actual touch input on mobile.
  await page.getByRole('button',{name:'Switch to 2D seat map',exact:true}).click();
  const mapButtons=await page.locator('button').evaluateAll(bs=>bs.filter(b=>b.getAttribute('aria-label')?.includes('seat')).length);
  report.devices[device]={homepage,theatre,memoryCycles,mapButtons,errors};
  await context.close();
  fs.writeFileSync(`.performance/${label}-browser.json`,JSON.stringify(report,null,2));
  console.log(device,JSON.stringify({homeLoad:homepage.loadMs,homeFPS:homepage.rafFps,theatre:theatre.renderer,heap:theatre.jsHeapBytes,errors}));
}
const files=fs.readdirSync('.next/static/chunks',{recursive:true}).filter(f=>f.endsWith('.js'));
report.bundles={files:files.map(name=>{const b=fs.readFileSync('.next/static/chunks/'+name);return {name,bytes:b.length,gzipBytes:gzipSync(b).length}})};
report.glbBytes=fs.statSync('public/theatre/CineVerse_Web.glb').size;
fs.writeFileSync(`.performance/${label}-browser.json`,JSON.stringify(report,null,2));
} finally {await browser.close()}
