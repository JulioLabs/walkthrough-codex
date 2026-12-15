// Walkthrough studio: main process.
//
// Launched by `walkthrough open` (bin/walkthrough) from the user's Codex
// session. The app has no AI and no credentials of its own: every reply in
// the chat panel comes from that Codex session via the bridge.

const { app, BrowserWindow, ipcMain, clipboard, shell, Menu } = require('electron');

// Machines without a GPU (CI runners, some VMs) fail screenshots with
// "UnknownVizError". WALKTHROUGH_DISABLE_GPU=1 switches to software rendering.
if (process.env.WALKTHROUGH_DISABLE_GPU === '1') app.disableHardwareAcceleration();
const fs = require('fs');
const path = require('path');
const { Session } = require('./lib/session');
const { Site } = require('./lib/site');
const { Bridge } = require('./lib/bridge');

const args = parseArgs(process.argv.slice(app.isPackaged ? 1 : 2));
const TOKEN = process.env.WALKTHROUGH_TOKEN || '';
delete process.env.WALKTHROUGH_TOKEN;

let win, site, session, bridge;
let finishing = false;
let chatLog = [];
let activityText = '';
let lastActivity = {};

app.setName('Codex Walkthrough');

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 900,
    minHeight: 600,
    title: 'Codex Walkthrough',
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  site = new Site(win, { onChange: (info) => send('site', info) });

  if (args.session) {
    session = new Session(args.session, { url: args.url, project: args.project, brief: args.brief });
    loadChat();
    if (args.viewport) site.setViewport(args.viewport);
    // Load the first page before the bridge comes up, so `open` reports it.
    const start = args.url || session.s.target;
    const cur = session.screen(session.s.current);
    const first = (cur && cur.url && site.resolve(cur.url, session.s.target)) || start;
    if (first) {
      const load = site.goto(first, session.s.target).catch((e) => system('Could not load ' + first + ': ' + e.message));
      await Promise.race([load, new Promise((r) => setTimeout(r, 10000))]);
    }
    if (args.socket && TOKEN) {
      bridge = new Bridge({ socket: args.socket, token: TOKEN, handlers: codexHandlers(), onActivity: (a) => {
        lastActivity = a;
        if (a.listening) activityText = '';
        pushCodexState();
      } });
      await bridge.start();
    }
  } else {
    site.setVisible(false);
  }

  win.on('close', (e) => {
    if (!session || !bridge || !bridge.connected || finishing || session.s.finished) return;
    // First close = "finish": give Codex the chance to write the summary.
    e.preventDefault();
    requestFinish('window closed');
  });
  win.on('closed', () => app.quit());

  await win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  setInterval(pushCodexState, 2000);
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  if (bridge) bridge.stop();
  if (args.active) {
    try {
      const a = JSON.parse(fs.readFileSync(args.active, 'utf8'));
      if (a.socket === args.socket) fs.unlinkSync(args.active);
    } catch {}
  }
});

// -- UI -> main ----------------------------------------------------------------

ipcMain.handle('ui:init', () => ({
  mode: session ? 'session' : 'welcome',
  state: session ? session.s : null,
  dir: session ? session.dir : null,
  site: site.info(),
  chat: chatLog,
}));

ipcMain.on('ui:area', (_e, rect) => site.setArea(rect));
ipcMain.on('ui:site-visible', (_e, v) => site.setVisible(!!v && !!session));

ipcMain.handle('ui:send', (_e, { text, pin }) => {
  text = String(text || '').trim();
  if (!bridge || bridge.pendingFinish || (!text && !pin)) return;
  const sc = currentScreen();
  const msg = { role: 'user', text, pin: pin ? { selector: pin.selector, text: pin.text, thumb: pin.thumb, path: pin.path } : null };
  addChat(msg);
  bridge.push({
    type: 'message',
    text,
    pin: pin ? { selector: pin.selector, element_text: pin.text, tag: pin.tag, screenshot: pin.path } : undefined,
    screen: sc,
    url: site.wc.getURL(),
  });
});

ipcMain.handle('ui:nav', async (_e, { action, n }) => {
  if (!bridge || bridge.pendingFinish) return;
  const s = session.s;
  let target = null;
  if (action === 'next') target = (s.current || 0) + 1;
  else if (action === 'back') target = (s.current || 1) - 1;
  else if (action === 'goto') target = Number(n);
  const sc = session.screen(target);
  if (!sc) {
    bridge.push({ type: 'nav', action, note: action === 'next' ? 'already at the last screen' : 'no such screen', screen: currentScreen() });
    return;
  }
  session.setCurrent(sc.n);
  send('state', session.s);
  let navigated = false;
  if (sc.url && !(sc.steps && sc.steps.length)) {
    try {
      await site.goto(sc.url, s.target);
      navigated = true;
    } catch {}
  }
  system(`→ Screen ${sc.n}/${s.screens.length} · ${sc.name}`);
  bridge.push({ type: 'nav', action, screen: currentScreen(), navigated, url: site.wc.getURL() });
});

ipcMain.handle('ui:browser', async (_e, { action, url }) => {
  if (action === 'back') return site.back();
  if (action === 'forward') return site.forward();
  if (action === 'reload') return site.reload();
  if (action === 'go' && url) return site.goto(url, session && session.s.target);
});

ipcMain.handle('ui:viewport', (_e, v) => {
  const r = site.setViewport(v);
  return r;
});

ipcMain.handle('ui:pin', async () => {
  const picked = await site.pick();
  if (!picked) return null;
  const file = session.shotPath('pin');
  const crop = await site.crop(picked.rect, file);
  return { ...picked, path: crop.path, thumb: crop.thumb };
});
ipcMain.on('ui:pin-cancel', () => site.cancelPick());

ipcMain.handle('ui:feedback', (_e, { op, id, fields }) => {
  if (op === 'update') session.updateFeedback(id, fields);
  if (op === 'remove') session.removeFeedback(id);
  send('state', session.s);
  bridge.push({ type: 'backlog_edit', op, id, fields: fields || null, note: 'The user edited the backlog directly in the app; no action needed unless relevant.' });
});

ipcMain.handle('ui:finish', () => requestFinish('finish button'));
ipcMain.on('ui:copy', (_e, text) => clipboard.writeText(String(text)));
ipcMain.on('ui:open-folder', () => session && shell.openPath(session.dir));
ipcMain.on('ui:quit', () => app.quit());

// -- Codex -> app (via bridge) ------------------------------------------------

function codexHandlers() {
  const base = () => session.s.target;
  const shot = async ({ path: p, full, label, screen }) => {
    const file = p ? path.resolve(session.s.project || process.cwd(), p) : session.shotPath(label);
    const r = await site.screenshot(file, { full: !!full });
    const n = screen != null ? Number(screen) : !label ? session.s.current : null;
    if (n && session.screen(n)) {
      session.updateScreen(n, { screenshot: file });
      send('state', session.s);
    }
    return r;
  };
  return {
    snapshot: () => ({ screen: currentScreen(), url: site.wc.getURL(), queued: bridge ? bridge.events.length : 0 }),

    hello: () => ({
      session: session.dir,
      target: session.s.target,
      brief: session.s.brief,
      project: session.s.project,
      resumed: session.s.screens.length > 0,
      progress: session.summary(),
      screen: currentScreen(),
      site: site.info(),
    }),

    say: ({ text }) => {
      if (!text || !String(text).trim()) throw new Error('nothing to say');
      addChat({ role: 'codex', text: String(text) });
      setActivity('');
      return { shown: true };
    },

    activity: ({ text }) => {
      setActivity(String(text || ''));
      return {};
    },

    set: (fields) => {
      session.set(fields);
      send('state', session.s);
      return { state: pick(session.s, ['target', 'brief', 'scope', 'focus', 'changes', 'git']) };
    },

    plan: ({ screens }) => {
      if (!Array.isArray(screens)) throw new Error('screens must be an array of {name, url, steps?}');
      session.setPlan(screens);
      send('state', session.s);
      return { screens: session.s.screens.map((x) => pick(x, ['n', 'name', 'url', 'status'])) };
    },

    add_screen: ({ name, url, steps, after }) => {
      if (!name) throw new Error('name is required');
      const sc = session.addScreen({ name, url, steps, after: after != null ? after : session.s.current || undefined });
      send('state', session.s);
      return { screen: sc };
    },

    update_screen: ({ n, ...fields }) => {
      const sc = session.updateScreen(n, fields);
      send('state', session.s);
      return { screen: sc };
    },

    current: async ({ n, navigate }) => {
      const sc = session.setCurrent(n);
      send('state', session.s);
      if (navigate !== false && sc.url) await site.goto(sc.url, base());
      return { screen: currentScreen(), site: site.info() };
    },

    // One call per screen: (optionally) make screen N current and navigate
    // to it, then screenshot it and collect console errors.
    show: async ({ n, full, navigate }) => {
      let sc = n != null ? session.screen(n) : session.screen(session.s.current);
      if (n != null && !sc) throw new Error('no screen ' + n);
      if (sc) {
        const changed = session.s.current !== sc.n;
        session.setCurrent(sc.n);
        send('state', session.s);
        if (sc.url && navigate !== false) {
          const want = site.resolve(sc.url, base());
          const here = site.wc.getURL();
          if (changed || stripHash(here) !== stripHash(want)) await site.goto(want, base());
        }
        if (changed) system(`→ Screen ${sc.n}/${session.s.screens.length} · ${sc.name}`);
      }
      const r = await shot({ full });
      return { screen: currentScreen(), screenshot: r.path, console: site.takeConsole().messages, site: site.info() };
    },

    goto: ({ url }) => site.goto(url, base()),
    back: () => site.back(),
    forward: () => site.forward(),
    reload: () => site.reload(),
    screenshot: shot,
    click: ({ selector, text }) => site.click({ selector, text }),
    fill: ({ selector, text, value }) => site.fill({ selector, text, value }),
    press: ({ key }) => site.press(key),
    scroll: ({ direction }) => site.scroll(direction),
    links: ({ all }) => site.links(all),
    console: () => site.takeConsole(),
    eval: ({ js }) => site.evaluate(js),
    text: ({ max }) => site.text(max),
    info: () => ({ site: site.info(), screen: currentScreen() }),
    viewport: ({ size }) => {
      const r = site.setViewport(size);
      send('viewport', r.viewport);
      return r;
    },

    feedback_add: (f) => {
      const item = session.addFeedback(f);
      send('state', session.s);
      send('flash', item.id);
      return { item };
    },
    feedback_update: ({ id, ...fields }) => {
      const item = session.updateFeedback(id, fields);
      send('state', session.s);
      return { item };
    },
    feedback_remove: ({ id }) => {
      session.removeFeedback(id);
      send('state', session.s);
      return { removed: id };
    },
    feedback_list: () => ({ feedback: session.s.feedback, progress: session.summary() }),
    state: () => ({ state: session.s, dir: session.dir }),

    // Development only (WALKTHROUGH_DEBUG=1): script the app's own UI and
    // capture it, for automated tests.
    ...(process.env.WALKTHROUGH_DEBUG === '1'
      ? {
          debug_ui: async ({ js, shot }) => {
            const result = js ? await win.webContents.executeJavaScript(js, true) : null;
            if (shot) fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
            return { result, shot };
          },
        }
      : {}),

    close: ({ message }) => {
      session.finish();
      if (message) addChat({ role: 'codex', text: String(message) });
      send('closing', true);
      setTimeout(() => {
        finishing = true;
        app.quit();
      }, 1500);
      return { closing: true, session: session.dir };
    },
  };
}

// -- helpers -------------------------------------------------------------------

function requestFinish(reason) {
  if (finishing) return app.quit();
  if (!bridge || !bridge.connected) {
    finishing = true;
    if (session) session.finish();
    return app.quit();
  }
  if (session.s.finished) return app.quit();
  if (bridge.pendingFinish) {
    // Second request: the user really wants out.
    finishing = true;
    session.finish();
    return app.quit();
  }
  bridge.pendingFinish = true;
  send('finishing', true);
  system('Finishing — Codex is writing the summary. Close again to quit without waiting.');
  bridge.push({ type: 'finish', reason, progress: session.summary() });
}

function currentScreen() {
  if (!session) return null;
  const sc = session.screen(session.s.current);
  if (!sc) return null;
  return { n: sc.n, of: session.s.screens.length, name: sc.name, url: sc.url, steps: sc.steps };
}

function addChat(m) {
  const msg = { ...m, at: new Date().toISOString() };
  chatLog.push(msg);
  if (chatLog.length > 500) chatLog.shift();
  send('chat', msg);
  if (session) {
    const { thumb, ...pinNoThumb } = msg.pin || {};
    const row = { ...msg, pin: msg.pin ? pinNoThumb : undefined };
    fs.appendFileSync(path.join(session.dir, 'chat.jsonl'), JSON.stringify(row) + '\n');
  }
}

function loadChat() {
  try {
    const lines = fs.readFileSync(path.join(session.dir, 'chat.jsonl'), 'utf8').trim().split('\n');
    chatLog = lines.slice(-200).map((l) => JSON.parse(l));
  } catch {
    chatLog = [];
  }
}

function system(text) {
  addChat({ role: 'system', text });
}

function setActivity(t) {
  activityText = t;
  pushCodexState();
}

function pushCodexState() {
  const a = lastActivity;
  const now = Date.now();
  let state = 'connecting';
  if (a.connected) state = a.listening ? 'listening' : 'working';
  const quietFor = a.lastCall ? Math.round((now - a.lastCall) / 1000) : null;
  send('codex', {
    state,
    queued: a.queued || 0,
    activity: state === 'working' ? activityText : '',
    // Working but silent for a while: Codex is probably showing a
    // permission prompt (or the user interrupted it) in the terminal.
    stalled: state === 'working' && quietFor != null && quietFor > 25,
    quietFor,
  });
}

function send(ch, data) {
  if (win && !win.isDestroyed()) win.webContents.send(ch, data);
}

function stripHash(u) {
  return String(u || '').replace(/#.*$/, '').replace(/\/$/, '');
}

function pick(o, keys) {
  const r = {};
  for (const k of keys) r[k] = o[k];
  return r;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    out[k] = v;
  }
  return out;
}
