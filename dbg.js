/** 调试：抓取页面 console 与未捕获异常 */
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const url = process.argv[2] || 'http://127.0.0.1:4190/index.html';
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=9343',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'conv-dbg-'))}`,
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let page;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9343/json/list')).json();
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
    if (msg.method === 'Runtime.consoleAPICalled') {
      console.log('[console.' + msg.params.type + ']', msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      console.log('[exception]', d.text, d.exception?.description || '', (d.url || '') + ':' + d.lineNumber);
    }
    if (msg.method === 'Log.entryAdded') {
      console.log('[log]', msg.params.entry.level, msg.params.entry.text);
    }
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

  await call('Runtime.enable');
  await call('Log.enable');
  await call('Page.enable');
  await call('Page.navigate', { url });
  await sleep(6000);
  const r = await call('Runtime.evaluate', {
    expression: `JSON.stringify({ api: typeof window.conveyorAPI, loader: (document.getElementById('loader')||{}).textContent })`,
    returnByValue: true
  });
  console.log('[state]', r.result.value);
  socket.close();
  chrome.kill();
})().catch((e) => { console.error('ERR', e.message); chrome.kill(); });
