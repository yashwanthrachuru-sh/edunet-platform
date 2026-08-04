// ============================================================
// backend/services/interview/VisperReasoningEngine.js
// Visper Architecture Alignment: Core Reasoning Loop & Action Dispatcher
// ============================================================
'use strict';

const { VISPER_NODE_STATES } = require('./VisperConceptGraph');

function dispatchReasoningAction({ memory, targetNodeState, analysis }) {
  console.log(`[VISPER REASONER] Analyzing graph node: "${targetNodeState?.label}" | Current State: ${targetNodeState?.state}`);

  // 1. Visper Gap Detection: Lack of Knowledge ("I don't know")
  if (analysis?.isDontKnow) {
    return {
      action: 'TEACH',
      reason: 'Visper Gap Detected: Candidate indicated lack of knowledge. Explain core principle in 2 sentences, then ask a foundational question.',
      bloomsLevel: 'Remember',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 2. Visper Refinement: Active Misconception
  if (analysis?.misconceptions?.length > 0) {
    return {
      action: 'CORRECT_AND_PROBE',
      reason: `Visper Refinement: Misconception "${analysis.misconceptions[0]}" detected. Address mistake, then probe prerequisite.`,
      bloomsLevel: 'Understand',
      targetNodeId: targetNodeState.id,
      targetConcept: analysis.misconceptions[0]
    };
  }

  // 3. Node State: TEACHING ➔ Action = VERIFY_CONCEPT
  if (targetNodeState.state === VISPER_NODE_STATES.TEACHING) {
    return {
      action: 'VERIFY_CONCEPT',
      reason: 'Visper Verification: Candidate was taught concept. Ask simple verification question to confirm basic understanding.',
      bloomsLevel: 'Understand',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 4. Node State: VERIFYING ➔ Action = APPLY_CONCEPT
  if (targetNodeState.state === VISPER_NODE_STATES.VERIFYING) {
    return {
      action: 'APPLY_CONCEPT',
      reason: 'Visper Verification: Basic understanding confirmed. Ask application question to verify practical usage.',
      bloomsLevel: 'Apply',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 5. Node State: APPLICATION ➔ Action = CHALLENGE_EDGE_CASE
  if (targetNodeState.state === VISPER_NODE_STATES.APPLICATION && !targetNodeState.edgeCaseVerified) {
    return {
      action: 'CHALLENGE_EDGE_CASE',
      reason: 'Visper Challenge: Application verified. Challenge candidate with boundary condition or edge case.',
      bloomsLevel: 'Analyze',
      targetNodeId: targetNodeState.id,
      targetConcept: targetNodeState.label
    };
  }

  // 6. Node State: MASTERED ➔ Action = ADVANCE_NODE
  if (targetNodeState.mastered) {
    const unvisitedNodes = Object.values(memory.nodeStates).filter(n => !n.mastered);
    if (unvisitedNodes.length > 0) {
      const nextNode = unvisitedNodes.sort((a, b) => b.importance - a.importance)[0];
      return {
        action: 'ADVANCE_NODE',
        reason: `Visper Graph Traversal: Node "${targetNodeState.label}" mastered. Advancing to next concept "${nextNode.label}".`,
        bloomsLevel: 'Understand',
        targetNodeId: nextNode.id,
        targetConcept: nextNode.label
      };
    }

    return {
      action: 'TRANSITION_PHASE',
      reason: 'Visper Phase Transition: All concept nodes in current stage mastered. Advancing to next interview phase.',
      bloomsLevel: 'Apply',
      targetNodeId: targetNodeState.id,
      targetConcept: memory.topic
    };
  }

  // Fallback Action
  return {
    action: 'PROBE_PREREQUISITE',
    reason: `Visper Inquiry: Probing prerequisite details for ${targetNodeState.label}`,
    bloomsLevel: 'Analyze',
    targetNodeId: targetNodeState.id,
    targetConcept: targetNodeState.label
  };
}

module.exports = {
  dispatchReasoningAction
};
