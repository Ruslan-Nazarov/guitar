const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ',
  eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
  nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
  Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
};

const SYMBOLS = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓',
  approx: '≈', neq: '≠', le: '≤', leq: '≤', ge: '≥', geq: '≥',
  infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂',
  to: '→', rightarrow: '→', leftarrow: '←', Leftrightarrow: '⇔',
  circ: '°', deg: '°', prime: '′', dots: '…', ldots: '…'
};

const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'lim', 'Hz', 'dB']);

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readGroup(src, pos) {
  while (pos < src.length && src[pos] === ' ') pos++;
  if (pos >= src.length) return { content: '', next: pos };
  if (src[pos] === '{') {
    let depth = 1;
    let i = pos + 1;
    while (i < src.length && depth > 0) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
      i++;
    }
    return { content: src.slice(pos + 1, i - 1), next: i };
  }
  if (src[pos] === '\\') {
    const m = src.slice(pos).match(/^\\[a-zA-Z]+/);
    if (m) return { content: m[0], next: pos + m[0].length };
  }
  return { content: src[pos], next: pos + 1 };
}

export function renderMathTex(tex) {
  const src = String(tex || '').trim().replace(/\\\\(?=[a-zA-Z])/g,'\\');
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    if (ch === '\\') {
      const cmdMatch = src.slice(i + 1).match(/^[a-zA-Z]+/);
      if (!cmdMatch) {
        const next=src[i+1]||'';out += /[,;:! ]/.test(next) ? (next==='!'?'':'&thinsp;') : escapeHtml(next);
        i += 2;
        continue;
      }
      const cmd = cmdMatch[0];
      i += 1 + cmd.length;

      if (cmd === 'frac' || cmd === 'dfrac') {
        const num = readGroup(src, i);
        const den = readGroup(src, num.next);
        i = den.next;
        out += `<span class="math-frac"><span class="math-frac-num">${renderMathTex(num.content)}</span><span class="math-frac-den">${renderMathTex(den.content)}</span></span>`;
      } else if (cmd === 'sqrt') {
        let rootIdx = '';
        if (src[i] === '[') {
          const end = src.indexOf(']', i + 1);
          if (end !== -1) {
            rootIdx = `<sup class="math-root-idx">${renderMathTex(src.slice(i + 1, end))}</sup>`;
            i = end + 1;
          }
        }
        const body = readGroup(src, i);
        i = body.next;
        out += `<span class="math-sqrt">${rootIdx}<span class="math-sqrt-sign">√</span><span class="math-sqrt-body">${renderMathTex(body.content)}</span></span>`;
      } else if (cmd === 'text' || cmd === 'mathrm') {
        const grp = readGroup(src, i);
        i = grp.next;
        out += `<span class="math-fn">${escapeHtml(grp.content)}</span>`;
      } else if (cmd === 'left' || cmd === 'right') {
        continue;
      } else if (GREEK[cmd]) {
        out += `<span class="math-sym">${GREEK[cmd]}</span>`;
      } else if (SYMBOLS[cmd]) {
        out += `<span class="math-op">${SYMBOLS[cmd]}</span>`;
      } else if (FUNCTIONS.has(cmd)) {
        out += `<span class="math-fn">${cmd}</span>`;
      } else {
        out += `<span class="math-fn">${escapeHtml(cmd)}</span>`;
      }
      continue;
    }

    if (ch === '^') {
      const grp = readGroup(src, i + 1);
      i = grp.next;
      out += `<sup class="math-sup">${renderMathTex(grp.content)}</sup>`;
      continue;
    }

    if (ch === '_') {
      const grp = readGroup(src, i + 1);
      i = grp.next;
      out += `<sub class="math-sub">${renderMathTex(grp.content)}</sub>`;
      continue;
    }

    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }

    if ('=+-*/<>'.includes(ch)) {
      const sym = ch === '-' ? '−' : escapeHtml(ch);
      out += `<span class="math-op">${sym}</span>`;
      i++;
      continue;
    }

    if (/\d/.test(ch)) {
      out += `<span class="math-num" style="font-style:normal">${ch}</span>`;
      i++;
      continue;
    }

    out += escapeHtml(ch);
    i++;
  }

  return out;
}
