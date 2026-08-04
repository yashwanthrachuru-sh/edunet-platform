// ============================================================
// backend/services/interview/ReasoningEngine.js
// EduNet — FAANG AI Reasoning Engine
// ============================================================
'use strict';

const { STATES } = require('./ConceptStateMachine');

function determineNextAction({ memory, targetNodeState, analysis }) {
  console.log('[REASONING ENGINE] Evaluating action for node:', targetNodeState?.label, 'State:', targetNodeState?.state);

  // 1. Candidate says "I don't know" or has empty response
  if (analysis?.isDontKnow) {
    return {
      action: 'TEACH',
      reason: 'Candidate indicated lack of knowledge. Explain core principle in 2 sentences, then ask a foundational question.',
      bloomsLevel: 'Remember',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 2. Active Misconception
  if (analysis?.misconceptions?.length > 0) {
    return {
      action: 'CORRECT_AND_PROBE',
      reason: `Misconception detected: "${analysis.misconceptions[0]}". Address mistake constructively, then probe prerequisite.`,
      bloomsLevel: 'Understand',
      targetNodeId: targetNodeState.id,
      targetConcept: analysis.misconceptions[0]
    };
  }

  // 3. Node is in TEACHING state ➔ Verify understanding
  if (targetNodeState.state === STATES.TEACHING) {
    return {
      action: 'VERIFY_CONCEPT',
      reason: 'Candidate was taught the concept. Ask an easier verification question to confirm basic understanding.',
      bloomsLevel: 'Understand',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 4. Node is in VERIFYING state ➔ Ask application question
  if (targetNodeState.state === STATES.VERIFYING) {
    return {
      action: 'APPLY_CONCEPT',
      reason: 'Basic understanding confirmed. Ask an application question to verify practical usage.',
      bloomsLevel: 'Apply',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 5. Node is in APPLICATION state ➔ Challenge with Edge Case
  if (targetNodeState.state === STATES.APPLICATION && !targetNodeState.edgeCaseVerified) {
    return {
      action: 'CHALLENGE_EDGE_CASE',
      reason: 'Application verified. Challenge candidate with a boundary condition or edge case.',
      bloomsLevel: 'Analyze',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 6. Current Node Mastered ➔ Find Next Unvisited Node
  if (targetNodeState.mastered) {
    const unvisitedNodes = Object.values(memory.nodeStates).filter(n => !n.mastered);
    if (unvisitedNodes.length > 0) {
      const nextNode = unvisitedNodes.sort((a, b) => b.importance - a.importance)[0];
      return {
        action: 'ADVANCE_NODE',
        reason: `Previous node "${targetNodeState.label}" mastered. Advancing to next unvisited concept "${nextNode.label}".`,
        bloomsLevel: 'Understand',
        targetNodeId: nextNode.id,
        targetConcept: nextNode.label
      };
    }

    // 7. All Nodes Mastered ➔ Transition Interview Phase
    return {
      action: 'TRANSITION_PHASE',
      reason: 'All conceptual nodes mastered. Transitioning to Coding Round.',
      bloomsLevel: 'Apply',
      targetNodeId: targetNodeState.id,
      targetConcept: memory.topic
    };
  }

  // Fallback default action
  return {
    action: 'PROBE_PREREQUISITE',
    reason: `Deepening inquiry on ${targetNodeState.label}`,
    bloomsLevel: 'Analyze',
    targetNodeId: targetNodeState.id,
    targetConcept: targetNodeState.label
  };
}

module.exports = {
  determineNextAction
};
