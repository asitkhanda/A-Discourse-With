import { catalog, apple, showCover } from "./catalog.js";

const localCovers = new Map(catalog.map((e) => [e.coverSource, e.cover]));

export function mergeFeed(items) {
  const records = new Map(catalog.map((e) => [e.id, e]));
  for (const item of [...items].reverse()) {
    if (!item.id || !item.name || !item.audio?.startsWith("https://")) continue;
    const saved = records.get(item.id);
    const source = item.coverSource || saved?.coverSource || item.showArtwork;
    const cover = localCovers.get(source) || source || showCover;
    if (saved) {
      records.set(item.id, {
        ...saved,
        season: item.season ?? saved.season,
        number: item.number ?? saved.number,
        cover,
        coverSource: source,
        audio: item.audio,
        seconds: item.seconds || saved.seconds,
      });
    } else {
      const guest = item.name.replace(/^a discourse with\s+/i, "");
      records.set(item.id, {
        ...item,
        guest,
        title: item.name,
        topic: "Podcast",
        cover,
        apple,
      });
    }
  }
  return Array.from(records.values()).sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  );
}

export function time(value) {
  const t = Math.max(0, Math.floor(value || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor(t / 60) % 60;
  const s = String(t % 60).padStart(2, "0");
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + s;
}
