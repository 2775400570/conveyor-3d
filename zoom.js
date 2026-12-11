/**
 * CDP 近景截图：打开页面后滚轮放大 + 拖动，抓台面边缘摩擦轮特写
 * 用法：node zoom.js <url> <out.png> [wheelDelta] [dragX] [dragY]
 */
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9411;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const url = process.argv[2] || 'http://127.0.0.1:4190/index.html';
const out = process.argv[3] || 'zoom.png';
const delta = Number(process.argv[4] || -900);
const dragX = Number(process.argv[5] || 0);
const dragY = Number(process.argv[6] || 0);

const chrome = spawn(CHROME, [
  '--headless=new', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'zoom-'))}`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1440,810', 'about:blank'
], { stdio: 'ignore' });

(async () => {
  let page;
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      page = list.find((p) => p.type === 'page');
      if (page) break;
    } catch {}
    await sleep(150);
  }
  if (!page) throw new Error('devtools 未就绪');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const call = (method, params = {}) => new Promise((res, rej) => {
    const n = ++seq;
    pending.set(n, { res, rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const ev = async (expr) => {
    const r = await call('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval error');
    return r.result.value;
  };

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Page.navigate', { url });

  for (let i = 0; i < 160; i++) {
    if (await ev('Boolean(window.conveyorAPI) && document.getElementById("loader")?.classList.contains("hide")')) break;
    await sleep(250);
  }
  await ev('window.conveyorAPI && window.conveyorAPI.pause && window.conveyorAPI.pause()');
  await sleep(1200);

  const cx = 700, cy = 420;
  // 滚轮缩放
  await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: delta, modifiers: 0 });
  await sleep(500);

  // 拖动（左键）
  if (dragX || dragY) {
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1, buttons: 1 });
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await call('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: cx + (dragX * i) / steps, y: cy + (dragY * i) / steps, button: 'left', buttons: 1
      });
      await sleep(30);
    }
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + dragX, y: cy + dragY, button: 'left', clickCount: 1, buttons: 0 });
  }
  await sleep(1200);

  const shot = await call('Page.captureScreenshot', { format: 'png' });
  require('node:fs').writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('saved', out);

  ws.close();
  chrome.kill();
})().catch((e) => {
  console.error('ERR', e.message);
  chrome.kill();
  process.exitCode = 1;
});
