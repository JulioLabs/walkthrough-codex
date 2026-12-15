// The left pane: a real Chromium view showing the site under review, plus
// the operations Codex can run on it (navigate, screenshot, click, ...).
// The page is untrusted: it gets no preload, no Node, and runs sandboxed.

const { WebContentsView } = require('electron');
const fs = require('fs');
const path = require('path');

const PRESETS = {
  desktop: null, // fill the pane
  tablet: { width: 820, height: 1180 },
  mobile: { width: 390, height: 844 },
};

class Site {
  constructor(win, { onChange }) {
    this.win = win;
    this.onChange = onChange || (() => {});
    this.view = new WebContentsView({
      webPreferences: {
        partition: 'persist:walkthrough', // keeps logins between sessions
        plugins: true, // built-in PDF viewer
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    this.view.setBackgroundColor('#ffffff');
    win.contentView.addChildView(this.view);
    this.wc = this.view.webContents;
    this.area = { x: 0, y: 0, width: 800, height: 600 };
    this.preset = 'desktop';
    this.custom = null;
    this.console = [];
    this.visible = true;

    // Electron >= 35 passes a details object; older versions positional args.
    this.wc.on('console-message', (e, level, message) => {
      let lvl = level, msg = message;
      if (e && typeof e === 'object' && 'message' in e) {
        lvl = e.level;
        msg = e.message;
      }
      const name = typeof lvl === 'number' ? ['debug', 'info', 'warning', 'error'][lvl] : lvl;
      if (name === 'warning' || name === 'error') this.console.push({ type: name, text: String(msg).slice(0, 500) });
      if (this.console.length > 200) this.console.shift();
    });
    this.wc.on('did-start-navigation', (_e, _url, inPage, isMain) => {
      if (isMain && !inPage) this.console = [];
    });
    const changed = () => this.onChange(this.info());
    for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-start-loading', 'did-stop-loading'])
      this.wc.on(ev, changed);
    this.wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
      if (isMain && code !== -3) this.console.push({ type: 'error', text: `load failed: ${desc} (${code}) ${url}` });
    });
    // Links that open new windows load in the same pane instead.
    this.wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) this.wc.loadURL(url);
      return { action: 'deny' };
    });
  }

  info() {
    return {
      url: this.wc.getURL(),
      title: this.wc.getTitle(),
      loading: this.wc.isLoading(),
      canGoBack: this.wc.navigationHistory.canGoBack(),
      canGoForward: this.wc.navigationHistory.canGoForward(),
      viewport: this.viewportName(),
    };
  }

  viewportName() {
    if (this.custom) return this.custom.width + 'x' + this.custom.height;
    return this.preset;
  }

  // -- layout --------------------------------------------------------------

  setArea(rect) {
    this.area = {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.max(0, Math.round(rect.width)),
      height: Math.max(0, Math.round(rect.height)),
    };
    this.layout();
  }

  layout() {
    const a = this.area;
    const size = this.custom || PRESETS[this.preset];
    let b = { ...a };
    if (size) {
      const pad = 16;
      const w = Math.min(size.width, a.width - pad * 2);
      const h = Math.min(size.height, a.height - pad * 2);
      b = { x: a.x + Math.round((a.width - w) / 2), y: a.y + pad, width: Math.max(w, 0), height: Math.max(h, 0) };
    }
    this.view.setBounds(b);
    this.bounds = b;
  }

  setVisible(v) {
    this.visible = v;
    this.view.setVisible(v);
  }

  setViewport(v) {
    v = String(v || 'desktop').toLowerCase();
    if (PRESETS.hasOwnProperty(v)) {
      this.preset = v;
      this.custom = null;
    } else {
      const m = v.match(/^(\d+)x(\d+)$/);
      if (!m) throw new Error('viewport must be desktop, tablet, mobile or WxH');
      this.custom = { width: +m[1], height: +m[2] };
    }
    this.layout();
    this.onChange(this.info());
    return { viewport: this.viewportName(), size: { width: this.bounds.width, height: this.bounds.height } };
  }

  // -- navigation ----------------------------------------------------------

  resolve(url, base) {
    if (/^[a-z]+:/i.test(url)) return url;
    if (url.startsWith('/') || url.startsWith('?') || url.startsWith('#')) {
      const from = this.wc.getURL();
      const b = /^https?:/.test(from) ? from : base;
      if (!b) throw new Error('relative path but no base URL: give a full URL');
      return new URL(url, b).toString();
    }
    return 'http://' + url;
  }

  async goto(url, base) {
    const u = this.resolve(url, base);
    this.console = [];
    try {
      await this.wc.loadURL(u);
    } catch (e) {
      // ERR_ABORTED happens on client-side redirects; the page still loads.
      if (!/ERR_ABORTED/.test(String(e))) throw e;
    }
    await this.settle();
    return this.info();
  }

  async back() {
    if (this.wc.navigationHistory.canGoBack()) this.wc.navigationHistory.goBack();
    await this.settle();
    return this.info();
  }

  async forward() {
    if (this.wc.navigationHistory.canGoForward()) this.wc.navigationHistory.goForward();
    await this.settle();
    return this.info();
  }

  async reload() {
    this.wc.reload();
    await this.settle();
    return this.info();
  }

  // Wait for the page to stop loading, then a short quiet period for
  // client-side rendering to finish.
  async settle(max = 8000) {
    const t0 = Date.now();
    while (this.wc.isLoading() && Date.now() - t0 < max) await sleep(100);
    await sleep(400);
  }

  // -- capture -------------------------------------------------------------

  async screenshot(file, { full = false } = {}) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let png;
    if (full) png = await this.fullPage();
    else png = (await this.wc.capturePage()).toPNG();
    fs.writeFileSync(file, png);
    return { path: file, ...this.info() };
  }

  // Scroll through the page so lazy-loaded images and on-scroll animations
  // render, wait for images, then return to where the user was.
  async primeForFullPage() {
    await this.wc.executeJavaScript(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const startY = scrollY;
      for (const img of document.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager';
      const step = Math.max(200, innerHeight * 0.8);
      for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 40; y += step, i++) {
        scrollTo(0, y);
        await sleep(120);
      }
      scrollTo(0, document.documentElement.scrollHeight);
      await sleep(200);
      const pending = [...document.images].filter((im) => !im.complete);
      await Promise.race([
        Promise.all(pending.map((im) => new Promise((r) => { im.onload = im.onerror = r; }))),
        sleep(3000),
      ]);
      scrollTo(0, startY);
      await sleep(250);
    })()`, true);
  }

  async fullPage() {
    await this.primeForFullPage().catch(() => {});
    const dbg = this.wc.debugger;
    const attached = dbg.isAttached();
    if (!attached) dbg.attach('1.3');
    try {
      const m = await dbg.sendCommand('Page.getLayoutMetrics');
      const size = m.cssContentSize || m.contentSize;
      const width = Math.ceil(size.width);
      const height = Math.min(Math.ceil(size.height), 16000);
      const r = await dbg.sendCommand('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height, scale: 1 },
      });
      return Buffer.from(r.data, 'base64');
    } finally {
      if (!attached) dbg.detach();
    }
  }

  async crop(rect, file) {
    // Include some surroundings, and keep the crop from being a thin strip
    // (a full-width heading would otherwise be 1000x40).
    const b = this.bounds;
    let w = rect.width + 48, h = rect.height + 48;
    h = Math.max(h, w / 3);
    w = Math.max(w, h / 2);
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    const r = { x: Math.max(0, Math.floor(cx - w / 2)), y: Math.max(0, Math.floor(cy - h / 2)) };
    r.width = Math.max(1, Math.min(b.width - r.x, Math.ceil(w)));
    r.height = Math.max(1, Math.min(b.height - r.y, Math.ceil(h)));
    const img = await this.wc.capturePage(r);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, img.toPNG());
    return { path: file, thumb: img.resize({ width: Math.min(240, r.width) }).toDataURL() };
  }

  // -- interaction ---------------------------------------------------------

  async locate({ selector, text }) {
    const r = await this.wc.executeJavaScript(`(${LOCATE.toString()})(${JSON.stringify({ selector, text })})`);
    if (!r) throw new Error('element not found: ' + (text ? 'text "' + text + '"' : selector));
    return r;
  }

  async click(q) {
    const r = await this.locate(q);
    await sleep(120); // let scrollIntoView settle
    const x = Math.round(r.x), y = Math.round(r.y);
    this.wc.sendInputEvent({ type: 'mouseMove', x, y });
    this.wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    this.wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    await this.settle(5000);
    return { clicked: r.desc, ...this.info() };
  }

  async fill({ selector, text, value }) {
    const r = await this.locate({ selector, text });
    await this.wc.executeJavaScript(
      `(() => { const el = document.elementFromPoint(${r.x}, ${r.y}); const t = el && (el.closest('input,textarea,[contenteditable]') || el); if (t) { t.focus(); if (t.select) t.select(); } })()`
    );
    this.wc.insertText(String(value));
    return { filled: r.desc, ...this.info() };
  }

  async press(key) {
    const keyCode = key.length === 1 ? key : key[0].toUpperCase() + key.slice(1);
    this.wc.sendInputEvent({ type: 'keyDown', keyCode });
    if (key.length === 1) this.wc.sendInputEvent({ type: 'char', keyCode });
    this.wc.sendInputEvent({ type: 'keyUp', keyCode });
    await this.settle(3000);
    return this.info();
  }

  async scroll(direction) {
    const js = {
      up: 'window.scrollBy(0, -innerHeight * 0.8)',
      down: 'window.scrollBy(0, innerHeight * 0.8)',
      top: 'window.scrollTo(0, 0)',
      bottom: 'window.scrollTo(0, document.documentElement.scrollHeight)',
    }[direction];
    if (!js) throw new Error('direction must be up, down, top or bottom');
    await this.wc.executeJavaScript(js);
    await sleep(300);
    return { scrollY: await this.wc.executeJavaScript('scrollY'), ...this.info() };
  }

  async links(all = false) {
    const links = await this.wc.executeJavaScript(`(() => {
      const out = [], seen = new Set();
      for (const a of document.querySelectorAll('a[href]')) {
        let u; try { u = new URL(a.href); } catch { continue; }
        if (!/^https?:$/.test(u.protocol)) continue;
        if (!${!!all} && u.host !== location.host) continue;
        u.hash = '';
        if (seen.has(u.href)) continue;
        seen.add(u.href);
        out.push({ url: u.href, text: (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 80) });
      }
      return out;
    })()`);
    return { from: this.wc.getURL(), count: links.length, links };
  }

  takeConsole() {
    const m = this.console;
    this.console = [];
    return { count: m.length, messages: m };
  }

  async evaluate(js) {
    return { result: await this.wc.executeJavaScript(js, true) };
  }

  async text(max = 20000) {
    const t = await this.wc.executeJavaScript('document.body ? document.body.innerText : ""');
    return { length: t.length, text: t.slice(0, max), truncated: t.length > max };
  }

  // Let the user click an element on the page. Resolves with its details,
  // or null if they press Escape.
  async pick() {
    this.wc.focus();
    return this.wc.executeJavaScript(`(${PICKER.toString()})()`, true);
  }

  cancelPick() {
    this.wc.executeJavaScript('window.__walkthroughCancelPick && window.__walkthroughCancelPick()').catch(() => {});
  }
}

// Runs in the page. Finds an element by CSS selector or by visible text,
// scrolls it into view and returns its centre in viewport coordinates.
function LOCATE(q) {
  let el = null;
  if (q.selector) el = document.querySelector(q.selector);
  else if (q.text) {
    const want = q.text.trim().toLowerCase();
    const sel = 'a,button,[role=button],input[type=submit],input[type=button],summary,label,[onclick],[tabindex],input,textarea,select,h1,h2,h3,h4,li,span,div,p';
    let best = null, bestLen = 1e9;
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const t = (e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').trim().toLowerCase();
      if (!t.includes(want)) continue;
      const interactive = e.matches('a,button,[role=button],input,textarea,select,summary,label');
      const len = t.length - (interactive ? 1e6 : 0);
      if (len < bestLen) { best = e; bestLen = len; }
    }
    el = best;
  }
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  const label = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, desc: el.tagName.toLowerCase() + (label ? ' "' + label + '"' : '') };
}

// Runs in the page: hover highlight + click to choose an element.
function PICKER() {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    const tag = document.createElement('div');
    box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #f59e0b;background:rgba(245,158,11,.12);border-radius:3px;transition:all .05s';
    tag.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;background:#111;color:#fff;font:12px/1.4 system-ui;padding:2px 6px;border-radius:3px';
    document.documentElement.append(box, tag);
    let cur = null;
    const sel = (el) => {
      if (el.id) return '#' + CSS.escape(el.id);
      const parts = [];
      for (let e = el; e && e.nodeType === 1 && parts.length < 5; e = e.parentElement) {
        if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break; }
        let p = e.tagName.toLowerCase();
        const cls = [...e.classList].filter((c) => /^[a-zA-Z][\w-]{1,30}$/.test(c)).slice(0, 2);
        if (cls.length) p += '.' + cls.join('.');
        const sib = e.parentElement ? [...e.parentElement.children].filter((c) => c.tagName === e.tagName) : [];
        if (sib.length > 1) p += ':nth-of-type(' + (sib.indexOf(e) + 1) + ')';
        parts.unshift(p);
      }
      return parts.join(' > ');
    };
    const move = (ev) => {
      cur = ev.target;
      const r = cur.getBoundingClientRect();
      Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      tag.textContent = cur.tagName.toLowerCase() + (cur.classList[0] ? '.' + cur.classList[0] : '');
      Object.assign(tag.style, { left: r.left + 'px', top: Math.max(0, r.top - 22) + 'px' });
    };
    const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); };
    const done = (v) => {
      removeEventListener('mousemove', move, true);
      for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) removeEventListener(t, block, true);
      removeEventListener('keydown', key, true);
      box.remove(); tag.remove();
      delete window.__walkthroughCancelPick;
      resolve(v);
    };
    const block = (ev) => {
      stop(ev);
      if (ev.type !== 'click' || !cur) return;
      const r = cur.getBoundingClientRect();
      done({
        selector: sel(cur),
        tag: cur.tagName.toLowerCase(),
        text: (cur.innerText || cur.value || cur.getAttribute('aria-label') || cur.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 160),
        rect: { x: r.left, y: r.top, width: r.width, height: r.height },
      });
    };
    const key = (ev) => { if (ev.key === 'Escape') { stop(ev); done(null); } };
    addEventListener('mousemove', move, true);
    for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) addEventListener(t, block, true);
    addEventListener('keydown', key, true);
    window.__walkthroughCancelPick = () => done(null);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { Site, PRESETS };
