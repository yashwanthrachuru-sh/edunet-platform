// ============================================================
// backend/services/interview/InterviewOrchestrator.js
// EduNet — FAANG Multi-Phase Interview Orchestrator
// ============================================================
'use strict';

const PHASES = [
  'introduction',
  'conceptual',
  'prerequisite_verification',
  'coding',
  'debugging',
  'optimization',
  'system_thinking',
  'behavioral',
  'final_evaluation'
];

function determinePhaseTransition(memory) {
  const currentPhase = memory.currentRound || 'conceptual';
  const nodeStates = Object.values(memory.nodeStates);
  const masteredCount = nodeStates.filter(n => n.mastered).length;
  const totalNodes = nodeStates.length;

  console.log(`[ORCHESTRATOR] Current Phase: ${currentPhase} | Mastered Concept Nodes: ${masteredCount}/${totalNodes}`);

  // Transition from conceptual to coding when >= 75% nodes mastered or 4+ turns
  if ((currentPhase === 'conceptual' || currentPhase === 'intro') && (masteredCount >= Math.ceil(totalNodes * 0.75) || memory.questionsAsked.length >= 4)) {
    return 'coding';
  }

  // Transition from coding to debugging/optimization after coding turn
  if (currentPhase === 'coding') {
    return 'debugging';
  }

  if (currentPhase === 'debugging') {
    return 'optimization';
  }

  if (currentPhase === 'optimization') {
    return 'behavioral';
  }

  if (currentPhase === 'behavioral') {
    return 'final_evaluation';
  }

  return currentPhase;
}

module.exports = {
  PHASES,
  determinePhaseTransition
};
