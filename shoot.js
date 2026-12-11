/**
 * 截图工具：通过 CDP 等待加载遮罩消失后再抓图，避免抓到 LOADING 状态
 * 用法：node shoot.js <url> <out.png> [宽] [高]
 */
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const url = process.argv[2] || 'http://127.0.0.1:5173/?p=highspeed';
const out = process.argv[3] || 'shot.png';
const width = Number(process.argv[4] || 1440);
const height = Number(process.argv[5] || 900);

const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new',
  '--no-first-run',
  '--disable-background-networking',
  '--remote-debugging-port=9341',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'conveyor-shot-'))}`,
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let page;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9341/json/list')).json();
      page = list.find((p) => p.type === 'page');
      if (page) break;
    } catch {}
    await sleep(150);
  }
  if (!page) throw Error('devtools 端口未就绪');

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { socket.onopen = res; socket.onerror = rej; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(Error(JSON.stringify(msg.error))) : res(msg.result);
    }
  };
  const call = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { res, rej });
    socket.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await call('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await call('Page.navigate', { url });

  for (let i = 0; i < 120; i++) {
    const ok = await evaluate(`Boolean(window.conveyorAPI) && document.getElementById('loader').classList.contains('hide')`);
    if (ok) break;
    await sleep(250);
  }
  await sleep(1800);
  const info = await evaluate(`JSON.stringify({ product: window.conveyorAPI && window.conveyorAPI.config.product, scene: window.conveyorAPI && window.conveyorAPI.scene, fps: document.getElementById('r-fps').textContent })`);

  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  require('node:fs').writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('saved', out, info);
  socket.close();
  chrome.kill();
})().catch((e) => { console.error(e.message); chrome.kill(); process.exitCode = 1; });
