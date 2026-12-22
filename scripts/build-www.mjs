// Builds www/, the folder the phone apps are made from: the game plus Capacitor's bridge script
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
rmSync('www', {recursive: true, force: true});
mkdirSync('www');
for (const f of ['icon-192.png', 'icon-512.png']) cpSync(f, `www/${f}`);
cpSync('node_modules/@capacitor/core/dist/capacitor.js', 'www/capacitor.js');
const page = readFileSync('index.html', 'utf8').replace(/<link rel="manifest".*\n/, '');
const app = page.replace('<script>', '<script src="capacitor.js"></script>\n<script>');
if (app === page) throw new Error('index.html has no <script> to hook into');
writeFileSync('www/index.html', app);
