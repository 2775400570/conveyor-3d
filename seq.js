/** 验证：运行时切换光照/配色（非 URL 参数），并抓取切换前后截图与关键状态 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const base = process.argv[2] || 'http://127.0.0.1:4190/index.html?p=highspeed&scene=workshop';
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=9345',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'conv-seq-'))}`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1440,810', 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let page;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9345/json/list')).json();
      page = list.find((p) => p.type === 'page');
      if (page) break;
    } catch {}
    await sleep(150);
  }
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
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (file) => {
    const s = await call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
    console.log('saved', file);
  };

  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 810, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: base });
  for (let i = 0; i < 120; i++) {
    if (await evaluate(`Boolean(window.conveyorAPI)`)) break;
    await sleep(250);
  }
  await sleep(2500);

  console.log('state', await evaluate(`JSON.stringify({light: conveyorAPI.lighting, color: conveyorAPI.colorway})`));

  await shot('seq-1-day.png');

  await evaluate(`conveyorAPI.setLighting('night')`);
  await sleep(900);
  await shot('seq-2-night.png');

  await evaluate(`conveyorAPI.setColorway('blue')`);
  await sleep(700);
  await shot('seq-3-night-blue.png');

  await evaluate(`conveyorAPI.setLighting('overcast'); conveyorAPI.setColorway('steel')`);
  await sleep(900);
  await shot('seq-4-overcast-steel.png');

  console.log('after', await evaluate(`JSON.stringify({light: conveyorAPI.lighting, color: conveyorAPI.colorway})`));
  socket.close();
  chrome.kill();
})().catch((e) => { console.error('ERR', e.message); chrome.kill(); });
