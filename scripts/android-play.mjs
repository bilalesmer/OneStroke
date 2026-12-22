// Talks to the app's web view over adb (debug builds only): real touches, then reads the result
import {execSync} from 'node:child_process';
const adb = c => execSync(`adb ${c}`, {encoding: 'utf8'}).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pid = adb('shell pidof io.github.bilalesmer.onestroke');
adb(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
const [page] = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
let id = 0; const waiting = {};
ws.onmessage = m => { const d = JSON.parse(m.data); waiting[d.id]?.(d.result); };
const send = (method, params) => new Promise(r => { waiting[++id] = r; ws.send(JSON.stringify({id, method, params})); });
const js = async e => (await send('Runtime.evaluate', {expression: e, returnByValue: true, awaitPromise: true})).result.value;
const fail = m => { console.error('FAIL:', m); process.exit(1); };

if (process.argv.includes('--check-saved')) {
  if (await js('earnedStars[0]') !== 3) fail('stars were lost after reopening');
  // Simulate the phone clearing web storage: the app's own copy must bring the stars back
  await js('localStorage.clear();loadProgress();restoreFromApp()');
  if (!(await js('localStorage.getItem(SAVE_KEY)||""')).includes('Kite')) fail('stars were not restored from the app copy');
  console.log('OK: stars survive a restart and a storage wipe');
  process.exit(0);
}
console.log(await js(`JSON.stringify({ua:navigator.userAgent,lang:navigator.language,w:innerWidth,h:innerHeight,
  safeTop:getComputedStyle($('screen-home')).paddingTop,app:!!NativeApp,haptics:!!Haptics,prefs:!!Preferences})`));
if (!await js('!!(NativeApp&&Haptics&&Preferences)')) fail('native features are missing');
// The web view may start below the status bar, so page coordinates need its position on the screen
const bounds = adb('exec-out uiautomator dump /dev/tty').match(/class="android\.webkit\.WebView"[^>]*?bounds="\[(\d+),(\d+)\]/);
if (!bounds) fail('web view not found on screen');
const [left, top] = bounds.slice(1).map(Number);
console.log('web view starts at', left, top);
await js("document.querySelector('.level-card').click()");
await sleep(800);
execSync('adb exec-out screencap -p > shots/2-level.png', {shell: '/bin/bash'});
// Kite: B A D C B D. Points in screen pixels.
const pts = JSON.parse(await js(`(()=>{const r=gc.getBoundingClientRect(),k=devicePixelRatio;
  return JSON.stringify([1,0,3,2,1,3].map(i=>toView(levels[0].nodes[i])).map(([x,y])=>[${left}+Math.round((x+r.x)*k),${top}+Math.round((y+r.y)*k)]))})()`));
const cmds = [`input motionevent DOWN ${pts[0].join(' ')}`];
for (let i = 1; i < pts.length; i++) for (const t of [0.5, 1])
  cmds.push(`input motionevent MOVE ${[0, 1].map(d => Math.round(pts[i - 1][d] + (pts[i][d] - pts[i - 1][d]) * t)).join(' ')}`);
cmds.push(`input motionevent UP ${pts.at(-1).join(' ')}`);
adb(`shell "${cmds.join('; ')}"`);
await sleep(2000);
execSync('adb exec-out screencap -p > shots/3-result.png', {shell: '/bin/bash'});
if (!await js('gameOver&&earnedStars[0]===3')) fail('level 1 was not completed by touch');
console.log('OK: level 1 completed by touch');
process.exit(0);
