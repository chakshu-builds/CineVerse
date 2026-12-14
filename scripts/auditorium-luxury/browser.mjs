import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const [base, label, output, baselineAsset] = process.argv.slice(2);
if (!output) throw new Error("Pass browser base URL, before/after label, output directory and optional baseline GLB");
const isAfter = label === "after";
const canBook = isAfter && ["localhost", "127.0.0.1"].includes(new URL(base).hostname);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  args: ["--enable-unsafe-swiftshader", "--mute-audio"],
});
const report = {};
const modes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

try {
  for (const [device, viewport] of Object.entries(modes)) {
    const capture = isAfter && device === "desktop";
    const context = await browser.newContext({
      viewport, isMobile: device === "mobile", hasTouch: device === "mobile", reducedMotion: "reduce",
      ...(capture && { recordVideo: { dir: output, size: { width: 1152, height: 720 } } }),
    });
    if (baselineAsset) {
      await context.route("**/CineVerse_Web.glb", (route) => route.fulfill({
        path: baselineAsset, contentType: "model/gltf-binary",
      }));
    }
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.luxuryCheck = { video: null, screenSamples: 0 };
      const create = document.createElement;
      document.createElement = function (name, ...args) {
        const element = create.call(this, name, ...args);
        if (name === "video") window.luxuryCheck.video = element;
        return element;
      };
      const read = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...args) {
        const image = read.apply(this, args);
        if (this.canvas.width === 12 && this.canvas.height === 8) window.luxuryCheck.screenSamples++;
        return image;
      };
    });
    const start = Date.now();
    const glbResponse = page.waitForResponse((r) => r.url().endsWith("CineVerse_Web.glb"));
    await page.goto(base + "/book?movie=king", { waitUntil: "domcontentloaded" });
    const glb = await glbResponse;
    assert.ok(glb.ok());
    const modelBytes = (await glb.body()).byteLength;
    await page.waitForFunction(() => window.__CINEVERSE_PERF__?.triangles > 0, null, { timeout: 60000 });
    await page.getByText("Entering Auditorium", { exact: true }).waitFor({ state: "hidden", timeout: 45000 });
    const readyMs = Date.now() - start;
    const canvas = page.locator("canvas").first();
    const overviewStart = (Date.now() - start) / 1000;
    await page.screenshot({ path: path.join(output, `${label}-${device}-overview.png`) });
    const timing = await page.evaluate(() => new Promise((resolve) => {
      const frames = [];
      let previous, first;
      function tick(now) {
        first ??= now;
        if (previous !== undefined) frames.push(now - previous);
        previous = now;
        if (frames.length >= 70 || (now - first > 6000 && frames.length > 0)) {
          const sorted = [...frames].sort((a, b) => a - b);
          resolve({
            samples: frames.length, meanMs: frames.reduce((sum, value) => sum + value) / frames.length,
            p95Ms: sorted[Math.floor(sorted.length * 0.95)], renderer: window.__CINEVERSE_PERF__,
          });
        } else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
    const overviewEnd = (Date.now() - start) / 1000;
    const layout = await page.evaluate(() => ({
      width: innerWidth, height: innerHeight,
      rootWidth: document.documentElement.scrollWidth, rootHeight: document.documentElement.scrollHeight,
    }));
    assert.equal(layout.width, layout.rootWidth);
    assert.equal(layout.height, layout.rootHeight);
    const fullCanvas = await canvas.boundingBox();
    assert.ok(fullCanvas.width > 0);

    await page.mouse.move(fullCanvas.x + fullCanvas.width / 2, fullCanvas.y + fullCanvas.height / 2);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 580);
    await page.waitForTimeout(900);
    const maxOut = await page.evaluate(() => window.__CINEVERSE_PERF__.cameraPosition);
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -580);
    await page.waitForTimeout(900);
    const maxIn = await page.evaluate(() => window.__CINEVERSE_PERF__.cameraPosition);
    for (const [x, y, z] of [maxOut, maxIn]) {
      assert.ok(Math.abs(x) <= 11.051 && y <= 10.801 && z >= -27.951 && z <= -1.049);
    }

    const toggle = page.getByRole("button", { name: "Switch to 2D seat map" });
    await toggle.click();
    const seats = page.locator('button[aria-pressed][title*="?"]');
    assert.equal(await seats.count(), 250);
    const upper = page.locator('button[aria-pressed][title^="B2-"]:not([disabled])').first();
    const royal = page.locator('button[aria-pressed][title*="Royal Sofa"]:not([disabled])').first();
    await page.keyboard.press("Tab");
    await upper.focus();
    await page.getByRole("button", { name: "Preview View", exact: true }).click();
    await page.getByRole("button", { name: "Return to Seats", exact: true }).waitFor();
    await page.waitForFunction(() => window.luxuryCheck.video?.readyState >= 2, null, { timeout: 30000 });
    await page.evaluate(() => { window.luxuryCheck.video.currentTime = 41; });
    await page.waitForFunction(() => {
      const { video, screenSamples } = window.luxuryCheck;
      return video.currentTime > 41.1 && !video.seeking && screenSamples >= 2;
    }, null, { timeout: 35000 });
    const playbackStart = (Date.now() - start) / 1000;
    const playbackCanvas = await canvas.boundingBox();
    await page.screenshot({ path: path.join(output, `${label}-${device}-upper-pov.png`) });
    await page.waitForTimeout(1700);
    const playbackEnd = (Date.now() - start) / 1000;
    const samples = await page.evaluate(() => window.luxuryCheck.screenSamples);
    await page.getByRole("button", { name: "Return to Seats", exact: true }).click();
    if (isAfter && device === "desktop") assert.ok(samples > 2);
    let tooltip = null;
    if (isAfter && device === "desktop") {
      const panel = await page.getByRole("complementary", { name: "Seat Information and Booking" }).boundingBox();
      const area = await canvas.boundingBox();
      assert.ok(panel.x >= area.x + area.width - 1);
      for (const y of [0.73, 0.62, 0.55, 0.47, 0.83]) {
        for (const rightGap of [18, 36, 55, 77, 94, 108]) {
          await page.mouse.move(area.x + area.width - rightGap, area.y + area.height * y);
          await page.waitForTimeout(65);
          tooltip = await page.getByRole("tooltip").boundingBox();
          if (tooltip) break;
        }
        if (tooltip) break;
      }
      assert.ok(tooltip, "Expected a seat hover near the booking sidebar");
      assert.ok(tooltip.x >= area.x && tooltip.x + tooltip.width <= panel.x);
      assert.ok(tooltip.y >= area.y && tooltip.y + tooltip.height <= area.y + area.height);
      await page.screenshot({ path: path.join(output, "after-desktop-tooltip.png") });
    }
    await toggle.click();
    await royal.waitFor({ state: "attached", timeout: 45000 });
    await page.keyboard.press("Tab");
    await royal.focus();
    await page.getByRole("button", { name: "Preview View", exact: true }).click();
    await page.getByRole("button", { name: "Return to Seats", exact: true }).waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(output, `${label}-${device}-lower-pov.png`) });
    await page.getByRole("button", { name: "Return to Seats", exact: true }).click();

    let booked = false;
    if (canBook && device === "desktop") {
      await toggle.click();
      await royal.waitFor({ state: "visible", timeout: 45000 });
      await royal.click();
      const checkout = page.locator("#booking-checkout");
      await checkout.locator('input[type="text"]').fill("CineVerse V7 QA");
      await checkout.locator('input[type="email"]').fill("cineverse-v7@example.com");
      await checkout.locator('input[type="tel"]').fill("9876543210");
      const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/bookings"),
        page.getByRole("button", { name: /Book Now/ }).click(),
      ]);
      assert.equal(response.status(), 201);
      await page.getByRole("img", { name: /QR code for/i }).waitFor();
      booked = true;
    }
    assert.deepEqual(errors, []);
    report[device] = { modelBytes, readyMs, timing, layout, maxOut, maxIn, samples, tooltip, booked, seats: 250 };
    await context.close();
    if (capture) {
      await page.video().saveAs(path.join(output, "auditorium-browser-raw.webm"));
      await writeFile(path.join(output, "recording-cues.json"), JSON.stringify({
        overviewStart, overviewEnd, playbackStart, playbackEnd, fullCanvas, playbackCanvas,
      }, null, 2));
    }
    await writeFile(path.join(output, `browser-${label}.json`), JSON.stringify(report, null, 2));
  }
} finally {
  await browser.close();
}
