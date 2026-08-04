// ============================================================
// backend/services/interview/EvidenceMemoryManager.js
// EduNet — Evidence Accumulating Memory Manager
// ============================================================
'use strict';

const ConceptStateMachine = require('./ConceptStateMachine');

function createEvidenceMemory({ userId, lessonId, topic, companyId, level, rounds, knowledgeGraph }) {
  const sid = 'iv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const nodeStates = {};

  (knowledgeGraph || []).forEach(node => {
    nodeStates[node.id] = ConceptStateMachine.createNodeState(node);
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
    history: [],
    questionsAsked: [],
    answers: [],
    misconceptions: [],
    knowledgeGaps: [],
    confidenceHistory: [],
    evidenceChain: [],
    difficultyTrend: [level || 'sde1'],
    nodeStates,
    repeatedMistakes: [],
    strongAreas: [],
    weakAreas: [],
    startedAt: Date.now()
  };
}

function updateEvidenceMemory(memory, { userMessage, analysis, interviewerReply, targetNodeId }) {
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

    // Update target node state machine
    if (targetNodeId && memory.nodeStates[targetNodeId]) {
      memory.nodeStates[targetNodeId] = ConceptStateMachine.processNodeResponse(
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

  // Recalculate Strong and Weak Areas
  memory.strongAreas = Object.values(memory.nodeStates)
    .filter(n => n.mastered)
    .map(n => n.label);

  memory.weakAreas = Object.values(memory.nodeStates)
    .filter(n => !n.mastered && (n.misconceptions.length > 0 || n.attempts > 0))
    .map(n => n.label);

  return memory;
}

module.exports = {
  createEvidenceMemory,
  updateEvidenceMemory
};
