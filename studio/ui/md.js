// Tiny, safe Markdown renderer for chat messages: escapes everything first,
// then adds a small subset (headings, lists, code, bold, italic, links).
(function () {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => {
      codes.push(c);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    s = esc(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
    s = s.replace(/(^|[^\w])_([^_\s][^_]*)_(?=[^\w]|$)/g, '$1<i>$2</i>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" data-ext>$1</a>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" data-ext>$2</a>');
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + esc(codes[+i]) + '</code>');
    return s;
  }

  function render(src) {
    const lines = String(src).replace(/\r/g, '').split('\n');
    let html = '', list = null, para = [];
    const flushPara = () => {
      if (para.length) html += '<p>' + para.map(inline).join('<br>') + '</p>';
      para = [];
    };
    const closeList = () => {
      if (list) html += '</' + list + '>';
      list = null;
    };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^```/.test(l)) {
        flushPara(); closeList();
        const buf = [];
        while (++i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i]);
        html += '<pre><code>' + esc(buf.join('\n')) + '</code></pre>';
        continue;
      }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)/))) {
        flushPara(); closeList();
        html += '<h4>' + inline(m[2]) + '</h4>';
      } else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) {
        flushPara();
        if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; }
        html += '<li>' + inline(m[1]) + '</li>';
      } else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
        flushPara();
        if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; }
        html += '<li>' + inline(m[1]) + '</li>';
      } else if (/^\s*$/.test(l)) {
        flushPara(); closeList();
      } else if (/^[─━-]{3,}/.test(l.trim())) {
        flushPara(); closeList();
        html += '<hr>';
      } else {
        closeList();
        para.push(l);
      }
    }
    flushPara(); closeList();
    return html;
  }

  window.md = { render, esc };
})();
