// Replay a recorded camera session into a running server, frame by frame, as if the camera were on:
//   node scripts/replay-capture.mjs data/capture/<session>/ocr.jsonl [http://localhost:5189] [ms between frames] [last frame]
// Open that server's Battle page to watch it log. Resets the server's camera session first. Frames whose picture was
// kept (f<frame>.jpg next to ocr.jsonl) send it too, so team preview is read from the sprites.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const [file, base = 'http://localhost:5189', gap = '150', last = 'Infinity'] = process.argv.slice(2);
if (!file) {
  console.error('usage: node scripts/replay-capture.mjs <ocr.jsonl> [server] [ms]');
  process.exit(1);
}
const frames = (await readFile(file, 'utf8')).trim().split('\n').map((l) => JSON.parse(l)).slice(0, Number(last));
const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json());
const picture = (frame) => readFile(path.join(path.dirname(file), `f${String(frame).padStart(5, '0')}.jpg`)).then((b) => b.toString('base64'), () => undefined);
await post('/api/capture/reset', {});
for (const [i, f] of frames.entries()) {
  const { notes } = await post('/api/capture/lines', { lines: f.lines, people: f.people, picture: await picture(f.frame) });
  if (i % 25 === 0) console.log(`frame ${i + 1}/${frames.length}, ${notes} notes waiting`);
  await new Promise((r) => setTimeout(r, Number(gap)));
}
console.log('done');
