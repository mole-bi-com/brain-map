// Shared by brain.mjs and body.mjs: opens the site in headless Chrome and gives small helpers.
// SITE=https://… tests a published copy; without it a local server is started under /brain-map/ as on GitHub Pages.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (proc, stream, re) => new Promise((ok, no) => { let s = ''; proc[stream].on('data', (d) => { s += d; const m = s.match(re); if (m) ok(m[1]); }); proc.on('exit', () => no(new Error(s))); });

let srv, base = process.env.SITE;
if (!base) {
  const www = mkdtempSync(join(tmpdir(), 'site-')); symlinkSync(ROOT, join(www, 'brain-map'));
  srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: www });
  base = `http://127.0.0.1:${await until(srv, 'stdout', /port (\d+)/)}/brain-map/`;
}
// YouTube is never really contacted: its two hosts get a stand-in answer, and they count as allowed only when videos/youtube.txt has lines.
const TUBE = ['https://i.ytimg.com/', 'https://www.youtube-nocookie.com/'];
const linked = (await (await fetch(new URL('videos/youtube.txt', base))).text()).split('\n').some((l) => l.trim() && !l.trim().startsWith('#'));
const url = new URL('viewer/app/index.html', base).href;
const origin = new URL(base).origin;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'viewer-'))}`, '--window-size=1500,900', '--no-first-run', '--disable-background-networking', 'about:blank']);
const port = new URL(await until(chrome, 'stderr', /listening on (ws:\S+)/)).port;
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const calls = new Map(); export const errors = []; export const urls = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { calls.get(m.id)(m); calls.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Fetch.requestPaused') {
    const pic = m.params.request.url.startsWith(TUBE[0]);
    cdp('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: pic ? 'image/svg+xml' : 'text/html' }], body: Buffer.from(pic ? '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="#456"/></svg>' : '<body style="background:#264">player').toString('base64') });
  }
  if (m.method === 'Network.requestWillBeSent') urls.push(m.params.request.url);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) errors.push(`${m.params.response.status} ${m.params.response.url}`);
};
export const cdp = (method, params = {}) => new Promise((r) => { calls.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
export const ev = async (x) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
export const shot = async (n) => { if (!SHOTS) return; await wait(250); writeFileSync(join(SHOTS, `${n}.png`), Buffer.from((await cdp('Page.captureScreenshot')).result.data, 'base64')); };
export const mouse = (type, x, y, o = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...o });
export const click = async ([x, y]) => { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y, { buttons: 1 }); await mouse('mouseReleased', x, y); await wait(120); };
export const press = async (sel) => { const p = await ev(`const r=document.querySelector('${sel}').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]`); await click(p); };
let bad = 0;
export const check = (name, ok, extra = '') => { console.log(ok ? '  ok  ' : ' FAIL ', name, ok ? '' : JSON.stringify(extra)); if (!ok) bad++; };
// a screen point where a part (or one of our cells) is the thing under the pointer
export const spot = (pane, want) => ev(`const p=viewer.${pane}, r=p.renderer.domElement.getBoundingClientRect(); for(let y=r.top+40;y<r.bottom-10;y+=6)for(let x=r.left+10;x<r.right-10;x+=6){const h=p.pickAt(x,y); if(h&&(h.cell??h.part)==='${want}')return [x,y]} return null`);
export const lit = (pane) => ev(`const o=[]; viewer.${pane}.scene.traverse(m=>{if(m.isMesh&&m.material.emissive&&m.material.emissive.r>0&&m.parent.visible)o.push(m.userData.cell??m.userData.part)}); return [...new Set(o)].sort()`);
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const known = (u) => u.startsWith(origin) || /^(data:|blob:|about:)/.test(u) || (linked && TUBE.some((t) => u.startsWith(t)));

export async function run(page, body) {
  try {
    await cdp('Runtime.enable'); await cdp('Network.enable'); await cdp('Page.enable'); await cdp('Fetch.enable', { patterns: TUBE.map((u) => ({ urlPattern: `${u}*` })) });
    await cdp('Page.navigate', { url: url.replace('index.html', page) });
    for (let i = 0; i < 400 && !(await ev('return !!window.viewer')); i++) { if (errors.length) break; await wait(150); }
    if (!(await ev('return !!window.viewer'))) throw new Error('viewer did not start: ' + errors.join('\n'));
    await wait(500);
    await body();
    check('no errors in the console', errors.length === 0, errors);
    check('nothing requested from outside', urls.every(known), urls.filter((u) => !known(u)));
  } catch (e) { console.log(' FAIL ', e.message); bad++; } finally { ws.close(); chrome.kill(); srv?.kill(); }
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
}
