/* ============================================================
   PLAYLIST — change this to your own YouTube playlist.
   Paste the full link or just the id after "list=".
   Nothing is downloaded or hosted here: sound comes from YouTube's embedded
   player, controlled with the official YouTube IFrame Player API.
   ============================================================ */
const PLAYLIST = "https://youtube.com/playlist?list=PLNyB1o8n4eSY&si=gd5KE139rJRl3n2W";
const playlistId = (String(PLAYLIST).match(/[?&]list=([\w-]+)/) || [, PLAYLIST])[1];

const $ = id => document.getElementById(id);
const seek = $("seek"), stage = $("stage"), playBtn = $("play");
let ytPlayer = null, ytReady = false, ytPlaying = false, ytBroken = false, lastVideo = null, errors = 0, seeking = false;
const ICON_PLAY  = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';

/* ---------- Radio sound effects (Web Audio): static between stations and button clicks ---------- */
let ctx, noiseBuf;
function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);   // white noise with random vinyl-like pops
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 1 : 0.35);
  }
  if (ctx.state === "suspended") ctx.resume();
}
function staticBurst() {
  if (!ctx) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2200; f.Q.value = 0.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.25 * (+$("vol").value / 100) + 0.02, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
  src.connect(f).connect(g).connect(ctx.destination); src.start();
}
function clickSound(down) {   // a sharp "tick" plus a low "thunk"
  wake();
  const t0 = ctx.currentTime, vol = down ? 0.5 : 0.25;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = down ? 2500 : 3500;
  const g1 = ctx.createGain(); g1.gain.setValueAtTime(vol, t0); g1.gain.exponentialRampToValueAtTime(0.001, t0 + 0.025);
  n.connect(hp).connect(g1).connect(ctx.destination); n.start(t0, Math.random() * 0.3, 0.03);
  const o = ctx.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(down ? 190 : 260, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.07);
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(vol * 0.9, t0); g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
  o.connect(g2).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.1);
}

/* ---------- YouTube IFrame Player API ---------- */
function yt(func, args) { return (ytPlayer && ytReady && ytPlayer[func]) ? ytPlayer[func](...(args || [])) : undefined; }
function message(title, artist) { $("title").textContent = title; $("artist").textContent = artist; }
function setUI(on) {   // radio glow + play/pause icon
  ytPlaying = on;
  $("radio").classList.toggle("on", on);
  playBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
  playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
}
function showInfo() {   // song title and channel on the dial; sweep the needle when the song changes
  const d = yt("getVideoData") || {};
  if (d.title) message(d.title, d.author || "");
  if (d.video_id && d.video_id !== lastVideo) { lastVideo = d.video_id; tuneNeedle(); showTime(0, 0); seek.value = 0; }
}
function apiFailed() {
  if (ytBroken) return; ytBroken = true;
  message("YouTube unavailable", "Host this page on your own site");
}
window.onYouTubeIframeAPIReady = () => {
  ytPlayer = new YT.Player("ytplayer", {
    width: "100%", height: "100%",
    playerVars: { listType: "playlist", list: playlistId, controls: 0, rel: 0, playsinline: 1 },
    events: {
      onReady: () => { ytReady = true; yt("setVolume", [+$("vol").value]); yt("setShuffle", [true]); },
      onStateChange: e => {
        if (e.data === 1) { errors = 0; setUI(true); }
        else if (e.data === 2) setUI(false);
        if (e.data === 1 || e.data === 3) showInfo();
      },
      onError: () => {   // unplayable video: skip it, give up after a few in a row
        if (++errors < 10) yt("nextVideo"); else message("Playlist unavailable", "Check the playlist link");
      }
    }
  });
};
(function loadApi() {
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api"; s.onerror = apiFailed;
  document.head.appendChild(s);
  setTimeout(() => { if (!ytReady) apiFailed(); }, 8000);
})();

/* ---------- Controls ---------- */
function togglePlay() { wake(); if (ytReady) yt(ytPlaying ? "pauseVideo" : "playVideo"); }
function next() { wake(); if (ytReady) { staticBurst(); yt("nextVideo"); } }   // shuffle is on, so this picks another song
function prev() { wake(); if (ytReady) { staticBurst(); yt("previousVideo"); } }
$("play").onclick = togglePlay; $("next").onclick = next; $("prev").onclick = prev;
$("vol").addEventListener("input", e => { yt("setVolume", [+e.target.value]); stage.style.setProperty("--v", e.target.value); });

/* ---------- Tuning needle: sweeps across the dial and settles on a new "station" ---------- */
function tuneNeedle() {
  const n = $("needle"), end = Math.random();
  [Math.random(), Math.random(), end].forEach((p, i) => setTimeout(() => {
    n.style.transitionDuration = i === 2 ? ".7s" : ".28s";
    n.style.setProperty("--n", p);
  }, i * 300));
}

/* ---------- Timestamp slider ---------- */
const fmt = s => (isFinite(s) && s >= 0) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";
function showTime(cur, dur) {
  const ok = dur > 0 && isFinite(dur);
  stage.style.setProperty("--p", ok ? Math.min(1, cur / dur) : 0);
  $("tcur").textContent = fmt(cur);
  $("tdur").textContent = ok ? fmt(dur) : "--:--";
}
setInterval(() => {
  if (seeking) return;
  const c = yt("getCurrentTime") || 0, d = yt("getDuration") || 0;
  showTime(c, d); seek.value = d > 0 ? Math.round(Math.min(1, c / d) * 1000) : 0;
}, 250);
seek.addEventListener("input", () => {   // dragging: preview
  seeking = true;
  const d = yt("getDuration") || 0; showTime(seek.value / 1000 * d, d);
});
seek.addEventListener("change", () => {  // released: jump there
  const d = yt("getDuration") || 0;
  if (d > 0) yt("seekTo", [seek.value / 1000 * d, true]);
  seeking = false;
});
["pointerup", "pointercancel", "keyup"].forEach(ev => seek.addEventListener(ev, () => setTimeout(() => { seeking = false; }, 80)));

/* ---------- Button feel: click sounds and keyboard press effect ---------- */
document.querySelectorAll(".btn").forEach(b => {
  b.addEventListener("pointerdown", () => clickSound(true));
  b.addEventListener("pointerup",   () => clickSound(false));
  b.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { b.classList.add("down"); if (!e.repeat) clickSound(true); } });
  b.addEventListener("keyup",   e => { if (e.key === " " || e.key === "Enter") { b.classList.remove("down"); clickSound(false); } });
});
