import { renderMathTex } from './math.js';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';
}

function renderInline(text) {
  const tokens = [];
  const stash = (html) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000${idx}\u0000`;
  };

  let s = String(text);

  // Inline code
  s = s.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // Inline math $...$ or \(...\)
  s = s.replace(/\\\((.+?)\\\)/g, (_, tex) =>
    stash(`<span class="math-inline">${renderMathTex(tex)}</span>`)
  );
  s = s.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_, tex) =>
    stash(`<span class="math-inline">${renderMathTex(tex)}</span>`)
  );

  s = escapeHtml(s);

  // Links [text](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const safeUrl = /^(https?:|#|\/|\.)/i.test(url) ? url : '#';
    const ext = /^https?:/i.test(safeUrl) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safeUrl)}"${ext}>${label}</a>`;
  });

  // Bold & italic
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!$])/g, '$1');

  return s.replace(/\u0000(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
}

function parseTable(lines, startIdx) {
  const headerCells = lines[startIdx].split('|').map((c) => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1 || (lines[startIdx][0] !== '|' && lines[startIdx].slice(-1) !== '|'));
  const cleanRow = (line) => {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map((c) => c.trim());
  };

  const headers = cleanRow(lines[startIdx]);
  let i = startIdx + 2;
  const rows = [];
  while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
    rows.push(cleanRow(lines[i]));
    i++;
  }

  const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
  return {
    html: `<div class="table-wrap"><table>${thead}${tbody}</table></div>`,
    next: i
  };
}

export function parseMarkdown(markdown, sectionData = {}) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const headings = [];
  const models = [];
  const usedIds = new Map();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Display math $$...$$ or \[...\]
    if (line.trim().startsWith('$$') || line.trim().startsWith('\\[')) {
      const isBracket = line.trim().startsWith('\\[');
      const closeMark = isBracket ? '\\]' : '$$';
      let content = line.trim().slice(2);
      if (content.endsWith(closeMark) && content.length > 2) {
        content = content.slice(0, -2);
        i++;
      } else {
        const buf = [content];
        i++;
        while (i < lines.length && !lines[i].trim().endsWith(closeMark)) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) {
          buf.push(lines[i].trim().slice(0, -2));
          i++;
        }
        content = buf.join('\n');
      }
      out.push(`<div class="math-display">${renderMathTex(content)}</div>`);
      continue;
    }

    // Fenced code / svg / model blocks
    const fenceMatch = line.match(/^```([^\s`]*)(?:\s+(.*))?$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const body = buf.join('\n');

      if (lang === 'svg') {
        out.push(`<figure class="svg-figure">${body}</figure>`);
      } else if (lang.startsWith('model:')) {
        const modelType = lang.slice(6).trim();
        let config = {};
        if (body.trim()) {
          try {
            config = JSON.parse(body);
          } catch {
            config = { parseError: true };
          }
        }
        if (config.preset && sectionData.presets && sectionData.presets[config.preset]) {
          config = { ...sectionData.presets[config.preset], ...config };
        }
        const mountId = `model-${models.length + 1}`;
        models.push({ mountId, type: modelType, config });
        out.push(`<div class="model-mount" id="${mountId}" data-model="${escapeHtml(modelType)}"></div>`);
      } else {
        out.push(`<pre><code class="lang-${escapeHtml(lang)}">${escapeHtml(body)}</code></pre>`);
      }
      continue;
    }

    // Raw inline <svg> block
    if (line.trim().startsWith('<svg')) {
      const buf = [line];
      while (i < lines.length && !lines[i].includes('</svg>')) {
        i++;
        if (i < lines.length) buf.push(lines[i]);
      }
      i++;
      out.push(`<figure class="svg-figure">${buf.join('\n')}</figure>`);
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const rawTitle = hMatch[2].trim();
      let id = slugify(rawTitle);
      const count = usedIds.get(id) || 0;
      usedIds.set(id, count + 1);
      if (count > 0) id = `${id}-${count + 1}`;

      if (level === 2 || level === 3) {
        headings.push({ level, id, title: rawTitle.replace(/`/g, '') });
      }
      out.push(`<h${level} id="${escapeHtml(id)}">${renderInline(rawTitle)}</h${level}>`);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      out.push('<hr>');
      i++;
      continue;
    }

    // Blockquote / Callout
    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const first = quoteLines[0] || '';
      const calloutMatch = first.match(/^\[!(NOTE|TIP|IMPORTANT)\]\s*(.*)$/i);
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase();
        const labels = { note: 'Примечание', tip: 'Совет', important: 'Важно' };
        const rest = [calloutMatch[2], ...quoteLines.slice(1)].filter(Boolean).join(' ');
        out.push(
          `<aside class="callout callout--${kind}"><div class="callout-title">${labels[kind]}</div><p>${renderInline(rest)}</p></aside>`
        );
      } else {
        out.push(`<blockquote><p>${renderInline(quoteLines.join(' '))}</p></blockquote>`);
      }
      continue;
    }

    // Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const tbl = parseTable(lines, i);
      out.push(tbl.html);
      i = tbl.next;
      continue;
    }

    // Lists
    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const isOrdered = /^\s*\d+\.\s+/.test(line);
      const tag = isOrdered ? 'ol' : 'ul';
      const items = [];
      while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, ''));
        i++;
      }
      out.push(`<${tag}>${items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</${tag}>`);
      continue;
    }

    // Paragraph
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|>|\$\$|\\\[|<svg|\s*([-*+]|\d+\.)\s)/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(para.join(' '))}</p>`);
  }

  return {
    html: out.join('\n'),
    headings,
    models
  };
}
