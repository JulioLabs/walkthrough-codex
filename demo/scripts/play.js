#!/usr/bin/env node
// Plays a scripted walkthrough against the real Walkthrough window, for demo
// recordings. Both sides are scripted so the recording is reproducible:
//   - "user" steps type into the window's chat (character by character), pin
//     elements and press the window's buttons;
//   - "codex" steps call the same CLI commands Codex uses (show, say,
//     feedback add, ...).
// Everything else (navigation, screenshots, pins, the backlog, files on disk)
// is the real app doing real work.
//
// Usage: WALKTHROUGH_DEBUG=1 node demo/scripts/play.js demo/scripts/<scenario>.json
// (record.sh sets this up inside a virtual display and records it.)

'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..');
const CLI = path.join(ROOT, 'bin', 'walkthrough');
const scenario = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
// record.sh serves demo content over http://localhost (DEMO_SERVE_URL, from
// DEMO_SERVE_ROOT) so recordings don't show local file paths. Without it,
// file:// urls are used.
const SERVE_URL = process.env.DEMO_SERVE_URL;
const SERVE_ROOT = process.env.DEMO_SERVE_ROOT;
const vars = {
  site: SERVE_URL ? SERVE_URL + '/sites/crumb-and-co' : pathToFileURL(path.join(ROOT, 'demo', 'sites', 'crumb-and-co')).href,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sub = (v) => (typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : v);
const deep = (o) => JSON.parse(JSON.stringify(o), (_k, v) => sub(v));

function cli(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(CLI, args, { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', (code) => {
      let j = {};
      try { j = JSON.parse(out); } catch {}
      if (code !== 0) return reject(new Error(`${args[0]} failed: ${out}`));
      resolve(j);
    });
    p.stdin.end(input || '');
  });
}

const ui = (js) => cli(['debug-ui', '--js', js]);

// Codex is "listening" while a wait is pending: start one before each user action.
let listening = null;
function listen() {
  if (!listening) listening = cli(['wait', '--timeout', '300']).finally(() => (listening = null));
  return listening;
}

async function typeAndSend(text) {
  await ui(`(async () => {
    const el = document.querySelector('#input');
    el.focus();
    for (const ch of ${JSON.stringify(text)}) {
      el.value += ch;
      el.dispatchEvent(new Event('input'));
      await new Promise((r) => setTimeout(r, 28 + Math.random() * 40));
    }
    return true;
  })()`);
  await sleep(450);
  await ui(`document.querySelector('#send').click(); 1`);
}

async function main() {
  for (const raw of scenario.steps) {
    const step = deep(raw);
    if (step.open) {
      await cli(['open', '--url', step.open.url, ...(step.open.viewport ? ['--viewport', step.open.viewport] : []), '--brief', scenario.brief || 'demo']);
    } else if (step.render) {
      const outDir = SERVE_ROOT ? path.join(SERVE_ROOT, 'pages') : undefined;
      const r = await cli(['render', path.join(ROOT, step.render), ...(outDir ? ['--out', outDir] : [])]);
      r.pages.forEach((p) => (vars['page' + p.n] = SERVE_URL ? `${SERVE_URL}/pages/${path.basename(p.file)}` : p.url));
    } else if (step.plan) {
      await cli(['plan', '-'], JSON.stringify(step.plan));
    } else if (step.set) {
      await cli(['set', ...Object.entries(step.set).flatMap(([k, v]) => ['--' + k, v])]);
    } else if (step.activity) {
      await cli(['activity', step.activity]);
      await sleep(step.ms || 1200);
    } else if (step.show !== undefined) {
      await cli(['activity', 'Looking at the screen…']);
      await cli(step.show === true ? ['show'] : ['show', String(step.show)]);
      await sleep(step.ms || 900);
    } else if (step.codex) {
      await sleep(step.think || 700);
      await cli(['say', '-'], step.codex);
    } else if (step.feedback) {
      const f = step.feedback;
      await cli(['feedback', 'add', ...Object.entries(f).flatMap(([k, v]) => ['--' + k, String(v)])]);
      await sleep(300);
    } else if (step.user) {
      const w = listen();
      await sleep(step.pause || 900);
      if (step.pin) {
        await ui(`document.querySelector('#pin').click(); 1`);
        await sleep(700);
        await cli(['click', '--text', step.pin]); // the user's click on the page is captured by the picker
        await sleep(900);
      }
      await typeAndSend(step.user);
      await w;
    } else if (step.next) {
      const w = listen();
      await sleep(step.pause || 900);
      await ui(`document.querySelector('#s-next').click(); 1`);
      await w;
    } else if (step.tab) {
      await sleep(step.pause || 600);
      await ui(`document.querySelector('[data-tab="${step.tab}"]').click(); 1`);
      await sleep(step.ms || 2500);
    } else if (step.scroll) {
      await cli(['scroll', step.scroll]);
      await sleep(step.ms || 800);
    } else if (step.finish) {
      const w = listen();
      await sleep(step.pause || 900);
      await ui(`window.confirm = () => true; document.querySelector('#finish').click(); 1`);
      await w;
    } else if (step.close) {
      await sleep(step.pause || 800);
      await cli(['close', '--message', step.close]);
      await sleep(2200);
    } else if (step.sleep) {
      await sleep(step.sleep);
    }
  }
}

main().catch((e) => {
  console.error(e.message);
  cli(['close']).catch(() => {}).finally(() => process.exit(1));
});
