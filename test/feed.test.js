import test from "node:test";
import assert from "node:assert/strict";
import { readFeed } from "../src/feed.js";
import worker from "../src/worker.js";
import { readFileSync } from "node:fs";
import { catalog, showCover } from "../public/catalog.js";
import { mergeFeed, time } from "../public/episodes.js";

const item = (id, url = "https://example.org/audio.mp3") => `
  <item>
    <guid isPermaLink="false">${id}</guid>
    <title><![CDATA[A Discourse With Sam]]></title>
    <description><![CDATA[<p>Designing for musicians.</p>]]></description>
    <pubDate>Sun, 20 Dec 2026 04:15:09 GMT</pubDate>
    <itunes:duration>01:25:58</itunes:duration>
    <enclosure url="${url}" type="audio/mpeg" />
  </item>`;
const feed = (items) => "<rss><channel>" + items + "</channel></rss>";

test("reads RSS, skips duplicates, rejects non-HTTPS sources and normalizes duration", () => {
  const parsed = readFeed(
    feed(item("new") + item("new") + item("bad", "http://example.org/old.mp3")),
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].seconds, 5158);
  assert.equal(parsed[0].description, "Designing for musicians.");
  assert.equal(time(parsed[0].seconds), "1:25:58");
  assert.equal(time(61), "1:01");
});

test("new items lead the shelf and do not change existing art or links", () => {
  const rows = mergeFeed(readFeed(feed(item("new") + item(catalog[0].id))));
  assert.equal(rows.length, catalog.length + 1);
  assert.equal(rows[0].guest, "Sam");
  assert.equal(rows[0].number, null);
  assert.equal(rows[1].apple, catalog[0].apple);
  assert.equal(rows[1].cover, catalog[0].cover);
  assert.equal(rows[0].cover, showCover);
  assert.equal(rows[1].audio, "https://example.org/audio.mp3");
  assert.deepEqual(mergeFeed([]), catalog);
});

test("season and episode labels follow the published numbering on the artwork", () => {
  const xml = item("new").replace(
    "</item>",
    "<itunes:season>1</itunes:season><itunes:episode>3</itunes:episode></item>",
  );
  const [row] = mergeFeed(readFeed(feed(xml)));
  assert.equal(row.season, 1);
  assert.equal(row.number, 3);
});

test("empty or unsuitable feeds are not cached as valid", () => {
  assert.throws(() => readFeed(feed("")));
  assert.throws(() => readFeed("<!DOCTYPE rss>" + feed(item("a"))));
});

test("Worker only handles the public episode route and caches successful reads", async (t) => {
  const old = globalThis.caches;
  t.after(() => {
    globalThis.caches = old;
  });
  const entries = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => entries.get(req.url)?.clone(),
      put: async (req, res) => entries.set(req.url, res),
    },
  };
  const api = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(feed(item("demo"))),
  );
  const call = (path, method = "GET") =>
    worker.fetch(
      new Request("https://example.org" + path, { method }),
      {},
      { waitUntil() {} },
    );
  assert.equal((await call("/unknown")).status, 404);
  assert.equal((await call("/api/episodes", "POST")).status, 405);
  const res = await call("/api/episodes");
  assert.equal(res.status, 200);
  assert.equal((await res.json())[0].id, "demo");
  assert.equal((await call("/api/episodes?page=1")).status, 200);
  assert.equal(api.mock.callCount(), 1);
});

const withImage = (id, url) =>
  item(id).replace("</item>", '<itunes:image href="' + url + '"/></item>');

test("each published image resolves to its bundled WebP", () => {
  const items = readFeed(
    feed(catalog.map((e) => withImage(e.id, e.coverSource)).join("")),
  );
  for (const row of mergeFeed(items)) {
    assert.equal(row.cover, catalog.find((e) => e.id === row.id).cover);
    const bytes = readFileSync(
      new URL("../public" + row.cover, import.meta.url),
    );
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  }
});

test("new and existing episodes pick up changed RSS art", () => {
  const url = "https://d3t3ozftmdmh3i.cloudfront.net/new.jpg";
  const rows = mergeFeed(
    readFeed(feed(withImage("new", url) + withImage(catalog[0].id, url))),
  );
  assert.equal(rows[0].cover, url);
  assert.equal(rows[1].cover, url);
});

test("untrusted artwork falls back to the channel cover or bundled artwork", () => {
  const other = "https://d3t3ozftmdmh3i.cloudfront.net.example.org/art.jpg";
  const channel = "https://d3t3ozftmdmh3i.cloudfront.net/channel.jpg";
  const items = readFeed(
    feed(
      '<itunes:image href="' +
        channel +
        '"/>' +
        withImage("new", other) +
        withImage(catalog[1].id, other),
    ),
  );
  assert.equal(items[0].coverSource, null);
  const rows = mergeFeed(items);
  assert.equal(rows[0].cover, channel);
  assert.equal(
    rows.find((e) => e.id === catalog[1].id).cover,
    catalog[1].cover,
  );
});

test("readFeed preserves paragraph breaks in descriptions", () => {
  const xml = item("para").replace(
    "<![CDATA[<p>Designing for musicians.</p>]]>",
    "<![CDATA[<p>First paragraph.</p><p>Second paragraph.</p>]]>",
  );
  const [parsed] = readFeed(feed(xml));
  assert.equal(parsed.description, "First paragraph.\nSecond paragraph.");
});

test("Worker falls back to stale cache when upstream fails and handles /episode/ routes", async (t) => {
  const old = globalThis.caches;
  t.after(() => {
    globalThis.caches = old;
  });
  const entries = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => entries.get(req.url)?.clone(),
      put: async (req, res) => entries.set(req.url, res),
    },
  };
  let fail = false;
  t.mock.method(globalThis, "fetch", async () => {
    if (fail) throw Error("Upstream down");
    return new Response(feed(item("stale-ep")));
  });
  const env = {
    ASSETS: {
      fetch: async () =>
        new Response("<html><head><title>Show</title></head><body></body></html>", {
          headers: { "Content-Type": "text/html" },
        }),
    },
  };
  const call = (path, method = "GET") =>
    worker.fetch(
      new Request("https://example.org" + path, { method }),
      env,
      { waitUntil() {} },
    );

  // Prime fresh + stale caches
  const first = await call("/api/episodes");
  assert.equal(first.status, 200);

  // Drop fresh cache entry and simulate upstream failure -> should serve stale
  entries.delete("https://example.org/api/episodes");
  fail = true;
  const stale = await call("/api/episodes");
  assert.equal(stale.status, 200);
  assert.equal(stale.headers.get("X-Feed-Stale"), "1");
  assert.equal((await stale.json())[0].id, "stale-ep");

  // /episode/<id> route
  assert.equal((await call("/episode/stale-ep", "POST")).status, 405);
  const epRes = await call("/episode/" + catalog[0].id);
  assert.equal(epRes.status, 200);
});
