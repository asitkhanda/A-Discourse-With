import { feed, readFeed } from "../src/feed.js";
import { catalog, apple, showCover } from "../public/catalog.js";

const res = await fetch(feed);
if (!res.ok) throw Error("Failed to fetch feed: " + res.status);
const items = readFeed(await res.text());
const known = new Set(catalog.map((e) => e.id));
const fresh = items.filter((e) => !known.has(e.id));

if (!fresh.length) {
  console.log("Catalog is up to date.");
  process.exit(0);
}

console.log(`Found ${fresh.length} new episode(s). Add to top of public/catalog.js:\n`);
for (const e of fresh) {
  const guest = e.name.replace(/^a discourse with\s+/i, "");
  const entry = {
    apple,
    audio: e.audio,
    date: e.date.slice(0, 10),
    seconds: e.seconds,
    name: e.name,
    guest,
    title: e.name,
    topic: "Design",
    description: e.description,
    id: e.id,
    season: e.season,
    number: e.number,
    cover: showCover,
    coverSource: e.coverSource || "",
  };
  console.log(JSON.stringify(entry, null, 2) + ",");
}
