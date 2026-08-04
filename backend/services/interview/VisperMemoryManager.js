// ============================================================
// backend/services/interview/VisperMemoryManager.js
// Visper Architecture Alignment: Unified Memory Window
// ============================================================
'use strict';

const VisperConceptGraph = require('./VisperConceptGraph');

function createVisperMemory({ userId, lessonId, topic, companyId, level, rounds, knowledgeGraph }) {
  const sid = 'iv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const nodeStates = {};

  (knowledgeGraph || []).forEach(node => {
    nodeStates[node.id] = node;
  });

  return {
    id: sid,
    sessionId: sid,
    userId,
    lessonId,
    topic,
    companyId,
    level,
    rounds,
    currentRoundIndex: 0,
    currentRound: rounds[0] || 'intro',
    status: 'in_progress',
    // Visper Episodic Memory (Turn-by-turn dialogue)
    history: [],
    questionsAsked: [],
    answers: [],
    // Visper Audit Memory (LLM Evaluation Chain)
    evidenceChain: [],
    confidenceHistory: [],
    misconceptions: [],
    knowledgeGaps: [],
    difficultyTrend: [level || 'sde1'],
    // Visper Semantic Memory (Graph States)
    nodeStates,
    strongAreas: [],
    weakAreas: [],
    startedAt: Date.now()
  };
}

function updateVisperMemory(memory, { userMessage, analysis, interviewerReply, targetNodeId }) {
  if (userMessage) {
    memory.answers.push({ message: userMessage, timestamp: Date.now() });
    memory.history.push({ role: 'user', message: userMessage, timestamp: Date.now() });
  }

  if (analysis) {
    memory.confidenceHistory.push(analysis.confidenceScore || 70);
    memory.evidenceChain.push({
      timestamp: Date.now(),
      targetNodeId,
      analysis
    });

    if (analysis.misconceptions?.length) {
      memory.misconceptions = Array.from(new Set([...memory.misconceptions, ...analysis.misconceptions]));
    }

    if (analysis.conceptsMissing?.length) {
      memory.knowledgeGaps = Array.from(new Set([...memory.knowledgeGaps, ...analysis.conceptsMissing]));
    }

    // Process Visper Concept State Machine
    if (targetNodeId && memory.nodeStates[targetNodeId]) {
      memory.nodeStates[targetNodeId] = VisperConceptGraph.processNodeState(
        memory.nodeStates[targetNodeId],
        analysis
      );
    }
  }

  if (interviewerReply) {
    memory.history.push({
      role: 'interviewer',
      message: interviewerReply,
      timestamp: Date.now(),
      round: memory.currentRound
    });
  }

  // Update Visper Semantic Memory Summary
  memory.strongAreas = Object.values(memory.nodeStates)
    .filter(n => n.mastered)
    .map(n => n.label);

  memory.weakAreas = Object.values(memory.nodeStates)
    .filter(n => !n.mastered && (n.misconceptions.length > 0 || n.attempts > 0))
    .map(n => n.label);

  return memory;
}

module.exports = {
  createVisperMemory,
  updateVisperMemory
};
