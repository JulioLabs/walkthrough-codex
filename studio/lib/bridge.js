// The bridge between the app and the user's Codex session.
//
// Codex runs `walkthrough <command>` from its Bash tool. The CLI talks to
// this server over a Unix domain socket (a named pipe on Windows) and must
// send the session token. A socket, unlike a localhost TCP port, cannot be
// reached by web pages, so the site under review cannot inject messages.
//
// Things the user does in the app (messages, next/back, pins, finish) are
// queued as events. Codex collects them with a long-polling `wait`.

const http = require('http');
const fs = require('fs');
const crypto = require('crypto');

class Bridge {
  constructor({ socket, token, handlers, onActivity }) {
    this.socket = socket;
    this.token = token;
    this.handlers = handlers;
    this.onActivity = onActivity || (() => {});
    this.events = [];
    this.waiter = null; // { resolve, timer }
    this.lastCall = 0;
    this.listening = false; // a `wait` is pending: Codex is idle, listening
    this.connected = false; // Codex has called in at least once
  }

  start() {
    if (process.platform !== 'win32' && fs.existsSync(this.socket)) fs.unlinkSync(this.socket);
    this.server = http.createServer((req, res) => this.handle(req, res));
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.socket, () => {
        if (process.platform !== 'win32') fs.chmodSync(this.socket, 0o600);
        resolve();
      });
    });
  }

  stop() {
    if (this.waiter) this.flush(true);
    try {
      this.server.close();
    } catch {}
    if (process.platform !== 'win32') {
      try {
        fs.unlinkSync(this.socket);
      } catch {}
    }
  }

  push(event) {
    this.events.push({ ...event, at: new Date().toISOString() });
    // A short debounce lets bursts (e.g. "next" then a message) arrive together.
    if (this.waiter && !this.waiter.flushing) {
      this.waiter.flushing = true;
      setTimeout(() => this.flush(), 250);
    }
    this.activity();
  }

  flush(idle = false) {
    const w = this.waiter;
    if (!w) return;
    this.waiter = null;
    clearTimeout(w.timer);
    const events = this.events.splice(0);
    this.listening = false;
    this.lastCall = Date.now();
    w.resolve({ events, idle: idle || events.length === 0 });
    this.activity();
  }

  activity() {
    this.onActivity({
      connected: this.connected,
      listening: this.listening,
      queued: this.events.length,
      lastCall: this.lastCall,
    });
  }

  handle(req, res) {
    const send = (code, obj) => {
      const body = JSON.stringify(obj);
      res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
      res.end(body);
    };
    const tok = String(req.headers['x-walkthrough-token'] || '');
    if (!safeEqual(tok, this.token)) return send(401, { ok: false, error: 'bad token' });
    if (req.method !== 'POST') return send(405, { ok: false, error: 'POST only' });

    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 5e6) req.destroy();
    });
    req.on('end', async () => {
      let msg;
      try {
        msg = JSON.parse(raw || '{}');
      } catch {
        return send(400, { ok: false, error: 'invalid JSON' });
      }
      const { cmd, args = {} } = msg;
      this.connected = true;
      this.lastCall = Date.now();

      if (cmd === 'wait') {
        if (this.waiter) this.flush(true); // only one waiter at a time
        if (this.events.length) {
          const events = this.events.splice(0);
          this.activity();
          return send(200, { ok: true, events, idle: false, ...this.handlers.snapshot() });
        }
        const timeout = Math.min(Math.max(Number(args.timeout) || 540, 1), 3600) * 1000;
        this.listening = true;
        this.activity();
        const result = await new Promise((resolve) => {
          this.waiter = { resolve, timer: setTimeout(() => this.flush(true), timeout) };
          res.on('close', () => {
            // Closed before we answered: the CLI was killed (e.g. the user
            // pressed Esc in the terminal). Keep queued events for next time.
            if (!res.writableEnded && this.waiter && this.waiter.resolve === resolve) {
              clearTimeout(this.waiter.timer);
              this.waiter = null;
              this.listening = false;
              this.activity();
            }
          });
        });
        if (!res.writableEnded && !res.destroyed) send(200, { ok: true, ...result, ...this.handlers.snapshot() });
        return;
      }

      this.activity();
      const fn = this.handlers[cmd];
      if (!fn || cmd === 'snapshot') return send(404, { ok: false, error: 'unknown command: ' + cmd });
      try {
        const out = await fn(args);
        send(200, { ok: true, ...(out || {}) });
      } catch (e) {
        send(200, { ok: false, error: String((e && e.message) || e).split('\n')[0] });
      }
      this.lastCall = Date.now();
      this.activity();
    });
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = { Bridge };
