import { feed, readFeed } from "./feed.js";
import { mergeFeed } from "../public/episodes.js";

const STALE_QUERY = "?stale=1";

async function loadEpisodes(url, ctx) {
  const freshKey = new Request(new URL("/api/episodes", url).href);
  const staleKey = new Request(new URL("/api/episodes" + STALE_QUERY, url).href);
  const cache = caches.default;
  const hit = await cache.match(freshKey);
  if (hit) return { response: hit, stale: false };
  try {
    const res = await fetch(feed, { signal: AbortSignal.timeout(6500) });
    if (!res.ok) throw Error("Upstream status " + res.status);
    const episodes = readFeed(await res.text());
    const response = Response.json(episodes, {
      headers: { "Cache-Control": "public, max-age=900" },
    });
    const staleResponse = Response.json(episodes, {
      headers: { "Cache-Control": "public, max-age=604800" },
    });
    ctx.waitUntil(
      Promise.all([
        cache.put(freshKey, response.clone()),
        cache.put(staleKey, staleResponse),
      ]),
    );
    return { response, stale: false };
  } catch (err) {
    console.warn("Episode refresh failed", err.message);
    const staleHit = await cache.match(staleKey);
    if (staleHit) {
      const headers = new Headers(staleHit.headers);
      headers.set("Cache-Control", "no-store");
      headers.set("X-Feed-Stale", "1");
      return {
        response: new Response(staleHit.body, {
          status: 200,
          headers,
        }),
        stale: true,
      };
    }
    return {
      response: Response.json([], {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }),
      stale: false,
    };
  }
}

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function rewriteEpisodeHtml(htmlResponse, episode, origin) {
  const title = `${episode.title} — ${episode.guest} | A Discourse With`;
  const ogTitle = `${episode.title} — ${episode.guest}`;
  const desc = (episode.description || "").replace(/\s+/g, " ").slice(0, 200);
  const image = new URL(episode.cover, origin).href;

  if (typeof HTMLRewriter === "function") {
    return new HTMLRewriter()
      .on("title", {
        element(el) {
          el.setInnerContent(title);
        },
      })
      .on('meta[name="description"]', {
        element(el) {
          el.setAttribute("content", desc);
        },
      })
      .on('meta[property="og:title"]', {
        element(el) {
          el.setAttribute("content", ogTitle);
        },
      })
      .on('meta[property="og:description"]', {
        element(el) {
          el.setAttribute("content", desc);
        },
      })
      .on('meta[property="og:image"], meta[name="twitter:image"]', {
        element(el) {
          el.setAttribute("content", image);
        },
      })
      .transform(htmlResponse);
  }
  return htmlResponse;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/episode/") && env?.ASSETS) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      }
      const id = decodeURIComponent(url.pathname.slice("/episode/".length));
      const assetRes = await env.ASSETS.fetch(
        new Request(new URL("/", url), request),
      );
      let items = [];
      try {
        const hit =
          (await caches.default.match(
            new Request(new URL("/api/episodes", url).href),
          )) ||
          (await caches.default.match(
            new Request(new URL("/api/episodes" + STALE_QUERY, url).href),
          ));
        if (hit?.ok) items = await hit.clone().json();
      } catch {}
      const episodes = mergeFeed(items);
      const episode = episodes.find((e) => e.id === id);
      return episode
        ? rewriteEpisodeHtml(assetRes, episode, url.origin)
        : assetRes;
    }

    if (url.pathname !== "/api/episodes")
      return new Response("Not found", { status: 404 });
    if (request.method !== "GET")
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "GET" },
      });

    const { response } = await loadEpisodes(url, ctx);
    return response;
  },
};
