// ============================================================
// backend/services/interview/VisperInterviewOrchestrator.js
// Visper Architecture Alignment: Stage Orchestrator
// ============================================================
'use strict';

const STAGES = [
  'intro',
  'conceptual',
  'coding',
  'debugging',
  'optimization',
  'behavioral',
  'scorecard'
];

function determineStageTransition(memory) {
  const currentStage = memory.currentRound || 'conceptual';
  const nodeStates = Object.values(memory.nodeStates);
  const masteredCount = nodeStates.filter(n => n.mastered).length;
  const totalNodes = nodeStates.length;

  console.log(`[VISPER ORCHESTRATOR] Stage: ${currentStage} | Mastered Concept Nodes: ${masteredCount}/${totalNodes}`);

  if ((currentStage === 'conceptual' || currentStage === 'intro') && (masteredCount >= Math.ceil(totalNodes * 0.75) || memory.questionsAsked.length >= 4)) {
    return 'coding';
  }

  if (currentStage === 'coding') {
    return 'debugging';
  }

  if (currentStage === 'debugging') {
    return 'optimization';
  }

  if (currentStage === 'optimization') {
    return 'behavioral';
  }

  if (currentStage === 'behavioral') {
    return 'scorecard';
  }

  return currentStage;
}

module.exports = {
  STAGES,
  determineStageTransition
};
