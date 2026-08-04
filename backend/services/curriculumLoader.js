// ============================================================
// backend/services/curriculumLoader.js — EduNet Curriculum Loader
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');

const CURRICULUM_DIR = path.join(__dirname, '..', '..', 'curriculum');
const _registry = new Map();

// Fragment component JSON files that should be ignored during root lesson scanning
const COMPONENT_FILES = new Set([
  'videos.json', 'quiz.json', 'practice.json', 'cheatsheet.json',
  'resources.json', 'beginner.json', 'intermediate.json', 'expert.json',
  'interview.json', 'project.json', 'revision.json', 'module.json', 'roadmap.json'
]);

function init() {
  _registry.clear();
  if (!fs.existsSync(CURRICULUM_DIR)) {
    console.warn(`[CurriculumLoader] Directory ${CURRICULUM_DIR} does not exist.`);
    return;
  }

  function scanDir(dirPath) {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        const filename = entry.name.toLowerCase();

        // Skip fragment component files (e.g. videos.json, quiz.json)
        if (COMPONENT_FILES.has(filename)) continue;

        try {
          const raw = fs.readFileSync(fullPath, 'utf8');
          const data = JSON.parse(raw);

          // Only process valid lesson object payloads with top-level title
          if (!data || typeof data !== 'object' || Array.isArray(data) || !data.title) continue;

          // Standardize key names
          let key = null;
          if (filename.includes('variable')) key = 'variables';
          else if (filename.includes('datatype')) key = 'datatypes';
          else if (filename.includes('condition')) key = 'conditions';
          else if (filename.includes('loop')) key = 'loops';
          else if (filename.includes('function')) key = 'functions';
          else if (filename.includes('array')) key = 'arrays';
          else if (filename.includes('linkedlist') || filename.includes('linked_list')) key = 'linkedlist';
          else if (filename.includes('stack')) key = 'stack';
          else if (filename.includes('queue')) key = 'queue';
          else if (filename.includes('tree')) key = 'trees';
          else if (filename.includes('graph')) key = 'graphs';
          else if (filename.includes('binarysearch') || filename.includes('binary_search')) key = 'binarysearch';
          else if (filename.includes('sql') || filename.includes('dbms')) key = 'database';
          else if (filename.includes('cpu') || filename.includes('scheduling') || filename.includes('operating_system') || filename === 'os.json') key = 'os';
          else if (filename.includes('packet') || filename.includes('routing') || filename.includes('network')) key = 'networking';
          else if (filename.includes('http') || filename.includes('request') || filename.includes('web')) key = 'web_api';

          if (key) {
            _registry.set(key, data);
            console.log(`[CurriculumLoader] Mapped key "${key}" ➔ "${data.title}" (${entry.name})`);
          }
          if (data.id) {
            _registry.set(String(data.id).toLowerCase(), data);
          }
        } catch (err) {
          console.error(`[CurriculumLoader] Failed to read ${fullPath}:`, err.message);
        }
      }
    }
  }

  scanDir(CURRICULUM_DIR);
  console.log(`[CurriculumLoader] Successfully registered ${_registry.size} handcrafted curriculum keys.`);
}

function getCurriculumForLesson(lessonTitle, lessonId, roadmapId, moduleTitle) {
  if (!_registry.size) init();

  const searchStr = `${lessonTitle || ''} ${moduleTitle || ''} ${roadmapId || ''} ${lessonId || ''}`.toLowerCase();

  if (searchStr.includes('stack')) return _registry.get('stack');
  if (searchStr.includes('queue')) return _registry.get('queue');
  if (searchStr.includes('tree') || searchStr.includes('bst')) return _registry.get('trees');
  if (searchStr.includes('graph') || searchStr.includes('bfs') || searchStr.includes('dfs')) return _registry.get('graphs');
  if (searchStr.includes('linked') || searchStr.includes('pointer')) return _registry.get('linkedlist');
  if (searchStr.includes('binary search') || searchStr.includes('binarysearch')) return _registry.get('binarysearch');
  if (searchStr.includes('array') || searchStr.includes('locker')) return _registry.get('arrays');
  if (searchStr.includes('sql') || searchStr.includes('dbms') || searchStr.includes('database')) return _registry.get('database');
  if (searchStr.includes('cpu') || searchStr.includes('scheduling') || searchStr.includes('process') || searchStr.includes('operating system') || searchStr.includes('os')) return _registry.get('os');
  if (searchStr.includes('packet') || searchStr.includes('network') || searchStr.includes('router')) return _registry.get('networking');
  if (searchStr.includes('http') || searchStr.includes('api') || searchStr.includes('web')) return _registry.get('web_api');
  if (searchStr.includes('loop') || searchStr.includes('iteration')) return _registry.get('loops');
  if (searchStr.includes('function') || searchStr.includes('def ')) return _registry.get('functions');
  if (searchStr.includes('condition') || searchStr.includes('if_else') || searchStr.includes('branching')) return _registry.get('conditions');
  if (searchStr.includes('datatype') || searchStr.includes('type')) return _registry.get('datatypes');
  if (searchStr.includes('variable') || searchStr.includes('py_01') || searchStr.includes('python')) return _registry.get('variables');

  // Default DSA fallback to Stack if DSA roadmap
  if (roadmapId === 'dsa' || searchStr.includes('dsa')) {
    return _registry.get('stack');
  }

  return _registry.get('variables');
}

init();

module.exports = {
  init,
  getCurriculumForLesson,
  registry: _registry
};
