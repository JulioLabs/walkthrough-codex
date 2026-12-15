// Walkthrough UI (renderer). Talks to the main process via window.studio.
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const S = window.studio;

let state = null;
let pin = null;
let picking = false;
let codex = { state: 'connecting' };
let finishing = false;
let sessionDir = '';

// ---------------------------------------------------------------- layout

const area = $('#site-area');
function reportArea() {
  const r = area.getBoundingClientRect();
  S.setArea({ x: r.left, y: r.top, width: r.width, height: r.height });
}
new ResizeObserver(reportArea).observe(area);
addEventListener('resize', reportArea);

// Drag the divider to resize the panel. The site view is a native layer on
// top of the page, so mouse events stop at its edge; capture the pointer.
const divider = $('#divider');
divider.addEventListener('pointerdown', (e) => {
  divider.setPointerCapture(e.pointerId);
  divider.classList.add('drag');
  const move = (ev) => {
    const w = Math.min(Math.max(innerWidth - ev.clientX, 340), innerWidth - 420);
    document.documentElement.style.setProperty('--panel', w + 'px');
    reportArea();
  };
  const up = () => {
    divider.classList.remove('drag');
    divider.removeEventListener('pointermove', move);
    divider.removeEventListener('pointerup', up);
    localStorage.setItem('panel', getComputedStyle(document.documentElement).getPropertyValue('--panel'));
  };
  divider.addEventListener('pointermove', move);
  divider.addEventListener('pointerup', up);
});
const savedPanel = localStorage.getItem('panel');
if (savedPanel) document.documentElement.style.setProperty('--panel', savedPanel);

// ---------------------------------------------------------------- init

S.init().then((init) => {
  if (init.mode === 'welcome') {
    $('#welcome').hidden = false;
    S.setSiteVisible(false);
    return;
  }
  state = init.state;
  sessionDir = init.dir;
  renderAll();
  renderSite(init.site);
  for (const m of init.chat) addMsg(m, false);
  if (!init.chat.length) {
    $('#chat').innerHTML = '<div class="empty" id="chat-empty">Codex will show each screen here.<br>Type what you would change, pin elements, and use ‹ › to move between screens.</div>';
  }
  scrollChat(false);
  reportArea();
  $('#input').focus();
});

// ---------------------------------------------------------------- events from main

S.on.state((s) => {
  state = s;
  renderAll();
});
S.on.site(renderSite);
S.on.chat((m) => {
  const stick = nearBottom();
  addMsg(m, true);
  if (stick || m.role === 'user') scrollChat(true);
  else $('#jump').hidden = false;
});
S.on.codex((c) => {
  codex = c;
  renderStatus();
});
S.on.flash((id) => {
  const el = document.querySelector(`[data-id="${id}"]`);
  if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  const tab = $('[data-tab="backlog"]');
  tab.animate([{ color: '#f59e0b' }, { color: '' }], { duration: 1200 });
});
S.on.viewport((v) => setVpButtons(v));
S.on.finishing(lockForFinish);

// After Finish, the review is over: no more messages, pins or navigation.
function lockForFinish() {
  finishing = true;
  if (picking) S.cancelPin();
  clearPin();
  $('#finish').disabled = true;
  $('#finish').textContent = 'Finishing…';
  const input = $('#input');
  input.value = '';
  input.disabled = true;
  input.placeholder = 'Review finished. Codex is writing the summary…';
  for (const id of ['#send', '#pin', '#s-next', '#s-back', '#s-title']) $(id).disabled = true;
  $('#composer').classList.add('locked');
  $('#plan').classList.add('locked');
  renderStatus();
}
S.on.closing(() => {
  S.setSiteVisible(false);
  $('#closing-dir').textContent = sessionDir;
  $('#closing').hidden = false;
});

// ---------------------------------------------------------------- rendering

function renderAll() {
  if (!state) return;
  const host = (() => { try { return new URL(state.target).host; } catch { return state.target || ''; } })();
  $('#target').textContent = host ? '· ' + host : '';
  renderStepper();
  renderPlan();
  renderBacklog();
}

function renderStepper() {
  const n = state.screens.length;
  const cur = state.screens.find((x) => x.n === state.current);
  $('#s-count').textContent = n ? (cur ? `Screen ${cur.n} of ${n}` : `${n} screens planned`) : 'No plan yet';
  $('#s-name').textContent = cur ? cur.name : n ? 'Not started' : 'Codex is preparing the plan';
  $('#s-back').disabled = finishing || !cur || cur.n <= 1;
  $('#s-next').disabled = finishing || !n || (cur && cur.n >= n);
  const visited = state.screens.filter((x) => x.status !== 'pending').length;
  $('#progress-bar').style.width = n ? (visited / n) * 100 + '%' : '0';
}

function renderPlan() {
  const ol = $('#plan');
  if (!state.screens.length) {
    ol.innerHTML = '<div class="empty">No screen plan yet.</div>';
    return;
  }
  ol.innerHTML = '';
  for (const sc of state.screens) {
    const count = state.feedback.filter((f) => f.screen === sc.n).length;
    const li = document.createElement('li');
    li.className = sc.n === state.current ? 'cur' : '';
    li.innerHTML = `<span class="st ${sc.status}">${sc.status === 'visited' ? '✓' : sc.status === 'skipped' ? '–' : sc.n}</span>
      <div class="nm"><div>${md.esc(sc.name)}</div>${sc.url ? `<div class="url">${md.esc(sc.url)}</div>` : ''}</div>
      ${count ? `<span class="n-fb">${count} item${count > 1 ? 's' : ''}</span>` : ''}`;
    li.onclick = () => { if (!finishing) S.nav('goto', sc.n); };
    ol.append(li);
  }
}

function renderBacklog() {
  const fb = state.feedback;
  $('#b-count').textContent = fb.length;
  const box = $('#backlog');
  if (!fb.length) {
    box.innerHTML = '<div class="empty">Nothing logged yet.<br>Your feedback appears here as Codex logs it.</div>';
    return;
  }
  const groups = new Map();
  for (const f of fb) {
    const k = f.screen || 0;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  box.innerHTML = '';
  const keys = [...groups.keys()].sort((a, b) => a - b);
  for (const k of keys) {
    const sc = state.screens.find((x) => x.n === k);
    const g = document.createElement('div');
    g.className = 'group';
    g.innerHTML = `<h5>${k ? md.esc(`${k} · ${sc ? sc.name : 'Screen ' + k}`) : 'Global'}</h5>`;
    for (const f of groups.get(k)) {
      const el = document.createElement('div');
      el.className = 'item';
      el.dataset.id = f.id;
      el.innerHTML = `<span class="id">${f.id}</span>
        <div><div class="text">${md.esc(f.text)}</div>${f.notes ? `<div class="notes">${md.esc(f.notes)}</div>` : ''}
          <div class="meta"><button class="pill ${f.priority}" title="Click to change priority">${f.priority}</button><span class="pill">${f.type}</span>${f.size ? `<span class="pill">size ${md.esc(f.size)}</span>` : ''}${f.pin ? '<span class="pill">📌</span>' : ''}</div></div>
        <button class="icon x" title="Remove">×</button>`;
      el.querySelector('.pill.' + f.priority).onclick = () => {
        const next = { P1: 'P2', P2: 'P3', P3: 'P1' }[f.priority];
        S.feedback('update', f.id, { priority: next });
      };
      el.querySelector('.x').onclick = () => {
        if (confirm(`Remove ${f.id}?`)) S.feedback('remove', f.id);
      };
      g.append(el);
    }
    box.append(g);
  }
}

function renderSite(info) {
  if (!info) return;
  if (document.activeElement !== $('#addr')) $('#addr').value = info.url || '';
  $('#loading').hidden = !info.loading;
  $('#b-back').disabled = !info.canGoBack;
  $('#b-fwd').disabled = !info.canGoForward;
  $('#site-empty').textContent = info.url ? '' : 'Loading…';
  if (info.viewport) setVpButtons(info.viewport);
}

function setVpButtons(v) {
  for (const b of $$('#vp button')) b.classList.toggle('on', b.dataset.vp === v);
}

function renderStatus() {
  const st = $('#status');
  st.className = codex.state;
  let t = {
    connecting: 'Waiting for Codex to connect…',
    listening: 'Codex is listening',
    working: 'Codex is working',
  }[codex.state];
  if (codex.queued && codex.state !== 'listening') t += ` · ${codex.queued} message${codex.queued > 1 ? 's' : ''} queued`;
  if (finishing) t = 'Codex is writing the summary…';
  $('#status-text').textContent = t;
  $('#stalled').hidden = !codex.stalled;
  renderTyping();
}

function addMsg(m, live) {
  const empty = $('#chat-empty');
  if (empty) empty.remove();
  const el = document.createElement('div');
  el.className = 'msg ' + m.role + (live ? ' new' : '');
  if (m.role === 'system') el.textContent = m.text;
  else {
    let html = '';
    if (m.role === 'codex') html += '<div class="who">Codex</div>';
    if (m.pin) html += `<div class="pin">${m.pin.thumb ? `<img src="${m.pin.thumb}" alt="">` : '📌'}<code>${md.esc(m.pin.selector || '')}</code></div>`;
    html += m.role === 'codex' ? md.render(m.text) : `<p>${md.esc(m.text).replace(/\n/g, '<br>')}</p>`;
    el.innerHTML = html;
  }
  $('#chat').insertBefore(el, typingEl.isConnected ? typingEl : null);
}

const chatBox = $('#tab-chat');
function nearBottom() {
  return chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 80;
}
function scrollChat(smooth) {
  chatBox.scrollTo({ top: chatBox.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  $('#jump').hidden = true;
}
chatBox.addEventListener('scroll', () => {
  if (nearBottom()) $('#jump').hidden = true;
});
$('#jump').onclick = () => scrollChat(true);

// "Codex is typing" row at the end of the chat while Codex works.
const typingEl = document.createElement('div');
typingEl.className = 'typing';
typingEl.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><span class="t"></span>';
function renderTyping() {
  const working = codex.state === 'working' || finishing;
  if (working) {
    typingEl.querySelector('.t').textContent = finishing ? 'Writing the summary…' : codex.activity || 'Codex is thinking…';
    if (!typingEl.isConnected) {
      const stick = nearBottom();
      $('#chat').append(typingEl);
      if (stick) scrollChat(true);
    }
  } else if (typingEl.isConnected) typingEl.remove();
}

// ---------------------------------------------------------------- actions

function send() {
  if (finishing) return;
  const input = $('#input');
  const text = input.value.trim();
  if (!text && !pin) return;
  if (codex.state === 'connecting') {
    alert('Codex has not connected yet. Check your terminal.');
    return;
  }
  S.send(text, pin);
  input.value = '';
  autosize();
  clearPin();
  showTab('chat');
  input.focus();
}

// Grow the input with its content (up to ~8 lines).
const inputEl = $('#input');
function autosize() {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight + 2, 180) + 'px';
}
inputEl.addEventListener('input', autosize);

$('#send').onclick = send;
$('#input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send();
  }
});

$('#pin').onclick = async () => {
  if (picking) {
    S.cancelPin();
    return;
  }
  picking = true;
  $('#pin').classList.add('active');
  $('#pin').textContent = 'Click an element… (Esc)';
  try {
    const p = await S.pin();
    if (p) {
      pin = p;
      $('#pin-chip').hidden = false;
      $('#pin-img').src = p.thumb;
      $('#pin-sel').textContent = p.text ? `${p.selector} — "${p.text.slice(0, 50)}"` : p.selector;
      $('#input').focus();
    }
  } finally {
    picking = false;
    $('#pin').classList.remove('active');
    $('#pin').textContent = '📌 Pin element';
  }
};
function clearPin() {
  pin = null;
  $('#pin-chip').hidden = true;
}
$('#pin-x').onclick = clearPin;

$('#s-next').onclick = () => { if (!finishing) { S.nav('next'); $('#input').focus(); } };
$('#s-back').onclick = () => { if (!finishing) { S.nav('back'); $('#input').focus(); } };
$('#s-title').onclick = () => showTab('plan');

$('#finish').onclick = () => {
  if (finishing) return;
  if (confirm('Finish the review? Codex will write the summary and this window will close.')) S.finish();
};

$('#b-back').onclick = () => S.browser('back');
$('#b-fwd').onclick = () => S.browser('forward');
$('#b-reload').onclick = () => S.browser('reload');
$('#addr-form').onsubmit = (e) => {
  e.preventDefault();
  S.browser('go', $('#addr').value.trim());
  $('#addr').blur();
};
for (const b of $$('#vp button')) b.onclick = () => S.viewport(b.dataset.vp).then((r) => setVpButtons(r.viewport));

for (const b of $$('.tabs button')) b.onclick = () => showTab(b.dataset.tab);
function showTab(name) {
  for (const b of $$('.tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const t of $$('.tab')) t.classList.toggle('on', t.id === 'tab-' + name);
  if (name === 'chat') scrollChat(false);
}

// Links in Codex's messages open in the review pane.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-ext]');
  if (!a) return;
  e.preventDefault();
  S.browser('go', a.getAttribute('href'));
});

for (const b of $$('[data-copy]')) b.onclick = () => {
  S.copy(b.dataset.copy);
  b.textContent = 'Copied';
  setTimeout(() => (b.textContent = 'Copy'), 1200);
};
$('#welcome-quit').onclick = () => S.quit();

// Keyboard: Alt+→ / Alt+← move between screens.
addEventListener('keydown', (e) => {
  if (!e.altKey || !state || finishing) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); S.nav('next'); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); S.nav('back'); }
});
