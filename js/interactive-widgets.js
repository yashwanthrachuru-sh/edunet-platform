// ============================================================
// js/interactive-widgets.js — EduNet Interactive Widgets Engine
//
// Interactive student widgets for live visual experimentation:
//   - Memory Inspector (Variables)
//   - Loop Iteration Player (Loops)
//   - Stack Push/Pop Deck (Stack)
//   - Queue Ticket Line (Queue)
//   - Graph Traversal Inspector (Graphs)
//   - SQL Query Inspector (Databases)
// ============================================================
'use strict';

window.InteractiveWidgets = (function () {

  const { escapeHtml } = window.RoadmapUI || {};

  // ── 1. Interactive Memory Inspector (Variables) ─────────────
  function renderMemoryInspector(containerId, initialVar, initialVal) {
    const vName = initialVar || 'age';
    const vVal  = initialVal || '18';
    return `
      <div class="rm-widget-card" id="${containerId || 'memInspectorWidget'}">
        <div class="rm-widget-header">
          <span>🧠 Live RAM Inspector — Try Creating Your Own Variable!</span>
        </div>
        <div class="rm-widget-body">
          <div style="display:flex;gap:.75rem;align-items:center;margin-bottom:1rem;flex-wrap:wrap;">
            <input type="text" id="widget_var_name" value="${escapeHtml(vName)}" placeholder="Variable name (e.g. score)" class="rm-widget-input" style="width:140px;">
            <span style="font-weight:700;color:var(--mist);">=</span>
            <input type="text" id="widget_var_val" value="${escapeHtml(vVal)}" placeholder="Value (e.g. 100)" class="rm-widget-input" style="width:140px;">
            <button class="btn btn-primary btn-sm" onclick="InteractiveWidgets.updateMemoryBox()">Update RAM ➔</button>
          </div>
          <div class="rm-memory-diagram-display">
            <div class="rm-memory-slot">
              <div class="rm-mem-box-label">📦 STORAGE BOX</div>
              <div class="rm-mem-box-id" id="widget_box_name">${escapeHtml(vName)}</div>
              <div class="rm-mem-box-val" id="widget_box_val">${escapeHtml(vVal)}</div>
            </div>
            <div class="rm-mem-status-card" id="widget_box_status">
              Python allocated a memory box named <code id="status_code_name">${escapeHtml(vName)}</code> holding <code id="status_code_val">"${escapeHtml(vVal)}"</code>.
            </div>
          </div>
        </div>
      </div>`;
  }

  function updateMemoryBox() {
    const nameInput = document.getElementById('widget_var_name');
    const valInput  = document.getElementById('widget_var_val');
    const boxName   = document.getElementById('widget_box_name');
    const boxVal    = document.getElementById('widget_box_val');
    const statusCodeName = document.getElementById('status_code_name');
    const statusCodeVal  = document.getElementById('status_code_val');

    if (!nameInput || !valInput || !boxName || !boxVal) return;
    const name = nameInput.value.trim() || 'variable';
    const val  = valInput.value.trim()  || '0';

    boxName.textContent = name;
    boxVal.textContent  = val;
    if (statusCodeName) statusCodeName.textContent = name;
    if (statusCodeVal)  statusCodeVal.textContent  = `"${val}"`;

    boxVal.style.color = '#60a5fa';
    setTimeout(() => { boxVal.style.color = 'var(--emerald)'; }, 600);
  }

  // ── 2. Loop Iteration Player ─────────────────────────────────
  let _loopStep = 0;
  const LOOP_STEPS = [
    { i: 0, output: 'Step 1: Walking index i = 0', done: false },
    { i: 1, output: 'Step 2: Walking index i = 1', done: false },
    { i: 2, output: 'Step 3: Walking index i = 2', done: false },
    { i: 3, output: 'Step 4: Walking index i = 3', done: true },
  ];

  function renderLoopPlayer() {
    return `
      <div class="rm-widget-card">
        <div class="rm-widget-header">
          <span>👣 Loop Iteration Stepper — Interactive Play/Pause</span>
        </div>
        <div class="rm-widget-body">
          <div class="rm-concept-flow" id="loopStepperNodes">
            <div class="rm-concept-node highlight" id="loopNode_0"><div class="rm-concept-icon">👣</div><div>i = 0</div></div>
            <div class="rm-concept-arrow">➔</div>
            <div class="rm-concept-node" id="loopNode_1"><div class="rm-concept-icon">👣</div><div>i = 1</div></div>
            <div class="rm-concept-arrow">➔</div>
            <div class="rm-concept-node" id="loopNode_2"><div class="rm-concept-icon">👣</div><div>i = 2</div></div>
            <div class="rm-concept-arrow">➔</div>
            <div class="rm-concept-node" id="loopNode_3"><div class="rm-concept-icon">🏁</div><div>Done!</div></div>
          </div>
          <div style="display:flex;gap:.5rem;justify-content:center;margin-top:1rem;">
            <button class="btn btn-secondary btn-sm" onclick="InteractiveWidgets.stepLoop(-1)">⏮ Prev</button>
            <button class="btn btn-primary btn-sm" onclick="InteractiveWidgets.stepLoop(1)">Step Forward ▶</button>
            <button class="btn btn-secondary btn-sm" onclick="InteractiveWidgets.resetLoop()">🔄 Reset</button>
          </div>
        </div>
      </div>`;
  }

  function stepLoop(delta) {
    _loopStep = Math.max(0, Math.min(LOOP_STEPS.length - 1, _loopStep + delta));
    for (let i = 0; i < LOOP_STEPS.length; i++) {
      const node = document.getElementById(`loopNode_${i}`);
      if (node) {
        node.className = i === _loopStep ? 'rm-concept-node highlight' : (i < _loopStep ? 'rm-concept-node good' : 'rm-concept-node');
      }
    }
  }

  function resetLoop() {
    _loopStep = 0;
    stepLoop(0);
  }

  // ── 3. Stack Push/Pop Deck ───────────────────────────────────
  let _stackItems = ['Plate 1 (Bottom)', 'Plate 2 (Middle)'];

  function renderStackDeck() {
    return `
      <div class="rm-widget-card">
        <div class="rm-widget-header">
          <span>📚 Stack Interactive Deck (LIFO: Last-In, First-Out)</span>
        </div>
        <div class="rm-widget-body">
          <div style="display:flex;gap:.5rem;justify-content:center;margin-bottom:1rem;">
            <button class="btn btn-primary btn-sm" onclick="InteractiveWidgets.pushStack()">Push New Plate 🍽️</button>
            <button class="btn btn-secondary btn-sm" onclick="InteractiveWidgets.popStack()">Pop Top Plate 📤</button>
          </div>
          <div id="stackDeckContainer" style="display:flex;flex-direction:column;align-items:center;gap:.4rem;min-height:120px;">
            ${_renderStackList()}
          </div>
        </div>
      </div>`;
  }

  function _renderStackList() {
    if (!_stackItems.length) return `<div style="color:var(--mist);font-size:13px;">Stack is empty! Push a plate to start.</div>`;
    return _stackItems.slice().reverse().map((item, idx) => `
      <div style="background:${idx === 0 ? 'rgba(239,68,68,.15)' : 'var(--abyss-2)'};border:1px solid ${idx === 0 ? '#ef4444' : 'var(--border)'};padding:.4rem 1.5rem;border-radius:6px;font-weight:700;color:${idx === 0 ? '#f87171' : 'var(--text)'};font-size:13px;width:220px;text-align:center;">
        ${escapeHtml(item)} ${idx === 0 ? ' (TOP ➔ Pop Next)' : ''}
      </div>`).join('');
  }

  function pushStack() {
    _stackItems.push(`Plate ${_stackItems.length + 1}`);
    const el = document.getElementById('stackDeckContainer');
    if (el) el.innerHTML = _renderStackList();
  }

  function popStack() {
    if (_stackItems.length) _stackItems.pop();
    const el = document.getElementById('stackDeckContainer');
    if (el) el.innerHTML = _renderStackList();
  }

  // ── Public API ───────────────────────────────────────────────
  return {
    renderMemoryInspector,
    updateMemoryBox,
    renderLoopPlayer,
    stepLoop,
    resetLoop,
    renderStackDeck,
    pushStack,
    popStack,
  };

})();
