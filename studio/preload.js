// Exposes a small, fixed API to the app's own UI (never to the reviewed site).
const { contextBridge, ipcRenderer } = require('electron');

const listen = (ch) => (fn) => {
  const h = (_e, data) => fn(data);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('studio', {
  init: () => ipcRenderer.invoke('ui:init'),
  setArea: (rect) => ipcRenderer.send('ui:area', rect),
  setSiteVisible: (v) => ipcRenderer.send('ui:site-visible', v),
  send: (text, pin) => ipcRenderer.invoke('ui:send', { text, pin }),
  nav: (action, n) => ipcRenderer.invoke('ui:nav', { action, n }),
  browser: (action, url) => ipcRenderer.invoke('ui:browser', { action, url }),
  viewport: (v) => ipcRenderer.invoke('ui:viewport', v),
  pin: () => ipcRenderer.invoke('ui:pin'),
  cancelPin: () => ipcRenderer.send('ui:pin-cancel'),
  feedback: (op, id, fields) => ipcRenderer.invoke('ui:feedback', { op, id, fields }),
  finish: () => ipcRenderer.invoke('ui:finish'),
  copy: (text) => ipcRenderer.send('ui:copy', text),
  openFolder: () => ipcRenderer.send('ui:open-folder'),
  quit: () => ipcRenderer.send('ui:quit'),
  on: {
    state: listen('state'),
    site: listen('site'),
    chat: listen('chat'),
    codex: listen('codex'),
    flash: listen('flash'),
    viewport: listen('viewport'),
    finishing: listen('finishing'),
    closing: listen('closing'),
  },
});
