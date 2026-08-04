// ============================================================
// backend/services/interview/ConversationPlanner.js
// EduNet — Bloom's Taxonomy & Adaptive Conversation Planner
// ============================================================
'use strict';

const BLOOMS_LEVELS = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];

function planNextStep({ memory, analysisResult, focusNode, companyProfile }) {
  console.log('[TRACE 12] ConversationPlanner.planNextStep() executing for round:', memory.currentRound);
  const currentRound = memory.currentRound;
  const turnsInRound = memory.questionsAsked.filter(q => q.round === currentRound).length;

  let action = 'deepen_knowledge';
  let targetConcept = focusNode ? focusNode.label : memory.topic;
  let bloomsLevel = BLOOMS_LEVELS[Math.min(BLOOMS_LEVELS.length - 1, turnsInRound)];
  let nextRound = currentRound;

  // 1. Candidate indicates lack of knowledge
  if (analysisResult?.isDontKnow) {
    action = 'teach_and_simplify';
    bloomsLevel = 'Remember';
    targetConcept = focusNode ? focusNode.label : memory.topic;
  }
  // 2. Misconception detected
  else if (analysisResult?.misconceptions?.length > 0) {
    action = 'correct_and_clarify';
    bloomsLevel = 'Understand';
    targetConcept = analysisResult.misconceptions[0];
  }
  // 3. Partial answer / missing concept (if not already asked)
  else if (analysisResult?.conceptsMissing?.length > 0) {
    const unaskedMissing = analysisResult.conceptsMissing.find(c =>
      !memory.questionsAsked.some(q => (q.prompt || '').toLowerCase().includes(c.toLowerCase()))
    );
    if (unaskedMissing) {
      action = 'probe_missing';
      bloomsLevel = 'Analyze';
      targetConcept = unaskedMissing;
    } else {
      action = 'deepen_knowledge';
      targetConcept = focusNode ? focusNode.label : memory.topic;
    }
  }
  // 4. Candidate gave high-quality answer -> advance round if 2+ turns in conceptual
  else if (turnsInRound >= 2 && memory.currentRoundIndex < memory.rounds.length - 1) {
    const nextRoundIndex = memory.currentRoundIndex + 1;
    nextRound = memory.rounds[nextRoundIndex];
    action = 'transition_round';
    bloomsLevel = nextRound === 'coding' ? 'Apply' : nextRound === 'optimization' ? 'Evaluate' : 'Analyze';
    targetConcept = memory.topic;
  }

  console.log(`[TRACE 12.1] Planner selected objective: ${action} | concept: "${targetConcept}" | Bloom: ${bloomsLevel} | round: ${nextRound}`);

  return {
    action,
    bloomsLevel,
    targetConcept,
    nextRound
  };
}

module.exports = {
  planNextStep,
  BLOOMS_LEVELS
};
