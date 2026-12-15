// Standalone throwaway test. No roster routes, remote control endpoint or phone installation.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const app = '../../.cache/Mirror Pad.app';
const bin = app + '/Contents/MacOS/MirrorPad';
const files = ['main.swift', 'Grid.swift', 'InputQueue.swift'];
const modified = path => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
if ([...files, 'run.mjs'].some(file => modified(file) > modified(bin))) {
  mkdirSync(app + '/Contents/MacOS', { recursive: true });
  writeFileSync(app + '/Contents/Info.plist', `<plist version="1.0"><dict>
    <key>CFBundleIdentifier</key><string>local.vgc.MirrorPad</string>
    <key>CFBundleExecutable</key><string>MirrorPad</string>
    <key>CFBundleName</key><string>Mirror Pad</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleVersion</key><string>1</string>
    <key>LSMultipleInstancesProhibited</key><true/>
  </dict></plist>`);
  execFileSync('swiftc', ['-module-cache-path', '../../.cache/mirror-modules', '-O', ...files, '-o', bin], { stdio: 'inherit' });
  execFileSync('codesign', ['--force', '--sign', '-', app], { stdio: 'inherit' });
}
if (process.argv.includes('--build')) process.exit(0);
const ip = process.env.MIRROR_IP || Object.entries(networkInterfaces()).filter(([k]) => /^en\d+$/.test(k))
  .flatMap(([, list]) => list).find(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))?.address;
if (!ip) throw Error('Join the same Wi-Fi as your iPhone or set MIRROR_IP to your Mac’s LAN address.');
const page = readFileSync('pad.html');
const server = createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/') return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'" });
  res.end(page);
});
server.listen(5190, ip, () => {
  const url = 'http://' + ip + ':5190/';
  console.log('Mirror Pad · ' + url + ' · Close the Mac helper to stop serving the page.');
  const helper = spawn('open', ['-W', app, '--args', url], { stdio: 'inherit' });
  helper.on('exit', code => { process.exitCode = code ?? 1; server.close(); });
});
