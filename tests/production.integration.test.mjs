import assert from "node:assert/strict";
import test from "node:test";

const base = process.env.CINEVERSE_TEST_URL ?? "http://127.0.0.1:3005";

test("homepage responds with server-rendered social metadata", async () => {
  const response = await fetch(base);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Experience Cinema Before You Book/);
  assert.match(html, /property="og:image"[^>]*cineverse-social\.jpg/);
});

test("public movie catalogue has a canonical route and sitemap entry", async () => {
  const [movie, sitemap] = await Promise.all([
    fetch(base + "/movies/avengers-doomsday"),
    fetch(base + "/sitemap.xml"),
  ]);
  assert.equal(movie.status, 200);
  assert.match(await movie.text(), /rel="canonical"[^>]*\/movies\/avengers-doomsday/);
  assert.equal(sitemap.status, 200);
  assert.match(await sitemap.text(), /\/movies\/avengers-doomsday</);
});

test("checkout, ticket and booking history routes opt out of indexing", async () => {
  for (const route of ["/booking/payment", "/ticket/CI-placeholder", "/my-bookings"]) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get("x-robots-tag") ?? "", /\bnoindex\b/, route);
    await response.body?.cancel();
  }
});

test("ticket email returns a private, explicit failure without Gmail credentials", async () => {
  const response = await fetch(base + "/api/send-ticket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(response.status, 503);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.equal((await response.json()).ok, false);
});
