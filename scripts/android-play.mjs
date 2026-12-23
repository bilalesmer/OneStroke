// Talks to the app's web view over adb (debug builds only): real touches, then reads the result
import {execSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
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
const until = async (e, what) => { for (let i = 0; i < 40; i++) { if (await js(e)) return; await sleep(500); } fail(what); };
const fail = m => { console.error('FAIL:', m); process.exit(1); };

// The web view may start below the status bar, so page coordinates need its position on the screen
const bounds = adb('exec-out uiautomator dump /dev/tty').match(/class="android\.webkit\.WebView"[^>]*?bounds="\[(\d+),(\d+)\]/);
if (!bounds) fail('web view not found on screen');
const [left, top] = bounds.slice(1).map(Number);
console.log('web view starts at', left, top);
// Screen position of the middle of an element
const middle = async sel => JSON.parse(await js(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect(),k=devicePixelRatio;
  return JSON.stringify([${left}+Math.round((r.x+r.width/2)*k),${top}+Math.round((r.y+r.height/2)*k)])})()`));

if (process.argv.includes('--check-saved')) {
  if (await js('earnedStars[0]') !== 3) fail('stars were lost after reopening');
  // Simulate the phone clearing web storage: the app's own copy must bring the stars back
  await js('localStorage.clear();loadProgress();restoreFromApp()');
  if (!await js('(localStorage.getItem(SAVE_KEY)||"").includes(levels[0].name)')) fail('stars were not restored from the app copy');
  console.log('OK: stars survive a restart and a storage wipe');
  if (await js('checkForUpdate().then(()=>"ran",e=>"offline: "+e)') === undefined) fail('update check did not finish');
  if (await js(`showUpdate({code:1,version:'0',url:'https://drive.google.com/x'},2);$('update').classList.contains('show')`)) fail('notice shown for an older version');
  await js(`showUpdate({code:999,version:'9.9',url:'https://drive.google.com/file/d/test/view'},2);window.scrollTo(0,0)`);
  await sleep(500);
  execSync('adb exec-out screencap -p > shots/5b-update.png', {shell: '/bin/bash'});
  await js("window.taps=0;$('update').addEventListener('click',()=>window.taps++)");
  adb(`shell input tap ${(await middle('#update-btn')).join(' ')}`);
  await sleep(6000);
  // Android logs every screen an app asks for, whether or not this emulator has a browser to show it
  const asked = adb('logcat -d -s ActivityTaskManager:I').split('\n').filter(l => l.includes('START') && l.includes('drive.google.com'));
  console.log('taps', await js('window.taps'), '| page', await js('location.href'));
  console.log('asked:', asked.join('\n') || 'nothing');
  console.log('would open with:', adb('shell cmd package resolve-activity --brief -a android.intent.action.VIEW -d https://drive.google.com/file/d/test/view').split('\n').at(-1));
  console.log(adb('shell dumpsys activity activities').match(/topResumedActivity.*/)?.[0]);
  if (!asked.length) fail('tapping Download did not ask Android to open the link');
  console.log('OK: download link opens in the browser');
  process.exit(0);
}
console.log(await js(`JSON.stringify({ua:navigator.userAgent,lang:navigator.language,w:innerWidth,h:innerHeight,
  safeTop:getComputedStyle($('screen-home')).paddingTop,app:!!NativeApp,haptics:!!Haptics,prefs:!!Preferences})`));
if (!await js('!!(NativeApp&&Haptics&&Preferences)')) fail('native features are missing');
const card = await middle('.level-card');
adb(`shell input tap ${card.join(' ')}`);
await until("view.w>0&&$('screen-game').style.display==='flex'", 'level 1 did not open');
await sleep(1500);
execSync('adb exec-out screencap -p > shots/2-level.png', {shell: '/bin/bash'});
// Hourglass: A B C A D C E D. Points in screen pixels.
const pts = JSON.parse(await js(`(()=>{const r=gc.getBoundingClientRect(),k=devicePixelRatio;
  return JSON.stringify([0,1,2,0,3,2,4,3].map(i=>toView(levels[0].nodes[i])).map(([x,y])=>[${left}+Math.round((x+r.x)*k),${top}+Math.round((y+r.y)*k)]))})()`));
const cmds = [`input motionevent DOWN ${pts[0].join(' ')}`];
for (let i = 1; i < pts.length; i++) for (const t of [0.5, 1])
  cmds.push(`input motionevent MOVE ${[0, 1].map(d => Math.round(pts[i - 1][d] + (pts[i][d] - pts[i - 1][d]) * t)).join(' ')}`);
cmds.push(`input motionevent UP ${pts.at(-1).join(' ')}`);
adb(`shell "${cmds.join('; ')}"`);
// The same touches are replayed on the release build, which has no debug connection
writeFileSync('replay.txt', [`input tap ${card.join(' ')}`, 'sleep 6', ...cmds].join('; '));
await sleep(1000);
await until("$('overlay').classList.contains('show')", 'level 1 was not completed by touch');
execSync('adb exec-out screencap -p > shots/3-result.png', {shell: '/bin/bash'});
if (!await js('gameOver&&earnedStars[0]===3')) fail('level 1 was not completed by touch');
console.log('OK: level 1 completed by touch');
process.exit(0);
