// Camera capture: another device posts frames of the TV, Apple Vision reads them, and the Battle page picks up the notes.
// Needs macOS (Vision) and Xcode's swiftc; the OCR helper is compiled on first use into .cache/.
import { spawn, execFile } from 'node:child_process';
import { readFile, writeFile, appendFile, copyFile, stat, mkdir, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createReader, namesFrom, notesFrom } from './public/ocrlog.js';
import { createPreviewTracker, createSpriteMatcher, speciesIcons } from './preview.mjs';
import { moveNames } from './movenames.mjs';

const LIVE_MS = 10_000;
const PIC_EVERY_MS = 2_000;
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export function createCapture({ root, dataFile }) {
  const source = path.join(root, 'scripts', 'ocr.swift');
  const binary = path.join(root, '.cache', 'ocr');
  let ocr = null;
  let waiting = null;
  let buffered = '';
  let busy = false;
  let session = null;
  const sprites = createSpriteMatcher({ root });
  const frameFile = path.join(tmpdir(), `vgc-frame-${process.pid}.jpg`);
  const selectFile = path.join(tmpdir(), `vgc-select-${process.pid}.jpg`);

  async function names() {
    const meta = JSON.parse(await readFile(path.join(root, 'public', 'meta.json'), 'utf8'));
    return namesFrom(meta, JSON.parse(await readFile(dataFile, 'utf8')), await moveNames(root));
  }

  // Team preview: their six from the sprites, our four from Preparing for Battle (see preview.mjs).
  async function previewTracker() {
    const meta = JSON.parse(await readFile(path.join(root, 'public', 'meta.json'), 'utf8'));
    const roster = JSON.parse(await readFile(dataFile, 'utf8'));
    const team = roster.team?.members ?? [];
    const ours = roster.pokemon.filter((p) => team.includes(p.id)).flatMap((p) => [p.species, p.nickname].filter(Boolean).map((name) => ({ id: p.id, name })));
    return createPreviewTracker({ types: speciesIcons(meta), usage: Object.fromEntries(meta.species.map((s) => [s.name, s.usage])), ours, team });
  }

  async function start() {
    const fresh = await stat(binary).then((b) => stat(source).then((s) => b.mtimeMs >= s.mtimeMs)).catch(() => false);
    if (!fresh) {
      await mkdir(path.dirname(binary), { recursive: true });
      await promisify(execFile)('swiftc', ['-O', source, '-o', binary]);
    }
    ocr = spawn(binary, [], { stdio: ['pipe', 'pipe', 'inherit'] });
    ocr.stdout.setEncoding('utf8');
    ocr.stdout.on('data', (chunk) => {
      buffered += chunk;
      let nl;
      while ((nl = buffered.indexOf('\n')) >= 0) {
        const line = buffered.slice(0, nl);
        buffered = buffered.slice(nl + 1);
        waiting?.(JSON.parse(line));
        waiting = null;
      }
    });
    ocr.on('exit', () => {
      ocr = null;
      waiting?.({ lines: [] });
      waiting = null;
    });
  }

  async function read(jpeg) {
    if (!ocr) await start();
    await writeFile(frameFile, jpeg);
    return new Promise((resolve) => {
      waiting = resolve;
      ocr.stdin.write(`${frameFile}\n`);
    });
  }

  // Each session keeps what was read (every frame's text, and a picture every few seconds) to check misreads afterwards.
  async function reset() {
    const dir = path.join(path.dirname(dataFile), 'capture', new Date().toISOString().replace(/[:.]/g, '-'));
    session = { reader: createReader(await names()), preview: await previewTracker(), frames: 0, lastAt: 0, lastPicAt: 0, lines: [], handled: new Set(), dir };
    prune().catch((err) => console.error('capture prune:', err.message));
  }

  // Recorded sessions are kept a week after their last frame.
  async function prune() {
    const base = path.join(path.dirname(dataFile), 'capture');
    for (const name of await readdir(base).catch(() => [])) {
      const dir = path.join(base, name);
      const s = await stat(dir).catch(() => null);
      if (s?.isDirectory() && dir !== session?.dir && Date.now() - s.mtimeMs > KEEP_MS) await rm(dir, { recursive: true, force: true });
    }
  }
  prune().catch((err) => console.error('capture prune:', err.message));

  async function keep(jpeg, lines, people) {
    await mkdir(session.dir, { recursive: true });
    const row = { frame: session.frames, at: new Date().toISOString(), lines, ...(people?.length ? { people } : {}) };
    await appendFile(path.join(session.dir, 'ocr.jsonl'), `${JSON.stringify(row)}\n`);
    if (Date.now() - session.lastPicAt < PIC_EVERY_MS) return;
    session.lastPicAt = Date.now();
    await writeFile(path.join(session.dir, `f${String(session.frames).padStart(5, '0')}.jpg`), jpeg);
  }

  // A frame's text goes to the reader; with its picture (in frameFile) the team preview is read too. Once the battle
  // is on, the next selection screen is a new preview.
  async function take(lines, picture, people) {
    const before = session.reader.events.length;
    session.reader.push(lines, people);
    if (session.reader.events.slice(before).some((e) => ['newbattle', 'in', 'move', 'result'].includes(e.kind))) session.preview.over();
    if (!picture) return;
    const seen = await sprites.look(frameFile, lines).catch((err) => console.error('team preview:', err.message));
    // The last selection screen, to keep a sprite from if someone corrects what it read.
    if (seen?.screen === 'select') {
      await copyFile(frameFile, selectFile);
      session.select = { sprites: seen.sprites, frame: session.frames };
    }
    for (const e of session.preview.frame(lines, seen)) session.reader.add(e);
  }

  return {
    // One frame at a time; a frame that arrives while the last is still being read is dropped (the sender just sends the next).
    async frame(jpeg) {
      if (busy) return { skipped: true };
      busy = true;
      try {
        if (!session) await reset();
        const { lines, people } = await read(jpeg);
        await take(lines, true, people);
        session.frames++;
        await keep(jpeg, lines, people).catch((err) => console.error('capture log:', err.message));
        session.lastAt = Date.now();
        session.lines = lines.map((l) => l.text);
        return { lines: session.lines, notes: this.state().notes };
      } finally {
        busy = false;
      }
    },
    // Text already read (a recorded session's ocr.jsonl, replayed by scripts/replay-capture.mjs), with the frame's
    // picture when one was kept (for the team preview).
    async lines(lines, jpeg = null, people = []) {
      if (!session) await reset();
      if (jpeg) await writeFile(frameFile, jpeg);
      await take(lines, !!jpeg, people);
      session.frames++;
      session.lastAt = Date.now();
      session.lines = lines.map((l) => l.text);
      return { notes: this.state().notes.length };
    },
    state() {
      if (!session) return { live: false, frames: 0, lines: [], notes: [] };
      return {
        live: Date.now() - session.lastAt < LIVE_MS,
        blocked: session.reader.blocked,
        frames: session.frames,
        lines: session.lines,
        notes: notesFrom(session.reader.events, session.reader.nicks).filter((n) => !session.handled.has(n.id)),
      };
    },
    handle(ids) {
      for (const id of ids) session?.handled.add(id);
    },
    // A tab takes notes before logging them, so two open tabs never log one twice; it gives back the ones it couldn't log.
    claim(ids) {
      if (!session) return [];
      const mine = ids.filter((id) => !session.handled.has(id));
      mine.forEach((id) => session.handled.add(id));
      return mine;
    },
    release(ids) {
      for (const id of ids) session?.handled.delete(id);
    },
    // Their Pokémon in `slot` (0-5, top to bottom) on the last team preview was `species`: its sprite becomes a reference.
    async learn(slot, species) {
      const box = session?.select?.sprites[slot];
      if (!box || !/^[\w .'-]+$/.test(species)) return { error: 'no team preview to learn from' };
      await sprites.learn(selectFile, box, species, `${path.basename(session.dir).slice(11, 19)}-${session.select.frame}-${slot}`);
      return { ok: true };
    },
    reset,
  };
}
