// ============================================================
// backend/services/interview/VisperConceptGraph.js
// Visper Architecture Alignment: Knowledge Graph & State Machine
// ============================================================
'use strict';

const VISPER_NODE_STATES = {
  UNVISITED: 'UNVISITED',
  INTRODUCED: 'INTRODUCED',
  ASKED: 'ASKED',
  EVALUATED: 'EVALUATED',
  NEEDS_FOLLOWUP: 'NEEDS_FOLLOWUP',
  TEACHING: 'TEACHING',
  VERIFYING: 'VERIFYING',
  APPLICATION: 'APPLICATION',
  MASTERED: 'MASTERED'
};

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
      return graph.map(n => ({
        id: n.id,
        label: n.label,
        difficulty: n.difficulty || 'medium',
        importance: n.importance || 1.0,
        state: VISPER_NODE_STATES.UNVISITED,
        attempts: 0,
        successfulProbes: 0,
        misconceptions: [],
        confidenceScore: 0.0,
        applicationVerified: false,
        edgeCaseVerified: false,
        mastered: false
      }));
    }
  }
  return [
    { id: 'core_concept', label: `Core principles of ${topicName}`, difficulty: 'easy', importance: 1.0, state: VISPER_NODE_STATES.UNVISITED, attempts: 0, successfulProbes: 0, misconceptions: [], confidenceScore: 0.0, applicationVerified: false, edgeCaseVerified: false, mastered: false },
    { id: 'mechanism', label: `Underlying implementation mechanism`, difficulty: 'medium', importance: 0.9, state: VISPER_NODE_STATES.UNVISITED, attempts: 0, successfulProbes: 0, misconceptions: [], confidenceScore: 0.0, applicationVerified: false, edgeCaseVerified: false, mastered: false },
    { id: 'edge_cases', label: 'Boundary conditions and null inputs', difficulty: 'medium', importance: 0.9, state: VISPER_NODE_STATES.UNVISITED, attempts: 0, successfulProbes: 0, misconceptions: [], confidenceScore: 0.0, applicationVerified: false, edgeCaseVerified: false, mastered: false },
    { id: 'complexity', label: 'Time and space complexity bounds', difficulty: 'easy', importance: 0.8, state: VISPER_NODE_STATES.UNVISITED, attempts: 0, successfulProbes: 0, misconceptions: [], confidenceScore: 0.0, applicationVerified: false, edgeCaseVerified: false, mastered: false },
    { id: 'optimization', label: 'Memory and execution speed trade-offs', difficulty: 'hard', importance: 0.7, state: VISPER_NODE_STATES.UNVISITED, attempts: 0, successfulProbes: 0, misconceptions: [], confidenceScore: 0.0, applicationVerified: false, edgeCaseVerified: false, mastered: false }
  ];
}

function processNodeState(nodeState, analysis) {
  nodeState.attempts += 1;
  const isDontKnow = analysis.isDontKnow;
  const hasMisconception = (analysis.misconceptions || []).length > 0;
  const isCorrect = (analysis.conceptsCorrect || []).length > 0 && !hasMisconception && !isDontKnow;

  if (hasMisconception) {
    nodeState.misconceptions = Array.from(new Set([...nodeState.misconceptions, ...analysis.misconceptions]));
  }

  if (isDontKnow) {
    nodeState.state = VISPER_NODE_STATES.TEACHING;
    nodeState.confidenceScore = Math.max(0.0, nodeState.confidenceScore - 0.3);
    nodeState.mastered = false;
  } else if (hasMisconception) {
    nodeState.state = VISPER_NODE_STATES.NEEDS_FOLLOWUP;
    nodeState.confidenceScore = Math.max(0.0, nodeState.confidenceScore - 0.4);
    nodeState.mastered = false;
  } else if (isCorrect) {
    nodeState.successfulProbes += 1;
    nodeState.confidenceScore = Math.min(1.0, nodeState.confidenceScore + 0.35);

    if (nodeState.state === VISPER_NODE_STATES.TEACHING) {
      nodeState.state = VISPER_NODE_STATES.VERIFYING;
    } else if (nodeState.state === VISPER_NODE_STATES.VERIFYING) {
      nodeState.state = VISPER_NODE_STATES.APPLICATION;
      nodeState.applicationVerified = true;
    } else if (nodeState.successfulProbes >= 2) {
      nodeState.state = VISPER_NODE_STATES.APPLICATION;
      nodeState.applicationVerified = true;
    }

    if (nodeState.successfulProbes >= 2 && nodeState.confidenceScore >= 0.75 && nodeState.misconceptions.length === 0) {
      nodeState.state = VISPER_NODE_STATES.MASTERED;
      nodeState.mastered = true;
    }
  }

  return nodeState;
}

function getNextUnvisitedNode(nodeStatesMap) {
  const nodes = Object.values(nodeStatesMap);
  const unvisited = nodes.filter(n => !n.mastered && n.state === VISPER_NODE_STATES.UNVISITED).sort((a, b) => b.importance - a.importance);
  if (unvisited.length > 0) return unvisited[0];

  const unmastered = nodes.filter(n => !n.mastered).sort((a, b) => a.confidenceScore - b.confidenceScore);
  if (unmastered.length > 0) return unmastered[0];

  return nodes[nodes.length - 1];
}

module.exports = {
  VISPER_NODE_STATES,
  getTopicGraph,
  processNodeState,
  getNextUnvisitedNode
};
