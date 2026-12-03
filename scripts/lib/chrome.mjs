// Minimal Chrome DevTools Protocol client (no dependency, Node >= 22 built-in WebSocket).
// Shared by scripts/measure-memory.mjs and scripts/check-ui.mjs.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir, platform } from 'node:os';
import path from 'node:path';

export const DEFAULT_CHROME = {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: 'google-chrome',
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
}[platform()];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome({ chrome = process.env.CHROME ?? DEFAULT_CHROME, headed = false } = {}) {
  const profile = mkdtempSync(path.join(tmpdir(), 'ns-chrome-'));
  const proc = spawn(
    chrome,
    [
      ...(headed ? [] : ['--headless=new']),
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('Chrome did not start (use --chrome=... or CHROME=...)')), 15000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(t);
        resolve(m[1]);
      }
    });
    proc.on('error', (e) => {
      clearTimeout(t);
      reject(e);
    });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let seq = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) {
      for (const l of [...listeners]) l(msg);
    }
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function newPage() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    for (const t of (await send('Target.getTargets')).targetInfos) {
      if (t.type === 'page' && t.targetId !== targetId)
        await send('Target.closeTarget', { targetId: t.targetId }).catch(() => {});
    }
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const once = (method, timeout = 15000) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          listeners.delete(l);
          reject(new Error(`timeout waiting for ${method}`));
        }, timeout);
        const l = (msg) => {
          if (msg.sessionId === sessionId && msg.method === method) {
            clearTimeout(t);
            listeners.delete(l);
            resolve(msg.params);
          }
        };
        listeners.add(l);
      });
    const on = (method, fn) => {
      const l = (msg) => {
        if (msg.sessionId === sessionId && msg.method === method) fn(msg.params);
      };
      listeners.add(l);
      return () => listeners.delete(l);
    };
    await s('Page.enable');
    await s('Runtime.enable');
    return {
      s,
      on,
      once,
      targetId,
      sessionId,
      async navigate(url) {
        const loaded = once('Page.loadEventFired');
        await s('Page.navigate', { url });
        await loaded;
      },
      async evaluate(expression) {
        const r = await s('Runtime.evaluate', {
          expression,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
        });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
    };
  }

  function close() {
    try {
      ws.close();
    } catch {}
    try {
      proc.kill();
    } catch {}
    setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
  }
  process.on('exit', close);
  return { send, newPage, close };
}
