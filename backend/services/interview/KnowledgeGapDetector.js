// ============================================================
// backend/services/interview/KnowledgeGapDetector.js
// EduNet — Topic Knowledge Graph & Gap Detector
// ============================================================
'use strict';

const KNOWLEDGE_GRAPHS = {
  'reverse linked list': [
    { id: 'pointers', label: 'Pointer manipulation (prev, curr, next)', difficulty: 'easy', importance: 1.0 },
    { id: 'iteration', label: 'Iterative in-place reversal', difficulty: 'medium', importance: 0.9 },
    { id: 'recursion', label: 'Recursive call stack reversal', difficulty: 'hard', importance: 0.8 },
    { id: 'edge_cases', label: 'Null head and single node handling', difficulty: 'medium', importance: 0.9 },
    { id: 'complexity', label: 'O(N) time and O(1) space constraints', difficulty: 'easy', importance: 1.0 }
  ],
  'binary search': [
    { id: 'sorted_requirement', label: 'Precondition of sorted input array', difficulty: 'easy', importance: 1.0 },
    { id: 'divide_conquer', label: 'Search space bisection logic', difficulty: 'easy', importance: 1.0 },
    { id: 'integer_overflow', label: 'Avoiding mid = low + (high - low) / 2 overflow', difficulty: 'medium', importance: 0.9 },
    { id: 'boundary_conditions', label: 'low <= high vs low < high loop condition', difficulty: 'hard', importance: 0.9 },
    { id: 'variants', label: 'Rotated array and lower/upper bound search', difficulty: 'hard', importance: 0.8 }
  ],
  'two sum': [
    { id: 'brute_force', label: 'O(N^2) nested loop approach', difficulty: 'easy', importance: 1.0 },
    { id: 'hash_table', label: 'O(N) HashMap complement lookup', difficulty: 'medium', importance: 1.0 },
    { id: 'duplicates', label: 'Handling duplicate values and identical pairs', difficulty: 'medium', importance: 0.9 },
    { id: 'sorted_two_pointers', label: 'Two-pointer approach for pre-sorted arrays', difficulty: 'hard', importance: 0.8 }
  ],
  'deadlock': [
    { id: 'mutual_exclusion', label: 'Mutual exclusion non-sharable resource', difficulty: 'easy', importance: 1.0 },
    { id: 'hold_and_wait', label: 'Hold and wait resource allocation', difficulty: 'easy', importance: 1.0 },
    { id: 'no_preemption', label: 'No preemption of allocated resources', difficulty: 'medium', importance: 0.9 },
    { id: 'circular_wait', label: 'Circular wait dependency chain', difficulty: 'medium', importance: 1.0 },
    { id: 'bankers_algorithm', label: 'Banker\'s safe state deadlock avoidance', difficulty: 'hard', importance: 0.8 }
  ],
  'system design': [
    { id: 'scalability', label: 'Horizontal vs Vertical scaling trade-offs', difficulty: 'easy', importance: 1.0 },
    { id: 'load_balancing', label: 'Round-robin & consistent hashing load balancing', difficulty: 'medium', importance: 0.9 },
    { id: 'caching', label: 'Redis/Memcached caching strategies', difficulty: 'medium', importance: 0.9 },
    { id: 'database_sharding', label: 'Relational vs NoSQL DB sharding', difficulty: 'hard', importance: 0.9 },
    { id: 'cap_theorem', label: 'Consistency vs Availability trade-offs', difficulty: 'hard', importance: 1.0 }
  ]
};

function getTopicGraph(topicName) {
  const norm = (topicName || '').toLowerCase().trim();
  for (const [key, graph] of Object.entries(KNOWLEDGE_GRAPHS)) {
    if (norm.includes(key)) {
      return graph.map(n => ({ ...n, visited: false, confidence: 0.0, mastered: false }));
    }
  }
  return [
    { id: 'core_concept', label: `Core principles of ${topicName}`, difficulty: 'easy', importance: 1.0, visited: false, confidence: 0.0, mastered: false },
    { id: 'mechanism', label: `Underlying implementation mechanism`, difficulty: 'medium', importance: 0.9, visited: false, confidence: 0.0, mastered: false },
    { id: 'edge_cases', label: 'Boundary conditions and null inputs', difficulty: 'medium', importance: 0.9, visited: false, confidence: 0.0, mastered: false },
    { id: 'complexity', label: 'Time and space complexity bounds', difficulty: 'easy', importance: 0.8, visited: false, confidence: 0.0, mastered: false },
    { id: 'optimization', label: 'Memory and execution speed trade-offs', difficulty: 'hard', importance: 0.7, visited: false, confidence: 0.0, mastered: false }
  ];
}

function updateKnowledgeState(graph, analysisResult) {
  console.log('[TRACE 11] KnowledgeGapDetector.updateKnowledgeState() updating graph nodes');
  const correct = analysisResult.conceptsCorrect || [];
  const missing = analysisResult.conceptsMissing || [];
  const misconceptions = analysisResult.misconceptions || [];

  return graph.map(node => {
    const isCorrect = correct.some(c => c.toLowerCase().includes(node.id) || node.label.toLowerCase().includes(c.toLowerCase()));
    const isMissing = missing.some(m => m.toLowerCase().includes(node.id) || node.label.toLowerCase().includes(m.toLowerCase()));
    const isWrong = misconceptions.some(w => w.toLowerCase().includes(node.id) || node.label.toLowerCase().includes(w.toLowerCase()));

    if (isCorrect) {
      node.visited = true;
      node.confidence = Math.min(1.0, (node.confidence || 0) + 0.5);
      if (node.confidence >= 0.8) node.mastered = true;
    } else if (isWrong) {
      node.visited = true;
      node.confidence = Math.max(0.0, (node.confidence || 0.5) - 0.4);
      node.needsReview = true;
      node.mastered = false;
    } else if (isMissing) {
      node.visited = true;
      node.confidence = Math.max(0.0, (node.confidence || 0.5) - 0.2);
      node.mastered = false;
    }

    return node;
  });
}

function getNextFocusNode(graph) {
  // 1. First unvisited node by importance
  const unvisited = graph.filter(n => !n.visited).sort((a, b) => b.importance - a.importance);
  if (unvisited.length > 0) return unvisited[0];

  // 2. Unmastered nodes needing review
  const unmastered = graph.filter(n => !n.mastered).sort((a, b) => a.confidence - b.confidence);
  if (unmastered.length > 0) return unmastered[0];

  // 3. Fallback to deepest node
  return graph[graph.length - 1];
}

module.exports = {
  getTopicGraph,
  updateKnowledgeState,
  getNextFocusNode
};
