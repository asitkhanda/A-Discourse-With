import { XMLParser } from "fast-xml-parser";

export const feed = "https://anchor.fm/s/4b976120/podcast/rss";
const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  isArray: (name) => name === "item",
});

// Keep this origin in sync with the image policy in public/_headers.
function artwork(node) {
  const raw = node?.["itunes:image"]?.["@_href"] || node?.image?.url;
  if (typeof raw !== "string" || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  return url.origin === "https://d3t3ozftmdmh3i.cloudfront.net" &&
    !url.username &&
    !url.password
    ? url.href
    : null;
}

function ordinal(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function readFeed(xml) {
  if (!xml || xml.length > 4_000_000 || /<!DOCTYPE/i.test(xml))
    throw Error("Invalid feed");
  const channel = parser.parse(xml)?.rss?.channel;
  const items = channel?.item || [];
  const showArtwork = artwork(channel);
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const id = item.guid?.["#text"] || item.guid;
    const name = item.title;
    const raw = item.enclosure?.["@_url"];
    const timestamp = Date.parse(item.pubDate);
    if (
      typeof id !== "string" ||
      !id ||
      seen.has(id) ||
      !name ||
      typeof name !== "string" ||
      !Number.isFinite(timestamp) ||
      !URL.canParse(raw)
    )
      continue;
    const audio = new URL(raw);
    if (audio.protocol !== "https:") continue;
    const duration = String(item["itunes:duration"] || "0");
    const seconds = duration.split(":").reduce((t, n) => 60 * t + Number(n), 0);
    const description = String(item.description || "")
      .replace(/<\/(p|div|li|br)\s*>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .split(/https?:\/\//)[0]
      .trim()
      .slice(0, 800);
    result.push({
      id,
      name,
      description,
      season: ordinal(item["itunes:season"]),
      number: ordinal(item["itunes:episode"]),
      coverSource: artwork(item),
      showArtwork,
      audio: audio.href,
      date: new Date(timestamp).toISOString(),
      seconds:
        Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0,
    });
    seen.add(id);
  }
  if (!result.length) throw Error("No playable episodes");
  return result.sort((a, b) => b.date.localeCompare(a.date));
}
