// Sends selected video frames to the server (about 3 a second, skipping ones that barely changed).
const $ = (id) => document.getElementById(id);
const video = $('video');
const MAX_WIDTH = 1600;
const INTERVAL_MS = 333;
const IDLE_RESEND_MS = 3000;

let stream = null;
let grabber = null;
let running = false;
let miniVideo = null;
let miniStatus = null;
const source = $('source');
const cropKey = () => source.value === 'camera' ? 'capture-crop' : 'capture-crop-' + source.value;
let crop = null;
let session = null;
let recording = null;
let lastSent = null;
let lastSentAt = 0;
let sent = 0;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const status = (text) => {
  $('status').textContent = text;
  if (miniStatus) miniStatus.textContent = text;
};

// Timers in a background tab slow to one a second or less; a worker's don't, so frames keep going while you're in
// another tab.
const ticker = new Worker(URL.createObjectURL(new Blob(['let t; onmessage = (e) => { clearTimeout(t); t = setTimeout(() => postMessage(0), e.data); };'])));
const sleep = (ms, signal) => new Promise((resolve) => {
  signal.addEventListener('abort', resolve, { once: true });
  ticker.onmessage = () => {
    signal.removeEventListener('abort', resolve);
    resolve();
  };
  ticker.postMessage(ms);
});

if (!window.isSecureContext) {
  const flags = navigator.userAgent.includes('Edg/') ? 'edge://flags/#unsafely-treat-insecure-origin-as-secure' : 'chrome://flags/#unsafely-treat-insecure-origin-as-secure';
  $('secure').hidden = false;
  $('secure').innerHTML = `The browser only allows the camera on secure pages. One-time fix on this computer:
    open <code>${flags}</code>, add <code>${esc(location.origin)}</code>, set it to Enabled, relaunch the browser and reload this page.`;
}

async function listCameras() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const live = source.value === 'camera' && stream?.getVideoTracks()[0];
  const saved = (live?.readyState === 'live' && live.getSettings().deviceId) || localStorage.getItem('capture-camera');
  $('camera').innerHTML = devices.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === saved ? 'selected' : ''}>${esc(d.label || `Camera ${i + 1}`)}</option>`).join('');
}

// A silent tab's mini preview stops working once you switch tabs (Arc); one playing sound keeps going. So the camera
// video carries a faint 40 Hz hum: too low and quiet to hear, but enough for the browser to count the tab as audible.
// Starting it needs a click.
let hum = null;
const feed = () => (hum ? new MediaStream([...stream.getVideoTracks(), hum.track]) : stream);
function startHum() {
  if (!stream) return;
  if (hum) return hum.ctx.resume();
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  osc.frequency.value = 40;
  const gain = ctx.createGain();
  gain.gain.value = 0.002;
  const out = ctx.createMediaStreamDestination();
  osc.connect(gain).connect(out);
  osc.start();
  hum = { ctx, track: out.stream.getAudioTracks()[0] };
  video.srcObject = feed();
  video.muted = false;
  video.play().catch(() => {});
  $('hum').hidden = true;
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (running && !hum) startHum(); });

async function getSource(kind) {
  if (kind === 'window') {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Window sharing needs a supported browser on localhost or HTTPS.');
    return navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'window' }, audio: false, monitorTypeSurfaces: 'exclude', surfaceSwitching: 'exclude',
    });
  }
  const deviceId = $('camera').value || localStorage.getItem('capture-camera');
  return navigator.mediaDevices.getUserMedia({
    video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
}

// The cropped frame, at most MAX_WIDTH wide. Taken from the camera track itself when the browser can (a hidden tab's
// video element may stop updating), else from the video.
async function grab() {
  const frame = await grabber?.grabFrame().catch(() => null);
  const src = frame ?? video;
  const vw = frame?.width ?? video.videoWidth;
  const vh = frame?.height ?? video.videoHeight;
  if (!vw) return null;
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sw = c.w * vw;
  const sh = c.h * vh;
  const scale = Math.min(1, MAX_WIDTH / sw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext('2d').drawImage(src, c.x * vw, c.y * vh, sw, sh, 0, 0, canvas.width, canvas.height);
  frame?.close();
  return canvas;
}

// Small grayscale thumbnail, to skip frames where nothing changed.
function thumb(canvas) {
  const t = document.createElement('canvas');
  t.width = 64;
  t.height = 36;
  const ctx = t.getContext('2d');
  ctx.drawImage(canvas, 0, 0, 64, 36);
  const d = ctx.getImageData(0, 0, 64, 36).data;
  const out = new Uint8Array(64 * 36);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
  return out;
}

const changed = (a, b) => {
  if (!a || !b) return true;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length > 2;
};

function show(res) {
  if (res.lines) $('lines').innerHTML = res.lines.map((l) => `<li>${esc(l)}</li>`).join('') || '<li>(no text)</li>';
  if (res.notes) $('notes').innerHTML = res.notes.map((n) => `<li>${esc(n.text)}${n.final ? '' : ' <span class="muted">…</span>'}</li>`).join('') || '<li class="muted">None yet</li>';
}

async function loop(signal) {
  const endpoint = recording ? '/api/capture/demo-frame' : '/api/capture/frame';
  while (!signal.aborted) {
    const started = performance.now();
    const canvas = await grab();
    if (signal.aborted) return;
    if (canvas) {
      const small = thumb(canvas);
      if (changed(small, lastSent) || Date.now() - lastSentAt > IDLE_RESEND_MS) {
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
        try {
          if (signal.aborted) return;
          const response = await fetch(endpoint, { method: 'POST', signal, headers: { 'content-type': 'image/jpeg' }, body: blob });
          if (response.status === 403) return stop('Recording playback requires the demo server.');
          if (!response.ok) throw new Error('Frame rejected');
          const res = await response.json();
          if (signal.aborted) return;
          if (!res.skipped) {
            lastSent = small;
            lastSentAt = Date.now();
            sent++;
            show(res);
          }
          status(`Sending · ${sent} frames read · ${Math.round(performance.now() - started)} ms`);
        } catch {
          if (signal.aborted) return;
          status('Can’t reach the team builder, retrying…');
        }
      }
    }
    if (!signal.aborted) await sleep(Math.max(0, INTERVAL_MS - (performance.now() - started)), signal);
  }
}

let wakeLock = null;
function stop(message = 'Stopped') {
  session?.abort();
  session = null;
  running = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = grabber = null;
  video.pause();
  video.srcObject = null;
  video.removeAttribute('src');
  video.load();
  if (recording) URL.revokeObjectURL(recording);
  recording = null;
  window.documentPictureInPicture?.window?.close();
  hum?.track.stop();
  hum?.ctx.close();
  hum = null;
  video.muted = true;
  wakeLock?.release();
  wakeLock = null;
  $('send').hidden = $('mini').hidden = $('hum').hidden = true;
  $('toggle').textContent = source.value === 'camera' ? 'Start' : 'Preview';
  status(message);
}

function sendFrames() {
  if (!session || running) return;
  const { signal } = session;
  running = true;
  sent = lastSentAt = 0;
  lastSent = null;
  $('send').hidden = true;
  status('Sending frames…');
  if (stream) {
    $('mini').hidden = !(window.documentPictureInPicture || document.pictureInPictureEnabled);
    if (navigator.userActivation?.isActive) startHum();
    else $('hum').hidden = false;
  } else {
    video.play().catch(() => { if (!signal.aborted) stop('Unable to play recording.'); });
  }
  navigator.wakeLock?.request('screen').then((lock) => {
    if (signal.aborted) lock.release();
    else wakeLock = lock;
  }).catch(() => {});
  loop(signal).catch((err) => { if (!signal.aborted) stop(err.message); });
}

async function start() {
  const kind = source.value;
  session = new AbortController();
  const { signal } = session;
  $('toggle').textContent = 'Stop';
  status('Opening source…');
  try {
    if (kind === 'file') {
      const file = $('file').files[0];
      if (!file) return stop('Choose a video file first.');
      recording = URL.createObjectURL(file);
      video.autoplay = false;
      video.src = recording;
      video.addEventListener('ended', () => stop('Recording finished'), { signal });
      video.addEventListener('error', () => stop('This recording could not be played.'), { signal });
    } else {
      const input = await getSource(kind);
      if (signal.aborted) return input.getTracks().forEach((t) => t.stop());
      stream = input;
      const [track] = stream.getVideoTracks();
      if (kind === 'window' && track.getSettings().displaySurface !== 'window') {
        return stop('Choose a single window. Screens, tabs and unidentified sources are not accepted.');
      }
      track.addEventListener('ended', () => stop('Sharing ended'), { signal });
      video.autoplay = true;
      video.srcObject = stream;
      if (window.ImageCapture) {
        try { grabber = new ImageCapture(track); } catch { /* fall back to the preview */ }
      }
      if (kind === 'camera') {
        const id = track.getSettings().deviceId;
        if (id) localStorage.setItem('capture-camera', id);
        listCameras().catch(() => {});
        return sendFrames();
      }
    }
    status('Preview only · No frames sent');
    $('send').hidden = false;
  } catch (err) {
    if (!signal.aborted) stop(err.message);
  }
}

function selectSource() {
  stop();
  const kind = source.value;
  $('camera').hidden = kind !== 'camera';
  $('file').hidden = kind !== 'file';
  $('hint').textContent = {
    camera: 'Point the camera at your TV or select a USB capture device.',
    window: 'Select only the game window. Check the preview before sending. Stop sharing before leaving the game.',
    file: 'Demo only. Choose a local video to play once through the reader using the throwaway roster.',
  }[kind];
  crop = JSON.parse(localStorage.getItem(cropKey()) ?? 'null');
  drawCrop();
}

source.addEventListener('change', selectSource);
$('file').addEventListener('change', () => stop());
$('send').addEventListener('click', sendFrames);
$('toggle').addEventListener('click', () => session ? stop() : start());
window.addEventListener('pagehide', () => stop());

// Mini preview: the camera in a small window that stays on top while you're in other tabs, opened with the button.
// Chrome may also ask for it when you leave this tab, if its "Automatic picture-in-picture" site setting allows it; the
// browser closes one it opened that way when you come back. The button always starts over with a fresh window, since
// a window the browser closed can still look open.
async function openMini({ fresh = true } = {}) {
  if (window.documentPictureInPicture) {
    const open = documentPictureInPicture.window;
    if (open && !fresh && miniVideo) return;
    open?.close();
    const pip = await documentPictureInPicture.requestWindow({ width: 420, height: 260 });
    pip.document.head.innerHTML = `<style>
      body { margin: 0; background: #000; color: #e6e9ee; font: 12px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; height: 100vh; }
      video { flex: 1; min-height: 0; width: 100%; object-fit: contain; }
      div { padding: 3px 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #8b93a1; }
    </style>`;
    miniVideo = pip.document.createElement('video');
    Object.assign(miniVideo, { muted: true, autoplay: true, playsInline: true, srcObject: stream });
    miniStatus = pip.document.createElement('div');
    miniStatus.textContent = $('status').textContent;
    pip.document.body.append(miniVideo, miniStatus);
    miniVideo.play().catch(() => {});
    pip.addEventListener('pagehide', () => {
      if (miniVideo?.ownerDocument === pip.document) miniVideo = miniStatus = null;
    });
  } else if (document.pictureInPictureEnabled) {
    if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {});
    await video.requestPictureInPicture();
  }
}
const miniError = (err) => {
  $('mini-error').hidden = !err;
  $('mini-error').textContent = err ? `Mini preview didn't open: ${err.message}` : '';
};
$('mini').addEventListener('click', () => openMini().then(() => miniError(null), miniError));
try {
  navigator.mediaSession.setActionHandler('enterpictureinpicture', () => {
    if (running && stream) openMini({ fresh: false }).then(() => miniError(null), miniError);
  });
} catch {}

$('camera').addEventListener('change', () => {
  if (session) {
    stop();
    start();
  }
});
$('clear-crop').addEventListener('click', () => {
  crop = null;
  localStorage.removeItem(cropKey());
  drawCrop();
});

// Drag on the video to crop to the TV screen.
function drawCrop(c = crop) {
  const el = $('crop');
  el.hidden = !c;
  if (!c) return;
  Object.assign(el.style, { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` });
}

let dragFrom = null;
const at = (ev) => {
  const r = video.getBoundingClientRect();
  return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) };
};
const box = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
$('stage').addEventListener('pointerdown', (ev) => {
  dragFrom = at(ev);
  $('stage').setPointerCapture(ev.pointerId);
});
$('stage').addEventListener('pointermove', (ev) => { if (dragFrom) drawCrop(box(dragFrom, at(ev))); });
$('stage').addEventListener('pointerup', (ev) => {
  if (!dragFrom) return;
  const c = box(dragFrom, at(ev));
  dragFrom = null;
  if (c.w > 0.05 && c.h > 0.05) {
    crop = c;
    localStorage.setItem(cropKey(), JSON.stringify(c));
  }
  drawCrop();
});

selectSource();
fetch('/api/capture').then((r) => r.json()).then(({ demo }) => {
  if (demo) source.add(new Option('Recording · demo', 'file'));
}).catch(() => {});
if (navigator.mediaDevices) {
  listCameras().catch(() => {});
  // An iPhone (Continuity Camera) comes and goes as it's picked up and set down.
  navigator.mediaDevices.addEventListener('devicechange', () => listCameras().catch(() => {}));
  // Opened from the Battle page: start right away (works once the camera has been allowed for this page).
  if (new URLSearchParams(location.search).has('start')) start();
} else status('No camera access on this page (see above).');
