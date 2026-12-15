// Session state for one review: the screen plan, progress and feedback.
// The app owns the files on disk, so they are always well formed:
//   <dir>/session.json   machine-readable state (lets a review resume)
//   <dir>/feedback.md    human-readable backlog, regenerated on every change
//   <dir>/screenshots/   screen and pin captures

const fs = require('fs');
const path = require('path');

const PRIORITIES = ['P1', 'P2', 'P3'];
const TYPES = ['bug', 'ux', 'visual', 'copy', 'a11y', 'perf', 'feature', 'question'];

class Session {
  constructor(dir, init = {}) {
    this.dir = path.resolve(dir);
    fs.mkdirSync(path.join(this.dir, 'screenshots'), { recursive: true });
    const file = path.join(this.dir, 'session.json');
    if (fs.existsSync(file)) {
      this.state = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.state.finished = null; // reopening means resuming
    } else {
      this.state = {
        version: 1,
        target: init.url || null,
        project: init.project || null,
        brief: init.brief || null,
        scope: null,
        focus: null,
        started: new Date().toISOString(),
        finished: null,
        current: null, // screen number (1-based) or null
        next_id: 1,
        screens: [],
        feedback: [],
      };
    }
    this.save();
  }

  get s() {
    return this.state;
  }

  // -- screens -----------------------------------------------------------

  setPlan(screens) {
    const old = new Map(this.s.screens.map((x) => [x.url + '|' + x.name, x]));
    this.s.screens = screens.map((x, i) => {
      const prev = old.get((x.url || '') + '|' + x.name) || {};
      return {
        n: i + 1,
        name: String(x.name || x.url || 'Screen ' + (i + 1)),
        url: x.url || null,
        steps: x.steps || [],
        status: prev.status || x.status || 'pending',
        screenshot: prev.screenshot || null,
      };
    });
    if (this.s.current && this.s.current > this.s.screens.length) this.s.current = null;
    this.save();
  }

  addScreen({ name, url, steps, after }) {
    const at = after != null ? Number(after) : this.s.screens.length;
    this.s.screens.splice(at, 0, { name, url: url || null, steps: steps || [], status: 'pending', screenshot: null });
    this.renumber();
    this.save();
    return this.s.screens[at];
  }

  renumber() {
    this.s.screens.forEach((x, i) => (x.n = i + 1));
  }

  screen(n) {
    return this.s.screens.find((x) => x.n === Number(n)) || null;
  }

  setCurrent(n) {
    const sc = this.screen(n);
    if (!sc) throw new Error('no screen ' + n);
    this.s.current = sc.n;
    if (sc.status === 'pending') sc.status = 'visited';
    this.save();
    return sc;
  }

  updateScreen(n, fields) {
    const sc = this.screen(n);
    if (!sc) throw new Error('no screen ' + n);
    for (const k of ['name', 'url', 'steps', 'status', 'screenshot']) if (k in fields) sc[k] = fields[k];
    this.save();
    return sc;
  }

  // -- feedback ----------------------------------------------------------

  addFeedback(f) {
    const item = {
      id: 'F-' + this.s.next_id++,
      screen: f.screen === undefined ? this.s.current : f.screen === 'global' ? null : Number(f.screen) || null,
      priority: norm(f.priority, PRIORITIES, 'P2'),
      type: norm(f.type, TYPES, 'ux'),
      text: String(f.text || '').trim(),
      notes: f.notes ? String(f.notes).trim() : '',
      size: f.size ? String(f.size).toUpperCase() : '',
      status: 'open',
      pin: f.pin || null,
      screenshot: f.screenshot || null,
      created: new Date().toISOString(),
    };
    if (!item.text) throw new Error('feedback text is empty');
    this.s.feedback.push(item);
    this.save();
    return item;
  }

  updateFeedback(id, fields) {
    const f = this.s.feedback.find((x) => x.id === id);
    if (!f) throw new Error('no feedback ' + id);
    if ('priority' in fields) f.priority = norm(fields.priority, PRIORITIES, f.priority);
    if ('type' in fields) f.type = norm(fields.type, TYPES, f.type);
    for (const k of ['text', 'notes', 'size', 'status']) if (k in fields && fields[k] != null) f[k] = String(fields[k]);
    if ('screen' in fields) f.screen = fields.screen === 'global' ? null : Number(fields.screen) || null;
    this.save();
    return f;
  }

  removeFeedback(id) {
    const i = this.s.feedback.findIndex((x) => x.id === id);
    if (i < 0) throw new Error('no feedback ' + id);
    const [f] = this.s.feedback.splice(i, 1);
    this.save();
    return f;
  }

  // -- misc ----------------------------------------------------------------

  set(fields) {
    for (const k of ['target', 'brief', 'scope', 'focus', 'project', 'git', 'changes']) if (k in fields) this.s[k] = fields[k];
    this.save();
  }

  finish() {
    this.s.finished = new Date().toISOString();
    this.save();
  }

  shotPath(label) {
    const sc = this.screen(this.s.current);
    const base = sc ? String(sc.n).padStart(2, '0') + '-' + slug(sc.name) : 'shot';
    let p = path.join(this.dir, 'screenshots', (label ? base + '-' + slug(label) : base) + '.png');
    for (let k = 2; fs.existsSync(p); k++) p = p.replace(/(-\d+)?\.png$/, '-' + k + '.png');
    return p;
  }

  summary() {
    const counts = { P1: 0, P2: 0, P3: 0 };
    for (const f of this.s.feedback) counts[f.priority]++;
    const visited = this.s.screens.filter((x) => x.status === 'visited').length;
    return { screens: this.s.screens.length, visited, current: this.s.current, feedback: this.s.feedback.length, ...counts };
  }

  save() {
    fs.writeFileSync(path.join(this.dir, 'session.json'), JSON.stringify(this.s, null, 2));
    fs.writeFileSync(path.join(this.dir, 'feedback.md'), this.renderMarkdown());
  }

  renderMarkdown() {
    const s = this.s;
    const rel = (p) => (p ? path.relative(this.dir, p).split(path.sep).join('/') : null);
    const item = (f) => {
      let out = `- **${f.id}** · ${f.priority} · ${f.type}${f.size ? ' · ' + f.size : ''} — ${f.text}\n`;
      if (f.pin) out += `  - Element: \`${f.pin.selector}\`${f.pin.text ? ' ("' + f.pin.text.slice(0, 60) + '")' : ''}\n`;
      if (f.screenshot) out += `  - ![${f.id}](${rel(f.screenshot)})\n`;
      if (f.notes) out += `  - Notes: ${f.notes.replace(/\n/g, '\n    ')}\n`;
      out += `  - Status: ${f.status}\n`;
      return out;
    };
    let md = `# Walkthrough — ${s.target || '(no target)'}\n\n`;
    md += `- **Started:** ${s.started.replace('T', ' ').slice(0, 16)}\n`;
    if (s.brief) md += `- **Brief:** ${s.brief}\n`;
    if (s.scope) md += `- **Scope:** ${s.scope}\n`;
    if (s.changes) md += `- **Changes reviewed:** ${s.changes}\n`;
    if (s.git && s.git.commit) md += `- **Code at:** \`${s.git.commit.slice(0, 10)}\`${s.git.branch ? ' on ' + s.git.branch : ''}${s.git.dirty ? ' (+ uncommitted changes)' : ''}\n`;
    md += `- **Focus:** ${s.focus || 'not set'}\n`;
    const c = this.summary();
    md += `- **Progress:** ${c.visited}/${c.screens} screens · ${c.feedback} items (P1 ${c.P1} · P2 ${c.P2} · P3 ${c.P3})\n`;
    md += `- **Legend:** priority \`P1\` must · \`P2\` should · \`P3\` nice — type ${TYPES.map((t) => '`' + t + '`').join(' ')}\n\n`;
    const global = s.feedback.filter((f) => !f.screen);
    md += `## Global\n\n${global.length ? global.map(item).join('') : '_Nothing yet._\n'}\n`;
    for (const sc of s.screens) {
      const items = s.feedback.filter((f) => f.screen === sc.n);
      if (sc.status === 'pending' && !items.length) continue;
      md += `## ${sc.n} · ${sc.name}${sc.url ? ' — `' + sc.url + '`' : ''}${sc.status === 'skipped' ? ' (skipped)' : ''}\n\n`;
      if (sc.screenshot) md += `![${sc.name}](${rel(sc.screenshot)})\n\n`;
      md += items.length ? items.map(item).join('') + '\n' : '_No feedback._\n\n';
    }
    return md;
  }
}

function norm(v, allowed, dflt) {
  if (v == null || v === '') return dflt;
  const x = String(v).trim();
  const hit = allowed.find((a) => a.toLowerCase() === x.toLowerCase());
  if (!hit) throw new Error(`invalid value "${v}" (expected one of ${allowed.join(', ')})`);
  return hit;
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
}

module.exports = { Session, PRIORITIES, TYPES, slug };
