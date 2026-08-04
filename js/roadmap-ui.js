// ============================================================
// js/roadmap-ui.js — EduNet Roadmap UI Utilities & Visualizers
// Shared helpers used by all roadmap modules.
// No external dependencies — pure DOM + regex.
// ============================================================
'use strict';

window.RoadmapUI = (function () {

  // ── HTML Escape ─────────────────────────────────────────────
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ── Minimal Markdown → HTML ─────────────────────────────────
  function markdownToHtml(md) {
    if (!md || typeof md !== 'string') return '';
    let html = escapeHtml(md);

    // Fenced code blocks ```lang\ncode\n```
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre class="rm-code-block" data-lang="${escapeHtml(lang)}"><code>${code.trim()}</code></pre>`;
    });

    // Headings
    html = html.replace(/^### (.+)$/gm, '<h3 class="rm-h3">$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2 class="rm-h2">$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1 class="rm-h1">$1</h1>');

    // Horizontal rule
    html = html.replace(/^---$/gm, '<hr class="rm-divider">');

    // Blockquotes
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote class="rm-blockquote">$1</blockquote>');

    // Unordered lists
    html = html.replace(/((?:^- .+\n?)+)/gm, (block) => {
      const items = block.trim().split('\n').map(l => `<li>${l.replace(/^- /, '')}</li>`).join('');
      return `<ul class="rm-list">${items}</ul>`;
    });

    // Ordered lists
    html = html.replace(/((?:^\d+\. .+\n?)+)/gm, (block) => {
      const items = block.trim().split('\n').map(l => `<li>${l.replace(/^\d+\. /, '')}</li>`).join('');
      return `<ol class="rm-list rm-list-ol">${items}</ol>`;
    });

    // Inline: bold, italic, inline code
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code class="rm-inline-code">$1</code>');

    // Links
    html = html.replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener" class="rm-link">$1</a>');

    // Paragraphs
    html = html.replace(/^(?!<[a-z]|$)(.+)$/gm, '<p class="rm-p">$1</p>');

    return html;
  }

  // ── Syntax Highlighter (regex-based, no external lib) ────────
  const LANG_PATTERNS = {
    javascript: [
      { re: /(\/\/.*$)/gm,                   cls: 'sh-comment' },
      { re: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g, cls: 'sh-string' },
      { re: /\b(const|let|var|function|return|if|else|for|while|class|import|export|default|new|this|typeof|instanceof|async|await|try|catch|finally|throw|switch|case|break|continue|of|in|from)\b/g, cls: 'sh-keyword' },
      { re: /\b(true|false|null|undefined|NaN|Infinity)\b/g, cls: 'sh-literal' },
      { re: /\b(\d+\.?\d*)\b/g,              cls: 'sh-number' },
      { re: /\b([A-Z][a-zA-Z0-9]*)\b/g,     cls: 'sh-class' },
      { re: /\b([a-z_][a-zA-Z0-9_]*)\s*(?=\()/g, cls: 'sh-fn' },
    ],
    python: [
      { re: /(#.*$)/gm,                       cls: 'sh-comment' },
      { re: /("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, cls: 'sh-string' },
      { re: /\b(def|class|return|if|elif|else|for|while|import|from|as|with|try|except|finally|raise|pass|break|continue|lambda|yield|in|not|and|or|is|None|True|False|global|nonlocal|del|assert)\b/g, cls: 'sh-keyword' },
      { re: /\b(\d+\.?\d*)\b/g,              cls: 'sh-number' },
      { re: /\b([A-Z][a-zA-Z0-9_]*)\b/g,    cls: 'sh-class' },
      { re: /\b([a-z_][a-zA-Z0-9_]*)\s*(?=\()/g, cls: 'sh-fn' },
    ],
    java: [
      { re: /(\/\/.*$|\/\*[\s\S]*?\*\/)/gm,  cls: 'sh-comment' },
      { re: /("(?:[^"\\]|\\.)*")/g,          cls: 'sh-string' },
      { re: /\b(public|private|protected|static|final|class|interface|extends|implements|new|return|if|else|for|while|do|switch|case|break|continue|try|catch|finally|throw|throws|import|package|void|int|String|boolean|double|float|long|char|byte|short|abstract|super|this|null|true|false)\b/g, cls: 'sh-keyword' },
      { re: /\b(\d+\.?\d*[dflL]?)\b/g,      cls: 'sh-number' },
      { re: /\b([A-Z][a-zA-Z0-9]*)\b/g,     cls: 'sh-class' },
      { re: /\b([a-z_][a-zA-Z0-9_]*)\s*(?=\()/g, cls: 'sh-fn' },
    ],
    sql: [
      { re: /(--.*$|\/\*[\s\S]*?\*\/)/gm,    cls: 'sh-comment' },
      { re: /('(?:[^'\\]|\\.)*')/g,          cls: 'sh-string' },
      { re: /\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP BY|ORDER BY|HAVING|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|TABLE|DATABASE|INDEX|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|NOT NULL|DEFAULT|AUTO_INCREMENT|AS|AND|OR|NOT|IN|LIKE|BETWEEN|IS|NULL|DISTINCT|LIMIT|OFFSET|SET|VALUES|INTO|COUNT|SUM|AVG|MIN|MAX)\b/gi, cls: 'sh-keyword' },
      { re: /\b(\d+\.?\d*)\b/g,              cls: 'sh-number' },
    ],
    html: [
      { re: /(&lt;!--[\s\S]*?--&gt;)/g,      cls: 'sh-comment' },
      { re: /(&lt;\/?[a-zA-Z][^&]*?&gt;)/g, cls: 'sh-keyword' },
      { re: /("[^"]*"|'[^']*')/g,            cls: 'sh-string' },
    ],
    css: [
      { re: /(\/\*[\s\S]*?\*\/)/g,           cls: 'sh-comment' },
      { re: /("[^"]*"|'[^']*')/g,            cls: 'sh-string' },
      { re: /([.#][a-zA-Z][a-zA-Z0-9_-]*)/g, cls: 'sh-class' },
      { re: /\b(color|background|font|margin|padding|border|display|flex|grid|width|height|position|top|left|right|bottom|transform|transition|animation|opacity|z-index)(?=\s*:)/g, cls: 'sh-fn' },
      { re: /(#[0-9a-fA-F]{3,6})\b/g,       cls: 'sh-string' },
      { re: /\b(\d+\.?\d*(?:px|em|rem|%|vh|vw|s|ms|deg)?)\b/g, cls: 'sh-number' },
    ],
  };

  function syntaxHighlight(rawCode, lang) {
    if (!rawCode) return '';
    let code = escapeHtml(rawCode);
    const patterns = LANG_PATTERNS[lang?.toLowerCase()] || LANG_PATTERNS.javascript;

    const tokens = [];
    let result = code;
    patterns.forEach(({ re, cls }) => {
      result = result.replace(re, (match) => {
        const idx = tokens.length;
        tokens.push(`<span class="${cls}">${match}</span>`);
        return `\x00TOKEN${idx}\x00`;
      });
    });
    result = result.replace(/\x00TOKEN(\d+)\x00/g, (_, i) => tokens[parseInt(i)]);
    return result;
  }

  // ── Code Block Component ─────────────────────────────────────
  let _codeBlockCounter = 0;
  function renderCodeBlock(code, lang, title) {
    if (!code) return '';
    const id = `cb-${++_codeBlockCounter}`;
    const displayLang = lang || 'code';
    const highlighted = syntaxHighlight(code.trim(), lang);
    const titleHtml = title ? `<span class="cb-title">${escapeHtml(title)}</span>` : '';
    return `
      <div class="rm-code-wrap" id="${id}">
        <div class="cb-header">
          ${titleHtml}
          <span class="cb-lang">${escapeHtml(displayLang)}</span>
          <button class="cb-copy-btn" onclick="RoadmapUI.copyCode('${id}')" aria-label="Copy code">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
            Copy
          </button>
        </div>
        <pre class="cb-pre"><code class="cb-code" data-raw="${escapeHtml(code.trim())}">${highlighted}</code></pre>
      </div>`;
  }

  function copyCode(blockId) {
    const block = document.getElementById(blockId);
    if (!block) return;
    const raw = block.querySelector('.cb-code')?.dataset.raw || '';
    navigator.clipboard.writeText(raw).then(() => {
      const btn = block.querySelector('.cb-copy-btn');
      if (btn) {
        btn.textContent = 'Copied!';
        btn.style.color = 'var(--emerald)';
        setTimeout(() => {
          btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy`;
          btn.style.color = '';
        }, 2000);
      }
    }).catch(() => {});
  }

  // ── Render Mistakes Cards (Fixes [object Object] bug) ───────
  function renderMistakes(mistakesList) {
    if (!Array.isArray(mistakesList) || !mistakesList.length) return '';
    return mistakesList.map(item => {
      if (typeof item === 'string') {
        return `<div class="rm-mistake-card">
          <div class="rm-mistake-expl">⚠️ ${markdownToHtml(item)}</div>
        </div>`;
      }
      if (typeof item === 'object' && item !== null) {
        const bad = item.bad || item.mistake || item.code || '';
        const good = item.good || item.fix || item.solution || '';
        const expl = item.explanation || item.description || item.reason || '';
        return `
          <div class="rm-mistake-card">
            ${bad ? `<div class="rm-mistake-bad">❌ <strong>Mistake:</strong> <code>${escapeHtml(bad)}</code></div>` : ''}
            ${good ? `<div class="rm-mistake-good">✔ <strong>Correct:</strong> <code>${escapeHtml(good)}</code></div>` : ''}
            ${expl ? `<div class="rm-mistake-expl">${markdownToHtml(expl)}</div>` : ''}
          </div>`;
      }
      return '';
    }).join('');
  }

  // ── Code Comparison (Bad vs Good) ───────────────────────────
  function renderCodeComparison(badCode, goodCode, badLabel, goodLabel, lang) {
    return `
      <div class="rm-compare-grid">
        <div class="rm-compare-card bad">
          <div class="rm-compare-header">❌ ${escapeHtml(badLabel || 'Bad Practice')}</div>
          ${renderCodeBlock(badCode, lang)}
        </div>
        <div class="rm-compare-card good">
          <div class="rm-compare-header">✔ ${escapeHtml(goodLabel || 'Good Practice')}</div>
          ${renderCodeBlock(goodCode, lang)}
        </div>
      </div>`;
  }

  // ── Interactive Memory Visualizer ────────────────────────────
  function renderInteractiveMemoryVisualizer(varName, val1, val2) {
    const vName = varName || 'age';
    const v1    = val1 || '18';
    const v2    = val2 || '19';
    return `
      <div class="rm-visual-box-card">
        <div class="rm-visual-box-header">
          <span>🧠 Interactive Memory Visualizer</span>
          <span style="font-size:11px;color:var(--mist-dim);">Click steps to see how computer memory changes</span>
        </div>
        <div class="rm-visual-box-content">
          <div class="rm-memory-diagram-display">
            <div class="rm-memory-slot">
              <div class="rm-mem-box-label">📦 STORAGE BOX</div>
              <div class="rm-mem-box-id" id="memName_${vName}">${vName}</div>
              <div class="rm-mem-box-val" id="memVal_${vName}">${v1}</div>
            </div>
            <div class="rm-mem-status-card" id="memStatus_${vName}">
              <strong>Step 1:</strong> Variable <code>${vName}</code> created in computer RAM memory storing value <code>"${v1}"</code>.
            </div>
          </div>
          <div class="rm-memory-controls">
            <button class="btn btn-secondary btn-sm" onclick="RoadmapUI.updateMemSim('${vName}', 1, '${v1}', '${v2}')">1. Create Box (<code>${vName} = ${v1}</code>)</button>
            <button class="btn btn-secondary btn-sm" onclick="RoadmapUI.updateMemSim('${vName}', 2, '${v1}', '${v2}')">2. Print (<code>print(${vName})</code>)</button>
            <button class="btn btn-secondary btn-sm" onclick="RoadmapUI.updateMemSim('${vName}', 3, '${v1}', '${v2}')">3. Change Value (<code>${vName} = ${v2}</code>)</button>
          </div>
        </div>
      </div>`;
  }

  function updateMemSim(vName, step, v1, v2) {
    const valEl = document.getElementById(`memVal_${vName}`);
    const statusEl = document.getElementById(`memStatus_${vName}`);
    if (!valEl || !statusEl) return;

    if (step === 1) {
      valEl.textContent = v1;
      valEl.style.color = 'var(--emerald)';
      statusEl.innerHTML = `<strong>Step 1:</strong> Python allocates a memory box named <code>${vName}</code> and stores <code>"${v1}"</code> inside it.`;
    } else if (step === 2) {
      valEl.textContent = v1;
      valEl.style.color = '#60a5fa';
      statusEl.innerHTML = `<strong>Step 2:</strong> When you write <code>print(${vName})</code>, Python opens box <code>${vName}</code> and outputs <code>"${v1}"</code> to the screen!`;
    } else if (step === 3) {
      valEl.textContent = v2;
      valEl.style.color = '#fbbf24';
      statusEl.innerHTML = `<strong>Step 3:</strong> You write <code>${vName} = ${v2}</code>. The old value (<code>"${v1}"</code>) is replaced by the new value <code>"${v2}"</code>!`;
    }
  }

  // ── Universal Visual Concept Diagram Component ──────────────
  function renderConceptVisualDiagram(conceptType, title, desc) {
    const type = (conceptType || 'variables').toLowerCase();

    let diagramHtml = '';

    if (type.includes('variable') || type.includes('memory')) {
      diagramHtml = `
        <div class="rm-concept-flow">
          <div class="rm-concept-node">
            <div class="rm-concept-icon">📦</div>
            <div class="rm-concept-label">Variable Name</div>
            <div class="rm-concept-code">name</div>
          </div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node">
            <div class="rm-concept-icon">🔒</div>
            <div class="rm-concept-label">Memory Box</div>
            <div class="rm-concept-code">"John"</div>
          </div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node">
            <div class="rm-concept-icon">💻</div>
            <div class="rm-concept-label">Screen Output</div>
            <div class="rm-concept-code">> John</div>
          </div>
        </div>`;
    } else if (type.includes('function')) {
      diagramHtml = `
        <div class="rm-concept-flow">
          <div class="rm-concept-node">
            <div class="rm-concept-icon">🛒</div>
            <div class="rm-concept-label">Customer Order</div>
            <div class="rm-concept-code">Input: ("Pizza")</div>
          </div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node highlight">
            <div class="rm-concept-icon">🍳</div>
            <div class="rm-concept-label">Kitchen Function</div>
            <div class="rm-concept-code">bake_pizza()</div>
          </div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node">
            <div class="rm-concept-icon">🍕</div>
            <div class="rm-concept-label">Meal Returned</div>
            <div class="rm-concept-code">Return: Fresh Pizza</div>
          </div>
        </div>`;
    } else if (type.includes('condition') || type.includes('if')) {
      diagramHtml = `
        <div class="rm-concept-flow">
          <div class="rm-concept-node">
            <div class="rm-concept-icon">🚦</div>
            <div class="rm-concept-label">Traffic Light</div>
            <div class="rm-concept-code">light == "Green"</div>
          </div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node good">
            <div class="rm-concept-icon">🟢</div>
            <div class="rm-concept-label">IF True</div>
            <div class="rm-concept-code">Drive Car 🚗</div>
          </div>
          <div class="rm-concept-node bad">
            <div class="rm-concept-icon">🔴</div>
            <div class="rm-concept-label">ELSE (False)</div>
            <div class="rm-concept-code">Stop Car 🛑</div>
          </div>
        </div>`;
    } else if (type.includes('loop') || type.includes('for') || type.includes('while')) {
      diagramHtml = `
        <div class="rm-concept-flow">
          <div class="rm-concept-node"><div class="rm-concept-icon">👣</div><div>Step 1</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node"><div class="rm-concept-icon">👣</div><div>Step 2</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node"><div class="rm-concept-icon">👣</div><div>Step 3</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node"><div class="rm-concept-icon">👣</div><div>Step 4</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node"><div class="rm-concept-icon">🏁</div><div>Step 5 Done!</div></div>
        </div>`;
    } else {
      diagramHtml = `
        <div class="rm-concept-flow">
          <div class="rm-concept-node"><div class="rm-concept-icon">📱</div><div>App Request</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node highlight"><div class="rm-concept-icon">🌐</div><div>Internet / API</div></div>
          <div class="rm-concept-arrow">➔</div>
          <div class="rm-concept-node"><div class="rm-concept-icon">🖥️</div><div>Server Database</div></div>
        </div>`;
    }

    return `
      <div class="rm-visual-box-card">
        <div class="rm-visual-box-header">
          <span>🎨 Visual Diagram — ${escapeHtml(title || 'Concept Model')}</span>
        </div>
        <div class="rm-visual-box-content">
          ${desc ? `<p class="rm-p" style="margin-bottom:1rem;color:var(--mist);">${markdownToHtml(desc)}</p>` : ''}
          ${diagramHtml}
        </div>
      </div>`;
  }

  // ── Progress Bar ─────────────────────────────────────────────
  function renderProgressBar(pct, color, height) {
    const p = Math.min(100, Math.max(0, pct || 0));
    const c = color || 'var(--accent)';
    const h = height || '5px';
    return `<div class="rm-prog-track" style="height:${h};background:var(--border);border-radius:99px;overflow:hidden;">
      <div class="rm-prog-fill" style="width:${p}%;height:100%;background:${c};border-radius:99px;transition:width .5s ease;"></div>
    </div>`;
  }

  // ── Time Formatter ───────────────────────────────────────────
  function formatTime(minutes) {
    if (!minutes || minutes <= 0) return '—';
    if (minutes < 60) return `${minutes}m`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }

  // ── Debounce ─────────────────────────────────────────────────
  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  // ── Toast ───────────────────────────────────────────────────
  function showToast(msg, type) {
    if (window.EduNetAPI?.showToast) {
      window.EduNetAPI.showToast(msg, type || 'info');
    } else {
      console.log(`[Toast:${type}] ${msg}`);
    }
  }

  function safeStr(v, fallback) {
    if (v == null || v === 'undefined' || v === '' || v === 'null') return fallback || '';
    return String(v);
  }

  function infoBadge(icon, text) {
    if (!text) return '';
    return `<span class="rm-info-badge">${icon} ${escapeHtml(String(text))}</span>`;
  }

  function callout(type, title, content) {
    const icons = { tip: '💡', warning: '⚠️', info: 'ℹ️', error: '❌', success: '✅' };
    const colors = {
      tip: 'rgba(251,191,36,.12)',
      warning: 'rgba(251,191,36,.12)',
      info: 'rgba(99,102,241,.1)',
      error: 'rgba(239,68,68,.1)',
      success: 'rgba(52,211,153,.1)'
    };
    const borders = {
      tip: '#fbbf24', warning: '#fbbf24', info: 'var(--accent)',
      error: '#ef4444', success: 'var(--emerald)'
    };
    return `<div class="rm-callout" style="background:${colors[type]||colors.info};border-left:4px solid ${borders[type]||borders.info};padding:1rem 1.25rem;border-radius:0 8px 8px 0;margin:1rem 0;">
      <div style="font-weight:700;font-size:13.5px;margin-bottom:.4rem;">${icons[type]||'ℹ️'} ${escapeHtml(title)}</div>
      <div style="font-size:13.5px;color:var(--text);line-height:1.7;">${markdownToHtml(content)}</div>
    </div>`;
  }

  function sectionCard(content, accentColor) {
    const border = accentColor ? `border-left:4px solid ${accentColor};` : '';
    return `<div class="rm-section-card" style="${border}">${content}</div>`;
  }

  function emptyState(icon, title, sub) {
    return `<div class="rm-empty-state">
      <div style="font-size:2.5rem;margin-bottom:.75rem;">${icon}</div>
      <div style="font-weight:700;font-size:15px;margin-bottom:.35rem;">${escapeHtml(title)}</div>
      ${sub ? `<div style="font-size:13px;color:var(--mist);">${escapeHtml(sub)}</div>` : ''}
    </div>`;
  }

  // ── Topic Category Detector (21 Distinct Categories) ─────────
  function detectTopicCategory(title, moduleTitle, keywords) {
    const t = `${title || ''} ${moduleTitle || ''} ${(keywords || []).join(' ')}`.toLowerCase();

    if (t.includes('os') || t.includes('operating system') || t.includes('process') || t.includes('cpu schedul') || t.includes('deadlock') || t.includes('virtual memory')) return 'os';
    if (t.includes('network') || t.includes('tcp') || t.includes('ip') || t.includes('packet') || t.includes('http') || t.includes('dns') || t.includes('router')) return 'networking';
    if (t.includes('database') || t.includes('dbms') || t.includes('sql') || t.includes('table') || t.includes('query') || t.includes('relation')) return 'database';
    if (t.includes('api') || t.includes('rest') || t.includes('endpoint') || t.includes('web dev') || t.includes('frontend') || t.includes('backend')) return 'web_api';
    if (t.includes('machine learning') || t.includes('ml') || t.includes('ai') || t.includes('predict') || t.includes('model') || t.includes('neural')) return 'machine_learning';

    if (t.includes('stack') && !t.includes('full stack')) return 'stack';
    if (t.includes('queue')) return 'queue';
    if (t.includes('linked list') || t.includes('pointer') || t.includes('node')) return 'linked_list';
    if (t.includes('tree') || t.includes('binary tree') || t.includes('bst') || t.includes('heap')) return 'trees';
    if (t.includes('graph') || t.includes('bfs') || t.includes('dfs') || t.includes('dijkstra')) return 'graphs';

    if (t.includes('search') || t.includes('binary search')) return 'searching';
    if (t.includes('sort') || t.includes('bubble') || t.includes('merge sort') || t.includes('quick sort')) return 'sorting';
    if (t.includes('recursion') || t.includes('recursive')) return 'recursion';
    if (t.includes('dynamic programming') || t.includes('memoization') || t.includes('dp')) return 'dynamic_programming';

    if (t.includes('array') || t.includes('list') || t.includes('vector')) return 'arrays';
    if (t.includes('function') || t.includes('def ') || t.includes('method') || t.includes('parameter')) return 'functions';
    if (t.includes('loop') || t.includes('for') || t.includes('while') || t.includes('iteration')) return 'loops';
    if (t.includes('condition') || t.includes('if') || t.includes('else') || t.includes('switch') || t.includes('boolean')) return 'conditions';

    return 'variables';
  }

  // ── Render Category-Specific Visualizer ───────────────────────
  function renderTopicSpecificVisualizer(category, title, ui) {
    const cat = category || 'variables';

    // 1. Programming Basics (Variables)
    if (cat === 'variables') {
      return renderInteractiveMemoryVisualizer('age', '18', '19');
    }

    // 2. Conditions (Traffic Signal & Decision Tree)
    if (cat === 'conditions') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🚦 Decision Tree Visualizer — Traffic Signal Analogy</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node"><div class="rm-concept-icon">🚦</div><div class="rm-concept-label">Light == "Green"?</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node good"><div class="rm-concept-icon">🟢</div><div class="rm-concept-label">IF True</div><div class="rm-concept-code">Drive Car 🚗</div></div>
              <div class="rm-concept-node bad"><div class="rm-concept-icon">🔴</div><div class="rm-concept-label">ELSE (False)</div><div class="rm-concept-code">Stop Car 🛑</div></div>
            </div>
          </div>
        </div>`;
    }

    // 3. Loops (Footsteps & Iteration Stepper)
    if (cat === 'loops') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">👣 Loop Repetition Visualizer — Walking Steps Analogy</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👣</div><div class="rm-concept-label">Step 1</div><div class="rm-concept-code">i = 0</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👣</div><div class="rm-concept-label">Step 2</div><div class="rm-concept-code">i = 1</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👣</div><div class="rm-concept-label">Step 3</div><div class="rm-concept-code">i = 2</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node good"><div class="rm-concept-icon">🏁</div><div class="rm-concept-label">Done!</div><div class="rm-concept-code">Loop Finished</div></div>
            </div>
          </div>
        </div>`;
    }

    // 4. Functions (Restaurant Kitchen Pipeline)
    if (cat === 'functions') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🍳 Function Pipeline — Restaurant Kitchen Analogy</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node"><div class="rm-concept-icon">🛒</div><div class="rm-concept-label">Input Parameter</div><div class="rm-concept-code">("Pizza Order")</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👨‍🍳</div><div class="rm-concept-label">Kitchen Function</div><div class="rm-concept-code">bake_pizza()</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node good"><div class="rm-concept-icon">🍕</div><div class="rm-concept-label">Return Value</div><div class="rm-concept-code">Fresh Pizza</div></div>
            </div>
          </div>
        </div>`;
    }

    // 5. Arrays / Lists (Shopping Basket & Indexed Slots)
    if (cat === 'arrays') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🛒 Array / List Visualizer — Indexed Basket Slots</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node"><div class="rm-concept-icon">🍎</div><div class="rm-concept-label">Index [0]</div><div class="rm-concept-code">"Apple"</div></div>
              <div class="rm-concept-node"><div class="rm-concept-icon">🍌</div><div class="rm-concept-label">Index [1]</div><div class="rm-concept-code">"Banana"</div></div>
              <div class="rm-concept-node"><div class="rm-concept-icon">🍊</div><div class="rm-concept-label">Index [2]</div><div class="rm-concept-code">"Orange"</div></div>
            </div>
          </div>
        </div>`;
    }

    // 6. Stack (Stack of Plates - LIFO)
    if (cat === 'stack') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">📚 Stack Data Structure — Stack of Plates (LIFO)</div>
          <div class="rm-visual-box-content">
            <div style="display:flex;flex-direction:column;align-items:center;gap:.4rem;padding:1rem;">
              <div style="background:rgba(239,68,68,.15);border:1px solid #ef4444;padding:.4rem 1.5rem;border-radius:6px;font-weight:700;color:#f87171;">🍽️ TOP PLATE (Pop First)</div>
              <div style="background:var(--abyss-2);border:1px solid var(--border);padding:.4rem 1.5rem;border-radius:6px;color:var(--text);">🍽️ Middle Plate</div>
              <div style="background:var(--abyss-2);border:1px solid var(--border);padding:.4rem 1.5rem;border-radius:6px;color:var(--text);">🍽️ Bottom Plate (Pushed First)</div>
            </div>
          </div>
        </div>`;
    }

    // 7. Queue (Ticket Line - FIFO)
    if (cat === 'queue') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🎟️ Queue Data Structure — Ticket Line (FIFO)</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node good"><div class="rm-concept-icon">👤</div><div class="rm-concept-label">FRONT (Dequeue)</div><div class="rm-concept-code">Served First</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node"><div class="rm-concept-icon">👤</div><div class="rm-concept-label">Person 2</div><div class="rm-concept-code">Waiting</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👤</div><div class="rm-concept-label">REAR (Enqueue)</div><div class="rm-concept-code">Joins Line</div></div>
            </div>
          </div>
        </div>`;
    }

    // 8. Linked List (Treasure Hunt Paper Trail)
    if (cat === 'linked_list') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🔗 Linked List — Node Pointer Trail</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">📦</div><div class="rm-concept-label">HEAD [Data: 10]</div><div class="rm-concept-code">Next ➔</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node"><div class="rm-concept-icon">📦</div><div class="rm-concept-label">Node [Data: 20]</div><div class="rm-concept-code">Next ➔</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node bad"><div class="rm-concept-icon">🚫</div><div class="rm-concept-label">TAIL [Data: 30]</div><div class="rm-concept-code">Next ➔ NULL</div></div>
            </div>
          </div>
        </div>`;
    }

    // 9. Trees (Company Org Chart)
    if (cat === 'trees') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🌳 Tree Hierarchy — Company Org Chart</div>
          <div class="rm-visual-box-content">
            <div style="display:flex;flex-direction:column;align-items:center;gap:.75rem;">
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">👑</div><div class="rm-concept-label">ROOT NODE</div><div class="rm-concept-code">CEO</div></div>
              <div style="display:flex;gap:2rem;">
                <div class="rm-concept-node"><div class="rm-concept-icon">👔</div><div class="rm-concept-label">Left Child</div><div class="rm-concept-code">Manager A</div></div>
                <div class="rm-concept-node"><div class="rm-concept-icon">👔</div><div class="rm-concept-label">Right Child</div><div class="rm-concept-code">Manager B</div></div>
              </div>
            </div>
          </div>
        </div>`;
    }

    // 10. Operating Systems (CPU Scheduler & Process Manager)
    if (cat === 'os') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🖥️ Operating System — CPU Scheduler & RAM Monitor</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node good"><div class="rm-concept-icon">⚡</div><div class="rm-concept-label">CPU Core</div><div class="rm-concept-code">Running: Process #101</div></div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">⏳</div><div class="rm-concept-label">Ready Queue</div><div class="rm-concept-code">Process #102 Waiting</div></div>
              <div class="rm-concept-node"><div class="rm-concept-icon">💾</div><div class="rm-concept-label">RAM Usage</div><div class="rm-concept-code">4.2 GB / 8.0 GB</div></div>
            </div>
          </div>
        </div>`;
    }

    // 11. Computer Networks & Web APIs (Postal Courier & Packet Flow)
    if (cat === 'networking' || cat === 'web_api') {
      return `
        <div class="rm-visual-box-card">
          <div class="rm-visual-box-header">🌐 Network Packet Router & API Pipeline</div>
          <div class="rm-visual-box-content">
            <div class="rm-concept-flow">
              <div class="rm-concept-node"><div class="rm-concept-icon">📱</div><div class="rm-concept-label">Client App</div><div class="rm-concept-code">HTTP Request ➔</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node highlight"><div class="rm-concept-icon">🌐</div><div class="rm-concept-label">Packet Router</div><div class="rm-concept-code">IP: 192.168.1.1</div></div>
              <div class="rm-concept-arrow">➔</div>
              <div class="rm-concept-node good"><div class="rm-concept-icon">🖥️</div><div class="rm-concept-label">Server Response</div><div class="rm-concept-code">200 OK (JSON Data)</div></div>
            </div>
          </div>
        </div>`;
    }

    // Default concept visual diagram
    return renderConceptVisualDiagram(cat, title, 'Conceptual visualization of this topic:');
  }

  // ── Render Structured Execution Steps (Fixes empty numbered circles) ─

  // ── Render Structured Execution Steps (Topic-Aware) ─────────────
  function renderExecutionSteps(stepsList, ui) {
    let steps = Array.isArray(stepsList) ? stepsList.filter(Boolean) : [];

    // Fallback if steps list is empty or generic: generate domain-specific execution steps
    if (!steps.length) {
      const cat = detectTopicCategory(ui?.title, ui?.moduleTitle, ui?.keywords);
      const title = ui?.title || 'Concept';

      if (cat === 'stack') {
        steps = [
          { title: 'Push Item to Stack', code: 'stack.push(10)', memory: 'Stack Top ➔ [10]', explanation: 'Pushes value 10 onto the top of the stack deck.' },
          { title: 'Push Second Item', code: 'stack.push(20)', memory: 'Stack ➔ [20 (Top), 10]', explanation: 'Pushes value 20 onto top. 10 is now below 20.' },
          { title: 'Pop Top Item', code: 'item = stack.pop()', memory: 'Stack Top ➔ [10]', explanation: 'Removes and returns top value (20) following LIFO order.', output: '20' }
        ];
      } else if (cat === 'queue') {
        steps = [
          { title: 'Enqueue Item', code: 'queue.enqueue("Alice")', memory: 'Queue Front ➔ ["Alice"]', explanation: 'Alice joins the ticket counter line.' },
          { title: 'Enqueue Second Item', code: 'queue.enqueue("Bob")', memory: 'Queue ➔ ["Alice" (Front), "Bob" (Rear)]', explanation: 'Bob joins behind Alice.' },
          { title: 'Dequeue Front Item', code: 'person = queue.dequeue()', memory: 'Queue Front ➔ ["Bob"]', explanation: 'Alice at the front is served first following FIFO order.', output: 'Alice' }
        ];
      } else if (cat === 'trees') {
        steps = [
          { title: 'Create Root Node', code: 'root = TreeNode("CEO")', memory: 'Tree Root ➔ "CEO"', explanation: 'Allocates root node of the hierarchy tree.' },
          { title: 'Add Left Child Branch', code: 'root.left = TreeNode("Manager A")', memory: 'Tree ➔ CEO -> Left: Manager A', explanation: 'Attaches left child node under root.' },
          { title: 'Traverse Hierarchy', code: 'traverse(root)', memory: 'Visited ➔ CEO, Manager A', explanation: 'Traverses tree branches starting from root.' }
        ];
      } else if (cat === 'os') {
        steps = [
          { title: 'Schedule Process', code: 'cpu.schedule(Process_A)', memory: 'CPU Core ➔ Running Process #101', explanation: 'OS allocates CPU time slice to Process A.' },
          { title: 'Timer Interrupt', code: 'kernel.yield()', memory: 'Ready Queue ➔ Process #102', explanation: 'OS saves Process A state and switches context to Process B.' },
          { title: 'Process Completion', code: 'Process_A.terminate()', memory: 'RAM ➔ Freed 45 MB', explanation: 'Process terminates and OS reclaims allocated RAM.' }
        ];
      } else if (cat === 'networking' || cat === 'web_api') {
        steps = [
          { title: 'Construct HTTP Request', code: 'req = HTTP.get("/api/users")', memory: 'Packet ➔ Outbound HTTP GET', explanation: 'Client app constructs network packet with target URL.' },
          { title: 'Route Through Gateway', code: 'router.forward(req)', memory: 'Route ➔ IP 192.168.1.1', explanation: 'Network routers forward packet across the internet.' },
          { title: 'Server Processing & Response', code: 'res = Server.handle(req)', memory: 'Response ➔ 200 OK JSON', explanation: 'Server processes query and sends response packet back.' }
        ];
      } else if (cat === 'database') {
        steps = [
          { title: 'Parse SQL Query', code: 'SELECT * FROM users WHERE age > 18', memory: 'Engine ➔ Query Plan', explanation: 'Database engine parses SQL query syntax.' },
          { title: 'Scan Table Index', code: 'index.scan("users_age_idx")', memory: 'Matching Rows ➔ [ID 1, ID 4]', explanation: 'Scans table index for matching records.' },
          { title: 'Fetch & Stream Rows', code: 'cursor.fetchall()', memory: 'Result ➔ 2 Records', explanation: 'Streams matching record rows to caller.' }
        ];
      } else {
        const codeEx = (ui?.beginner?.examples?.[0]?.code) || `${title.toLowerCase().replace(/\s+/g, '_')} = "value"\nprint(${title.toLowerCase().replace(/\s+/g, '_')})`;
        const lines = codeEx.split('\n').filter(l => l.trim());
        steps = lines.map((line, i) => {
          const isAssignment = line.includes('=') && !line.includes('==');
          const isPrint = line.includes('print') || line.includes('console');
          return {
            title: isAssignment ? 'Initialize Value' : isPrint ? 'Output Result' : `Execute Line ${i + 1}`,
            code: line.trim(),
            memory: isAssignment ? `${line.split('=')[0].trim()} ➔ ${line.split('=')[1]?.trim() || 'value'}` : '',
            explanation: isAssignment
              ? `Executes statement and stores target value.`
              : isPrint
              ? `Reads value and outputs result to console.`
              : `Executes instruction line.`,
            output: isPrint ? (line.match(/\((.*?)\)/)?.[1] || 'result') : ''
          };
        });
      }
    }


    return steps.map((step, i) => {
      let title = `Step ${i + 1}`;
      let code = '';
      let memory = '';
      let explanation = '';
      let output = '';

      if (typeof step === 'string') {
        explanation = step;
      } else if (typeof step === 'object' && step !== null) {
        title = step.title || step.name || (step.action ? step.action : `Step ${i + 1}`);
        code = step.code || step.line || '';
        memory = typeof step.memory === 'object' ? JSON.stringify(step.memory) : (step.memory || step.state || '');
        explanation = step.explanation || step.description || step.desc || step.text || step.action || '';
        output = step.output || step.result || '';
      }

      if (!title && !code && !explanation) return '';

      return `
        <div class="rm-exec-card">
          <div class="rm-exec-header">
            <span class="rm-exec-num">Step ${i + 1}</span>
            <span class="rm-exec-title">${escapeHtml(title)}</span>
          </div>
          <div class="rm-exec-body">
            ${code ? `<div class="rm-exec-code"><code>${escapeHtml(code)}</code></div>` : ''}
            ${memory ? `<div class="rm-exec-memory">📦 <strong>Memory:</strong> <code>${escapeHtml(memory)}</code></div>` : ''}
            ${explanation ? `<div class="rm-exec-expl">➔ ${markdownToHtml(explanation)}</div>` : ''}
            ${output ? `<div class="rm-exec-output">📺 <strong>Output:</strong> <code>${escapeHtml(output)}</code></div>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  // Public API
  return {
    escapeHtml,
    markdownToHtml,
    syntaxHighlight,
    renderCodeBlock,
    copyCode,
    renderMistakes,
    renderCodeComparison,
    renderInteractiveMemoryVisualizer,
    renderConceptVisualDiagram,
    detectTopicCategory,
    renderTopicSpecificVisualizer,
    renderExecutionSteps,
    updateMemSim,
    renderProgressBar,
    formatTime,
    debounce,
    showToast,
    safeStr,
    infoBadge,
    callout,
    sectionCard,
    emptyState,
  };

})();

