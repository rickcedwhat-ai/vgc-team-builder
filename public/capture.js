// Sends camera frames of the TV to the server (about 3 a second, skipping ones that barely changed).
const $ = (id) => document.getElementById(id);
const video = $('video');
const MAX_WIDTH = 1600;
const INTERVAL_MS = 333;
const IDLE_RESEND_MS = 3000;

let stream = null;
let running = false;
let crop = JSON.parse(localStorage.getItem('capture-crop') ?? 'null');
let lastSent = null;
let lastSentAt = 0;
let sent = 0;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const status = (text) => { $('status').textContent = text; };

if (!window.isSecureContext) {
  const flags = navigator.userAgent.includes('Edg/') ? 'edge://flags/#unsafely-treat-insecure-origin-as-secure' : 'chrome://flags/#unsafely-treat-insecure-origin-as-secure';
  $('secure').hidden = false;
  $('secure').innerHTML = `The browser only allows the camera on secure pages. One-time fix on this computer:
    open <code>${flags}</code>, add <code>${esc(location.origin)}</code>, set it to Enabled, relaunch the browser and reload this page.`;
}

async function listCameras() {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const saved = localStorage.getItem('capture-camera');
  $('camera').innerHTML = devices.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === saved ? 'selected' : ''}>${esc(d.label || `Camera ${i + 1}`)}</option>`).join('');
}

async function openCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  const deviceId = $('camera').value || localStorage.getItem('capture-camera');
  stream = await navigator.mediaDevices.getUserMedia({
    video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
  video.srcObject = stream;
  const id = stream.getVideoTracks()[0].getSettings().deviceId;
  if (id) localStorage.setItem('capture-camera', id);
  await listCameras();
}

// The cropped frame, at most MAX_WIDTH wide.
function grab() {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw) return null;
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sw = c.w * vw;
  const sh = c.h * vh;
  const scale = Math.min(1, MAX_WIDTH / sw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext('2d').drawImage(video, c.x * vw, c.y * vh, sw, sh, 0, 0, canvas.width, canvas.height);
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

async function loop() {
  while (running) {
    const started = performance.now();
    const canvas = grab();
    if (canvas) {
      const small = thumb(canvas);
      if (changed(small, lastSent) || Date.now() - lastSentAt > IDLE_RESEND_MS) {
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
        try {
          const res = await (await fetch('/api/capture/frame', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob })).json();
          if (!res.skipped) {
            lastSent = small;
            lastSentAt = Date.now();
            sent++;
            show(res);
          }
          status(`Sending · ${sent} frames read · ${Math.round(performance.now() - started)} ms`);
        } catch {
          status('Can’t reach the team builder, retrying…');
        }
      }
    }
    await new Promise((r) => setTimeout(r, Math.max(0, INTERVAL_MS - (performance.now() - started))));
  }
}

let wakeLock = null;
$('toggle').addEventListener('click', async () => {
  if (running) {
    running = false;
    wakeLock?.release();
    $('toggle').textContent = 'Start';
    return status('Stopped');
  }
  try {
    if (!stream) await openCamera();
  } catch (err) {
    return status(`Camera error: ${err.message}`);
  }
  running = true;
  $('toggle').textContent = 'Stop';
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
  loop();
});

$('camera').addEventListener('change', () => openCamera().catch((err) => status(`Camera error: ${err.message}`)));
$('clear-crop').addEventListener('click', () => {
  crop = null;
  localStorage.removeItem('capture-crop');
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
    localStorage.setItem('capture-crop', JSON.stringify(c));
  }
  drawCrop();
});

drawCrop();
if (navigator.mediaDevices) listCameras().catch(() => {});
else status('No camera access on this page (see above).');
