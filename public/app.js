import { catalog, apple, spotify, platforms, showCover } from "./catalog.js";
import { ico } from "./icons.js";
import { mergeFeed, time } from "./episodes.js";

const $ = (q) => document.querySelector(q);
const rack = $("#rack"),
  audio = $("#audio"),
  bar = $("#bar"),
  dialog = $("#dialog");
const escape = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const date = (e) =>
  new Date(e.date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const duration = (e) => (e.seconds ? time(e.seconds) : "Podcast");
const wrap = (i) => (i + episodes.length) % episodes.length;
const storage = {
  get(key) {
    try {
      return localStorage.getItem("adw:" + key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem("adw:" + key, value);
    } catch {}
  },
};
const rates = [1, 1.25, 1.5, 1.75, 2, 0.75];
const baseTitle = document.title;
const savedSpeed = Number(storage.get("speed"));
let episodes = catalog,
  current = 0,
  active = null,
  error = false,
  buffering = false,
  interacted = false,
  lastFocus = null;
let speed = rates.includes(savedSpeed) ? savedSpeed : 1,
  lastSave = -1;

function announce(message) {
  const region = $("#announce");
  if (!region) return;
  region.textContent = "";
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}

function badges(appleUrl = apple) {
  return `<div class="badges">
    ${platforms
      .map((p) => {
        const href = p.id === "apple" ? appleUrl : p.url;
        const note = p.note ? `<small>${escape(p.note)}</small>` : "";
        return `<a class="platform-tile" href="${escape(href)}" target="_blank" rel="noopener"><img src="${escape(p.icon)}" alt="" width="24" height="24"><span>${escape(p.name)}</span>${note}</a>`;
      })
      .join("")}
    </div>`;
}
document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (
      img instanceof HTMLImageElement &&
      img.matches(".cover img") &&
      img.getAttribute("src") !== showCover
    ) {
      img.src = showCover;
    }
  },
  true,
);

function cover(e, lazy = false, priority = false) {
  const attrs =
    (lazy ? ' loading="lazy"' : "") +
    (priority ? ' fetchpriority="high"' : "");
  return `<span aria-hidden="true" class="cover">
    <img src="${escape(e.cover || showCover)}" alt="" width="1200" height="1200" draggable="false" decoding="async"${attrs}>
  </span>`;
}
function button(i, label = false) {
  return `<button class="${label ? "cta" : "round"}" data-play="${i}" aria-label="Play ${escape(episodes[i].guest)}">${ico("play")}${label ? "Play episode" : ""}</button>`;
}

function renderCollection() {
  $("#catalog").innerHTML =
    episodes
      .map(
        (e, i) => `
    <article data-ep-id="${escape(e.id)}">
      <button class="art" data-notes="${i}" aria-label="Liner notes for ${escape(e.guest)}">${cover(e, true)}</button>
      <button class="summary" data-notes="${i}">
        <span class="who">${escape(e.guest)}</span>
        <span class="subject">${escape(e.title)}</span>
        <span class="meta">${date(e)} &nbsp; · &nbsp; ${duration(e)}</span>
      </button>
      <span class="topic">${escape(e.topic)}</span>
      <time>${date(e)}</time>
      ${button(i)}
    </article>`,
      )
      .join("");
}

function chooseView(view) {
  $("#catalog").className = view;
  document
    .querySelectorAll("[data-view]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  storage.set("view", view);
}

// Keep sleeve nodes mounted during transitions, including the wrap from first to last.
function renderShelf() {
  rack.querySelectorAll(".record").forEach((n) => n.remove());
  episodes.forEach((e, i) => {
    const record = document.createElement("button");
    record.className = "record";
    record.dataset.record = i;
    record.innerHTML = cover(e, false, i === current);
    rack.append(record);
  });
  $("#steps").innerHTML = episodes
    .map(
      (e, i) =>
        `<button data-select="${i}" aria-label="Select ${escape(e.guest)}"></button>`,
    )
    .join("");
  position();
}
function position() {
  const e = episodes[current];
  rack.querySelectorAll(".record").forEach((b, i) => {
    let offset = wrap(i - current);
    if (offset > episodes.length / 2) offset -= episodes.length;
    b.dataset.pos = Math.max(-2, Math.min(2, offset));
    b.inert = Math.abs(offset) > 1;
    b.setAttribute(
      "aria-label",
      (offset ? "Select " : "Liner notes for ") + episodes[i].guest,
    );
  });
  document
    .querySelectorAll("[data-select]")
    .forEach((b, i) => b.setAttribute("aria-pressed", i === current));
  const meter =
    '<span class="levels">' +
    Array.from({ length: 13 }, () => "<i></i>").join("") +
    "</span>";
  $("#track").innerHTML =
    `<div class="eyebrow"><span>${date(e)} &nbsp; / &nbsp; ${escape(e.topic)}</span>
    <strong>${meter} Playing ${meter}</strong></div>
    <h2>${escape(e.guest)}</h2>
    <div class="details"><span>${escape(e.title)}</span><span>·</span><span>${duration(e)}</span></div>`;
  pressVinyl(e);
  tintShelf(e.cover || showCover);
  updateControls();
}

const pressings = [
  { base: "#080808", mid: "#373635", shine: "#595956", label: "#d7dd33", angle: "0deg", track: "10%" },
  { base: "#120c09", mid: "#3d3129", shine: "#635145", label: "#d9b566", angle: "38deg", track: "8.8%" },
  { base: "#080c14", mid: "#28344a", shine: "#475a7d", label: "#8ba1d6", angle: "76deg", track: "11.4%" },
  { base: "#14090b", mid: "#3f2428", shine: "#663c42", label: "#d67b5e", angle: "115deg", track: "9.4%" },
  { base: "#0a0e0a", mid: "#2d382d", shine: "#4e5e4d", label: "#a6bd84", angle: "152deg", track: "12.2%" },
  { base: "#0f0f10", mid: "#38383c", shine: "#5e5e64", label: "#dfd4be", angle: "204deg", track: "10.6%" },
  { base: "#120e08", mid: "#3b3022", shine: "#614e38", label: "#d9964e", angle: "268deg", track: "9.1%" },
];
function pressVinyl(e) {
  const disc = $("#disc");
  if (!disc) return;
  let hash = 0;
  for (let i = 0; i < e.id.length; i++) hash = (hash * 31 + e.id.charCodeAt(i)) >>> 0;
  const p = pressings[hash % pressings.length];
  disc.style.setProperty("--vinyl-base", p.base);
  disc.style.setProperty("--vinyl-mid", p.mid);
  disc.style.setProperty("--vinyl-shine", p.shine);
  disc.style.setProperty("--vinyl-label", p.label);
  disc.style.setProperty("--vinyl-angle", p.angle);
  disc.style.setProperty("--vinyl-track", p.track);
}

const tintCache = new Map();
function tintShelf(src) {
  const apply = (rgb) =>
    rack.style.setProperty("--glow", `rgba(${rgb}, 0.24)`);
  if (new URL(src, location.href).origin !== location.origin) {
    rack.style.removeProperty("--glow");
    return;
  }
  if (tintCache.has(src)) {
    apply(tintCache.get(src));
    return;
  }
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 4, 4);
      const data = ctx.getImageData(0, 0, 4, 4).data;
      let r = 0,
        g = 0,
        b = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
      }
      const n = data.length / 4;
      const rgb = `${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)}`;
      tintCache.set(src, rgb);
      apply(rgb);
    } catch {
      rack.style.removeProperty("--glow");
    }
  };
  img.onerror = () => rack.style.removeProperty("--glow");
  img.src = src;
}
let browseTimer = 0,
  revealTimer = 0;
function browse(i) {
  const next = wrap(i);
  if (next === current && !browseTimer) return;
  const keepPlaying = !audio.paused && !error;
  clearTimeout(browseTimer);
  clearTimeout(revealTimer);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    current = next;
    position();
    if (keepPlaying) play(current);
    return;
  }
  rack.classList.add("tucking");
  browseTimer = setTimeout(() => {
    browseTimer = 0;
    current = next;
    position();
    if (keepPlaying) play(current);
    revealTimer = setTimeout(() => {
      revealTimer = 0;
      rack.classList.remove("tucking");
    }, 430);
  }, 200);
}
function updateControls() {
  const on = !audio.paused && !error;
  const playing = on && active === episodes[current];
  document.body.classList.toggle("playing", playing);
  document.title = on && active ? `▶ ${active.guest} — ${baseTitle}` : baseTitle;
  bar.classList.toggle("loading", buffering && !error);
  bar.setAttribute("aria-busy", String(buffering && !error));
  document.querySelectorAll('[data-play],[data-action="play"]').forEach((b) => {
    const e = b.hasAttribute("data-play")
      ? episodes[+b.dataset.play]
      : b.closest("#bar")
        ? active
        : episodes[current];
    if (!e) return;
    const pause = on && active === e;
    const loading = buffering && active === e && !error;
    const label = pause ? "Pause" : "Play";
    b.setAttribute("aria-label", label + " " + e.guest);
    if (b.id !== "disc")
      b.innerHTML =
        ico(pause ? "pause" : "play", b.matches(".primary") ? 26 : 20) +
        (b.matches(".cta") ? label + " episode" : "");
    b.classList.toggle("live", pause);
    b.classList.toggle("loading", loading);
  });
  document.querySelectorAll("#catalog article[data-ep-id]").forEach((card) => {
    const isCurrent = active && card.dataset.epId === active.id;
    card.classList.toggle("is-active", Boolean(isCurrent));
  });
  if ("mediaSession" in navigator)
    navigator.mediaSession.playbackState = on
      ? "playing"
      : active
        ? "paused"
        : "none";
}
function saveTime() {
  if (active && Number.isFinite(audio.currentTime) && audio.readyState) {
    const t =
      audio.ended || audio.duration - audio.currentTime < 5
        ? 0
        : Math.floor(audio.currentTime);
    storage.set(active.id, t);
  }
}
function drawPlayer() {
  bar.hidden = false;
  document.body.classList.add("with-player");
  bar.innerHTML = `<div class="player wrap">
    <div class="player-controls">
      <button class="skip-btn" data-action="back15" aria-label="Skip back 15 seconds">${ico("back15", 19)}</button>
      <button class="round" data-action="play"></button>
      <button class="skip-btn" data-action="fwd15" aria-label="Skip forward 15 seconds">${ico("fwd15", 19)}</button>
    </div>
    <img class="mini-cover" src="${escape(active.cover || showCover)}" alt="">
    <button data-notes="${episodes.indexOf(active)}" class="now">${escape(active.guest)}</button>
    <div class="timeline"><span id="elapsed">0:00</span>
      <input type="range" aria-label="Seek" step="1" min="0" value="0" max="${active.seconds || 1}">
      <span id="total">${duration(active)}</span>
    </div>
    <button class="speed" data-action="speed" aria-label="Playback speed">${speed}×</button>
    <button data-action="stop" aria-label="Close player">${ico("close")}</button>
  </div>`;
  $(".timeline input").oninput = (event) => {
    if (audio.readyState) audio.currentTime = +event.target.value;
    progress();
  };
  updateControls();
}
function progress() {
  const range = $(".timeline input");
  if (!range || !active) return;
  const d = Number.isFinite(audio.duration) ? audio.duration : active.seconds;
  range.max = d || 1;
  range.value = audio.currentTime;
  range.style.setProperty("--pos", (audio.currentTime / (d || 1)) * 100 + "%");
  $("#elapsed").textContent = time(audio.currentTime);
  $("#total").textContent = time(d);
  const bucket = Math.floor(audio.currentTime / 5);
  if (bucket !== lastSave) {
    saveTime();
    lastSave = bucket;
  }
}
function showError() {
  if (!active || error) return;
  error = true;
  buffering = false;
  bar.innerHTML = `<div class="player wrap fallback"><span role="status">Stream unavailable</span>
    <button data-action="retry">Retry</button><a href="${escape(active.apple)}" target="_blank" rel="noopener">Apple Podcasts</a>
    <a href="${spotify}" target="_blank" rel="noopener">Spotify</a>
    <button data-action="stop" aria-label="Close player">${ico("close")}</button></div>`;
  document.body.classList.remove("playing");
  updateControls();
}
function seekBy(delta) {
  if (!active || !audio.readyState) return;
  const max = Number.isFinite(audio.duration) ? audio.duration : active.seconds || 0;
  audio.currentTime = Math.max(0, Math.min(max, audio.currentTime + delta));
  progress();
}
async function play(i) {
  const e = episodes[i];
  if (current !== i) {
    current = i;
    position();
  }
  if (active === e && !audio.paused && !error) {
    audio.pause();
    return;
  }
  if (active !== e || error) {
    saveTime();
    active = e;
    lastSave = -1;
    error = false;
    buffering = true;
    const resume = Number(storage.get(e.id));
    audio.src = e.audio;
    audio.onloadedmetadata = () => {
      if (resume > 1 && resume < audio.duration - 5) audio.currentTime = resume;
      audio.playbackRate = speed;
      progress();
    };
    drawPlayer();
    if ("mediaSession" in navigator && "MediaMetadata" in window) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: e.title,
        artist: e.guest,
        album: "A Discourse With",
        artwork: [
          {
            src: new URL(e.cover || showCover, location.href).href,
          },
        ],
      });
    }
  }
  try {
    buffering = true;
    updateControls();
    await audio.play();
  } catch (err) {
    buffering = false;
    if (err.name !== "AbortError" && e === active) showError();
    else updateControls();
  }
}
function stop() {
  saveTime();
  active = null;
  buffering = false;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  bar.hidden = true;
  bar.replaceChildren();
  document.body.classList.remove("with-player");
  updateControls();
}
audio.onwaiting = () => {
  buffering = true;
  updateControls();
};
audio.oncanplay = audio.onplaying = () => {
  buffering = false;
  updateControls();
};
audio.onplay = updateControls;
audio.onpause = () => {
  buffering = false;
  saveTime();
  updateControls();
};
audio.ontimeupdate = progress;
audio.onerror = showError;
audio.onended = () => {
  buffering = false;
  saveTime();
  updateControls();
};
window.addEventListener("pagehide", saveTime);
if ("mediaSession" in navigator) {
  for (const [action, step] of [
    ["nexttrack", 1],
    ["previoustrack", -1],
  ]) {
    try {
      navigator.mediaSession.setActionHandler(action, () =>
        play(wrap(episodes.indexOf(active) + step)),
      );
    } catch {}
  }
  for (const [action, delta] of [
    ["seekbackward", -15],
    ["seekforward", 15],
  ]) {
    try {
      navigator.mediaSession.setActionHandler(action, (details) =>
        seekBy(
          details?.seekOffset
            ? Math.sign(delta) * details.seekOffset
            : delta,
        ),
      );
    } catch {}
  }
  try {
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (active && audio.readyState && Number.isFinite(details.seekTime)) {
        audio.currentTime = details.seekTime;
        progress();
      }
    });
  } catch {}
}

function modal(content, wide = false) {
  if (!dialog.open && document.activeElement instanceof HTMLElement)
    lastFocus = document.activeElement;
  dialog.classList.toggle("wide", wide);
  $("#panel").innerHTML =
    `<button data-action="close" class="close" aria-label="Close">${ico("close")}</button>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  updateControls();
}
function notes(i) {
  const e = episodes[i];
  const body = escape(e.description).replace(/\n\n+/g, "</p><p>");
  modal(
    `<div class="note-art">${cover(e)}</div><div class="note-body">
      <div class="eyebrow">${date(e)} &nbsp; / &nbsp; ${escape(e.topic)} &nbsp; / &nbsp; ${duration(e)}</div>
      <h2 id="dialog-title">${escape(e.title)}</h2>
      <div class="byline">${escape(e.guest)} &nbsp; · &nbsp; ${date(e)}</div>
      <p>${body}</p>
      <div class="actions">${button(i, true)}<button data-share="${i}">${ico("link", 18)} Copy link</button></div>
    </div>
    <div class="note-listen">
      <div class="listen-label">Listen on</div>
      ${badges(e.apple)}
    </div>`,
    true,
  );
}
function openInfo(action) {
  const logo = '<img class="logo" src="/img/logo.svg" alt="A Discourse With">';
  const heading = '<h2 id="dialog-title">';
  const info = {
    about:
      heading +
      'About the show</h2><p>In this podcast, Asit Khanda - your friendly Internet Human hosts over people with a purely no-agenda talk, taking the conversation wherever it flows</p><div class="actions"><button class="cta" data-copy-email="sayhi@adiscoursewith.com">' +
      ico("copy", 18) +
      " sayhi@adiscoursewith.com</button></div>",
    listen:
      '<img src="/img/symbol.svg" class="mark" alt="">' +
      heading +
      "Listen on</h2><p>Follow A Discourse With on your favourite podcast app.</p>",
    menu: heading + "Menu</h2>",
  };
  const extra =
    action === "menu"
      ? `<a class="about-link" href="#episodes" data-action="close"><span>Episodes</span>${ico("arrowRight", 18)}</a>` +
        `<button class="about-link" data-action="about"><span>About the show</span>${ico("arrowRight", 18)}</button>`
      : action === "about"
        ? ""
        : badges();
  modal(info[action] + extra);
}
document.addEventListener("click", async (event) => {
  interacted = true;
  if (event.target === dialog) {
    dialog.close();
    return;
  }
  const b = event.target.closest("button,a[data-action]");
  if (!b) return;
  const d = b.dataset;
  if (d.play != null) {
    if (dialog.open) dialog.close();
    play(+d.play);
  }
  if (d.notes != null) notes(+d.notes);
  if (d.view) chooseView(d.view);
  if (d.select != null) browse(+d.select);
  if (performance.now() < ignoreClickUntil && rack.contains(b)) return;
  if (d.record != null) {
    if (+d.record === current) notes(current);
    else browse(+d.record);
  }
  if (d.copyEmail) {
    try {
      await navigator.clipboard.writeText(d.copyEmail);
      b.textContent = "Email copied";
      announce("Email address copied to clipboard");
    } catch {
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = d.copyEmail;
      b.replaceWith(input);
      input.select();
    }
  }
  if (d.share != null) {
    const shareUrl =
      location.origin + "/episode/" + encodeURIComponent(episodes[+d.share].id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      b.textContent = "Link copied";
      announce("Episode link copied to clipboard");
    } catch {
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = shareUrl;
      b.replaceWith(input);
      input.select();
    }
  }
  switch (d.action) {
    case "play":
      play(b.closest("#bar") ? episodes.indexOf(active) : current);
      break;
    case "retry":
      play(episodes.indexOf(active));
      break;
    case "stop":
      stop();
      break;
    case "prev":
      browse(current - 1);
      break;
    case "next":
      browse(current + 1);
      break;
    case "about":
    case "listen":
    case "menu":
      openInfo(d.action);
      break;
    case "close":
      dialog.close();
      break;
    case "back15":
      seekBy(-15);
      break;
    case "fwd15":
      seekBy(15);
      break;
    case "speed": {
      speed = rates[(rates.indexOf(speed) + 1) % rates.length];
      audio.playbackRate = speed;
      b.textContent = speed + "×";
      storage.set("speed", speed);
      break;
    }
  }
});
document.addEventListener("keydown", (event) => {
  if (
    dialog.open ||
    event.target.matches("input") ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    interacted = true;
    browse(current + (event.key === "ArrowLeft" ? -1 : 1));
  }
  if (
    event.code === "Space" &&
    !event.repeat &&
    (!event.target.closest("button,a") ||
      event.target.closest(".transport,#rack,#steps"))
  ) {
    event.preventDefault();
    interacted = true;
    play(current);
  }
});
let pointer,
  ignoreClickUntil = 0;
rack.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
});
rack.addEventListener("pointercancel", () => {
  pointer = null;
});
window.addEventListener("pointerup", (event) => {
  if (pointer?.id !== event.pointerId) return;
  const x = pointer.x - event.clientX,
    y = pointer.y - event.clientY;
  pointer = null;
  if (Math.abs(x) > 42 && Math.abs(x) > Math.abs(y) * 1.2) {
    interacted = true;
    ignoreClickUntil = performance.now() + 350;
    browse(current + Math.sign(x));
  }
});
function deepLink() {
  let id = null;
  if (location.pathname.startsWith("/episode/")) {
    id = decodeURIComponent(location.pathname.slice("/episode/".length));
  } else if (location.hash.startsWith("#episode=")) {
    id = new URLSearchParams(location.hash.slice(1)).get("episode");
  }
  if (!id) return;
  const i = episodes.findIndex((e) => e.id === id);
  if (i >= 0) {
    current = i;
    position();
    notes(i);
  }
}
dialog.addEventListener("close", () => {
  if (
    location.pathname.startsWith("/episode/") ||
    location.hash.startsWith("#episode=")
  )
    history.replaceState(null, "", "/" + location.search);
  if (lastFocus?.isConnected) lastFocus.focus();
  lastFocus = null;
});
window.addEventListener("hashchange", deepLink);
document
  .querySelectorAll("[data-icon]")
  .forEach(
    (n) =>
      (n.innerHTML = ico(
        n.dataset.icon,
        n.dataset.icon === "phones" ? 18 : 23,
      )),
  );
chooseView(storage.get("view") === "list" ? "list" : "grid");
renderCollection();
renderShelf();
deepLink();

// Show the bundled catalog immediately. Keep the selected record stable during playback.
async function refresh() {
  try {
    const response = await fetch("/api/episodes");
    if (!response.ok) return;
    const items = await response.json();
    const deepLinked =
      location.pathname.startsWith("/episode/") ||
      location.hash.startsWith("#episode=");
    if (
      !Array.isArray(items) ||
      !items.length ||
      interacted ||
      (dialog.open && !deepLinked) ||
      active
    )
      return;
    const next = mergeFeed(items);
    if (
      next.length === episodes.length &&
      next.every(
        (e, i) =>
          e.audio === episodes[i].audio &&
          e.seconds === episodes[i].seconds &&
          e.cover === episodes[i].cover &&
          e.season === episodes[i].season &&
          e.number === episodes[i].number,
      )
    )
      return;
    episodes = next;
    renderCollection();
    renderShelf();
    deepLink();
  } catch {
    /* The baked-in records remain playable. */
  }
}
refresh();
