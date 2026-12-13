# A Discourse With

**Record Shelf** is the website for Asit Khanda’s podcast. Listeners can flip through episodes like records, open a sleeve for liner notes, and play audio while browsing the collection. The site uses HTML, CSS and browser JavaScript. A Cloudflare Worker serves the public podcast feed as JSON.

## Run locally

Use Node.js 22.12 or newer and npm. From the directory containing `package.json`, run these commands.

```sh
npm ci
npm run dev -- --port 8743
```

Open [the local shelf](http://localhost:8743/) and [the episode API](http://localhost:8743/api/episodes). If that port is busy, use `npm run dev` and follow the address Wrangler prints. Stop the server with Ctrl+C.

Wrangler serves both the frontend and the Worker. No frontend build, database, API key or local secrets are required. Audio streams from the podcast host and needs an internet connection.

## What to preserve

- **Artwork leads the page.** Each sleeve shows the complete published square cover. The CSS vinyl sits behind it and spins during playback. Keep titles and controls outside the artwork.
- **Keep the layout quiet.** Instrument Serif handles display type and Inter handles controls and supporting text. Cream, dark brown and blue frame the more colorful covers. Use the existing CSS variables and respect reduced motion.
- **Browsing and playback share one player.** Arrow keys, side covers, dots and swipes change the selection. Changing records during playback starts the selected episode. When paused, browsing leaves the loaded episode in the player.
- **Each episode has a stable identity.** The RSS GUID connects catalog entries, shared links and saved playback positions. Changing a title or cover should never require a new ID.

## Where to make changes

| Task | Files and entry points |
| --- | --- |
| Change navigation, metadata, footer or page structure | [public/index.html](public/index.html) |
| Edit the shelf, collection, player, dialogs or sharing | [public/app.js](public/app.js) · `position()`, `renderCollection()`, `play()`, `notes()`, `deepLink()` |
| Adjust layout, breakpoints, animation or vinyl styling | [public/style.css](public/style.css) and [public/art.css](public/art.css) |
| Update logos, covers, fonts or icons | [public/img](public/img/), [public/fonts](public/fonts/) and [public/icons.js](public/icons.js) |
| Edit episode copy, artwork paths and listening links | [public/catalog.js](public/catalog.js) |
| Change how live episodes and saved entries combine | [public/episodes.js](public/episodes.js) · `mergeFeed()` |
| Parse RSS or change the API and cache | [src/feed.js](src/feed.js) and [src/worker.js](src/worker.js) |
| Change asset headers or the Worker target | [public/_headers](public/_headers) and [wrangler.jsonc](wrangler.jsonc) |
| Add regression tests | [test/feed.test.js](test/feed.test.js) |

## How episodes reach the shelf

1. The browser immediately renders seven bundled entries, newest first. Six local JPEGs cover all seven releases because Bhavya and The Update both use the show artwork.
2. Once per page load, `refresh()` requests `GET /api/episodes`. The Worker reads the [show RSS feed](https://anchor.fm/s/4b976120/podcast/rss), skips duplicate GUIDs and invalid entries, and caches successful responses for 15 minutes.
3. The browser merges by GUID. It keeps curated titles, descriptions, guest names and links while refreshing audio URLs, durations, published numbering and artwork. New episodes use the feed title and show-level listening links. A saved episode stays visible even if it disappears from the feed.
4. A late response is ignored once the listener has interacted, opened a dialog or loaded a track. This keeps the shelf from moving underneath them. Refresh the page and let it settle to see new releases.

The app uses `#episode=<encoded GUID>` to open liner notes directly. It saves grid/list preference under `adw:view` and playback seconds under `adw:<GUID>` in browser local storage. Playback and browsing still work if storage is unavailable.

## Publish or edit an episode

Publishing to the podcast feed is enough for automatic discovery. To give an episode custom copy or keep it visible during feed outages, add a bundled entry.

1. Copy the episode’s exact `id`, `name`, `date`, `audio`, `seconds`, `season`, `number` and `coverSource` from the API. Use an existing catalog entry as a template and keep the array newest first.
2. Fill in `guest`, `title`, `topic`, `description` and the episode’s Apple Podcasts URL in `apple`. Use the published numbering. An unnumbered release uses `number: null` and displays its release year.
3. Save the published image as a 1200 × 1200 JPEG in [public/img/episodes](public/img/episodes/). Set `cover` to its browser path, such as `/img/episodes/shivam-dewan.jpg`. Reuse `/img/episodes/show.jpg` for the show cover.
4. Keep the original CDN URL in `coverSource`. Matching URLs use local images. A new URL loads from the approved CDN. If an image fails, the browser falls back to the bundled show cover.

If the artwork host changes, update both `artwork()` in `src/feed.js` and `img-src` in `public/_headers`. If the feed moves, update its URL in `src/feed.js` and the alternate RSS link in `public/index.html`.

## Check a change

```sh
npm run check
```

This runs `npm test` (Node tests and a syntax check of `public/app.js`) followed by a Wrangler deployment dry run. The tests use sample RSS and a mocked upstream request. They cover parsing, merging, artwork, numbering, routing and caching. They cannot confirm live audio or visual behavior.

For a browser check, try the following on desktop and a phone.

- Move between the first and last records. Open the center sleeve, copy its link and open the link in another tab. Check the artwork and episode label match.
- Start playback, seek, change speed and pause. Reload and play the same episode to check resume. Switch between grid and list and confirm the preference survives a reload.
- Try keyboard navigation, horizontal swipes and reduced motion. Confirm that the seek slider and open dialogs keep their own keyboard controls.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The shelf loads but new episodes are missing | Check the API response. A `503` and `[]` mean the Worker could not refresh the feed. Check Wrangler logs for DNS, timeout or parsing errors. The bundled catalog still renders. For a successful response, allow for the cache and reload before interacting. |
| An episode shows the show logo | Compare the API’s `coverSource` with the catalog, then check the local filename and the image policy. The feed may intentionally supply the show cover. |
| The player says “Stream unavailable” | Check the episode’s HTTPS audio URL separately from the feed. Try Retry or the Apple Podcasts and Spotify links. |
| A local edit does not appear | If Wrangler reports the asset watcher is disabled, restart the dev server and reload the page. |

## Deploy to Cloudflare Workers

The target is `a-discourse-with`. Wrangler serves `public/` as static assets and uses `src/worker.js` for the API. The project defines no custom domain or route. Verify the Cloudflare account and Worker name before publishing.

Run `npm run check` first. For a release, authenticate with `npx wrangler login` if needed, then run `npm run deploy`. This command publishes the site. For Git-based deployment, use the project root, keep `package-lock.json`, install with `npm ci`, test with `npm test` and deploy with `npm run deploy`.

After deployment, check the public homepage and `/api/episodes` separately. Confirm that a recent episode appears, its shared link opens and the audio plays.
