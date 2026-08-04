// ============================================================
// js/interview.js — EduNet Interview Prep Orchestrator (Phase 4.2)
// ============================================================
// Replaces static flashcard modals with full interactive AI Mock
// Interview sessions via InterviewEngine & InterviewWorkspace.
// ============================================================
'use strict';

const session = window.initPageShell ? window.initPageShell('interview.html') : {};
const { showToast, addXP, apiFetch } = window.EduNetAPI || {};

// Quick Reference Flashcard Bank (for reference catalog)
const INTERVIEW_QS = [
  { id:'dsa1', cat:'DSA', title:'Reverse a Linked List', difficulty:'Easy', type:'Coding', q:'Write an algorithm to reverse a singly linked list in O(N) time and O(1) space.' },
  { id:'dsa2', cat:'DSA', title:'Two Sum Problem', difficulty:'Easy', type:'Coding', q:'Given an array and a target sum, return indices of two numbers that add up to the target.' },
  { id:'dsa3', cat:'DSA', title:'Detect Cycle in Linked List', difficulty:'Medium', type:'Coding', q:'How would you detect a cycle in a linked list efficiently?' },
  { id:'dsa4', cat:'DSA', title:'Binary Search', difficulty:'Easy', type:'Coding', q:'Implement binary search on a sorted array.' },
  { id:'sd1', cat:'System Design', title:'Design a URL Shortener', difficulty:'Hard', type:'System Design', q:'Design a URL shortening service like bit.ly.' },
  { id:'sd2', cat:'System Design', title:'Design Instagram Feed', difficulty:'Hard', type:'System Design', q:'How would you design the Instagram news feed for 500M users?' },
  { id:'os1', cat:'OS', title:'Deadlock Conditions', difficulty:'Medium', type:'MCQ', q:'What are the four necessary conditions for a deadlock to occur?' },
  { id:'beh1', cat:'Behavioral', title:'Tell me about yourself', difficulty:'Easy', type:'HR', q:'Walk me through your technical background and key projects.' }
];

const CARD_COLORS = { Easy: 'badge-green', Medium: 'badge-blue', Hard: 'badge-accent' };

function renderInterviewGrid(cat = 'all') {
  const grid = document.getElementById('interviewGrid');
  if (!grid) return;

  const filtered = INTERVIEW_QS.filter(q => {
    if (cat === 'all') return true;
    if (cat === 'DSA') return q.cat === 'DSA';
    if (cat === 'System Design') return q.cat === 'System Design';
    if (cat === 'OS') return q.cat === 'OS';
    if (cat === 'Behavioral') return q.cat === 'Behavioral';
    if (cat === 'HR') return q.cat === 'HR' || q.cat === 'Behavioral';
    return q.cat === cat;
  });

  grid.innerHTML = '';

  if (filtered.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;padding:2rem;text-align:center;color:var(--mist-dim);">No questions found for category: ${cat}</div>`;
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'glass-card';
    card.style.cssText = 'padding:1.5rem;cursor:pointer;animation:fadeUp .25s ease;';
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.75rem;flex-wrap:wrap;gap:.4rem;">
        <div style="display:flex;gap:.4rem;flex-wrap:wrap;">
          <span class="badge ${CARD_COLORS[item.difficulty]}">${item.difficulty}</span>
          <span class="badge badge-muted">${item.type}</span>
          <span class="badge badge-muted">${item.cat}</span>
        </div>
      </div>
      <h3 style="font-size:14.5px;margin-bottom:.5rem;">${item.title}</h3>
      <p style="font-size:12.5px;color:var(--mist);line-height:1.6;">${item.q}</p>
      <button class="btn btn-primary btn-sm" style="margin-top:1rem;" data-topic="${item.title}">🚀 Start Mock Interview →</button>
    `;

    card.addEventListener('click', () => {
      startMockInterviewForTopic(item.title);
    });

    grid.appendChild(card);
  });
}

function bindFilterEvents() {
  const filterBtns = document.querySelectorAll('#interviewFilter .filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', function() {
      filterBtns.forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      const cat = this.getAttribute('data-icat') || 'all';
      renderInterviewGrid(cat);
    });
  });
}

console.log('[TRACE 1] js/interview.js loaded successfully');

function startMockInterviewForTopic(topic, lessonId = null) {
  const params = new URLSearchParams(window.location.search);
  const companyId = params.get('company') || document.getElementById('simCompany')?.value || 'google';
  const level = params.get('level') || document.getElementById('simDifficulty')?.value || 'sde1';
  const resLessonId = lessonId || params.get('lessonId') || params.get('l');

  console.log('[TRACE 2] js/interview.js -> startMockInterviewForTopic():', { topic, lessonId: resLessonId, companyId, level });

  if (window.InterviewEngine) {
    window.InterviewEngine.startSession({
      topic,
      lessonId: resLessonId ? parseInt(resLessonId, 10) : null,
      companyId,
      level
    });
  } else {
    console.error('[TRACE ERROR] window.InterviewEngine is undefined!');
  }
}

// ── Check URL parameters for auto-start ───────────────────────
function checkUrlAutoStart() {
  const params = new URLSearchParams(window.location.search);
  const lessonId = params.get('lessonId') || params.get('l');
  const topic = params.get('topic') || params.get('t');
  const company = params.get('company') || 'google';
  const level = params.get('level') || 'sde1';

  if (lessonId || topic) {
    startMockInterviewForTopic(topic || 'Lesson Interview', lessonId);
  }
}

// ── Tab navigation ────────────────────────────────────────────
document.querySelectorAll('.prep-tab').forEach(tab => {
  tab.addEventListener('click', function() {
    document.querySelectorAll('.prep-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.prep-panel').forEach(p => p.classList.remove('active'));
    this.classList.add('active');
    const panel = document.getElementById('tab-' + this.getAttribute('data-tab'));
    if (panel) panel.classList.add('active');
  });
});

// ── Simulator Setup Form Submit ─────────────────────────────
document.getElementById('startSimBtn')?.addEventListener('click', () => {
  const type = document.getElementById('simType')?.value || 'technical';
  const diff = document.getElementById('simDifficulty')?.value || 'sde1';
  const company = document.getElementById('simCompany')?.value || 'google';

  if (window.InterviewEngine) {
    window.InterviewEngine.startSession({
      topic: type.toUpperCase() + ' Interview',
      companyId: company,
      level: diff
    });
  }
});

// ── Company Cards ────────────────────────────────────────────
const COMPANIES = [
  { logo: '🔍', name: 'Google', id: 'google', hint: 'Algorithms & Scale' },
  { logo: '📦', name: 'Amazon', id: 'amazon', hint: 'Leadership Principles' },
  { logo: '🪟', name: 'Microsoft', id: 'microsoft', hint: 'Problem Solving' },
  { logo: '👤', name: 'Meta', id: 'meta', hint: 'Coding Speed & Bug-free' },
  { logo: '🍎', name: 'Apple', id: 'apple', hint: 'Architecture & Craft' },
  { logo: '🎬', name: 'Netflix', id: 'netflix', hint: 'High Autonomy & Design' },
  { logo: '🔴', name: 'Oracle', id: 'oracle', hint: 'DB & Infrastructure' },
  { logo: '🅰️', name: 'Adobe', id: 'adobe', hint: 'Algorithms & Performance' },
  { logo: '☁️', name: 'Salesforce', id: 'salesforce', hint: 'Multi-tenant Systems' }
];

function renderCompanyGrid() {
  const grid = document.getElementById('companyGrid');
  if (!grid) return;
  grid.innerHTML = COMPANIES.map(c => `
    <div class="company-card" data-company="${c.id}" style="background:var(--abyss);border:1px solid var(--border);border-radius:10px;padding:1.25rem;text-align:center;cursor:pointer;">
      <div class="company-logo" style="font-size:2rem;margin-bottom:.5rem;">${c.logo}</div>
      <div class="company-name" style="font-weight:700;font-size:14px;color:#fff;">${c.name}</div>
      <div class="company-hint" style="font-size:11px;color:var(--mist-dim);margin-top:.2rem;">${c.hint}</div>
      <button class="btn btn-secondary btn-sm" style="margin-top:.75rem;width:100%;">Start Mock →</button>
    </div>
  `).join('');

  grid.querySelectorAll('.company-card').forEach(card => {
    card.addEventListener('click', () => {
      const companyId = card.getAttribute('data-company');
      if (window.InterviewEngine) {
        window.InterviewEngine.startSession({
          companyId,
          topic: 'Full Technical Interview',
          level: 'sde1'
        });
      }
    });
  });
}

// Initial render
renderInterviewGrid();
bindFilterEvents();
renderCompanyGrid();
checkUrlAutoStart();


