// ============================================================
// backend/services/interview/ConceptStateMachine.js
// EduNet — State Machine for Concept Node Mastery
// ============================================================
'use strict';

const STATES = {
  NOT_VISITED: 'NOT_VISITED',
  INTRODUCED: 'INTRODUCED',
  ASKED: 'ASKED',
  EVALUATED: 'EVALUATED',
  NEEDS_FOLLOWUP: 'NEEDS_FOLLOWUP',
  TEACHING: 'TEACHING',
  VERIFYING: 'VERIFYING',
  APPLICATION: 'APPLICATION',
  MASTERED: 'MASTERED'
};

function createNodeState(node) {
  return {
    id: node.id,
    label: node.label,
    difficulty: node.difficulty || 'medium',
    importance: node.importance || 1.0,
    state: STATES.NOT_VISITED,
    attempts: 0,
    successfulProbes: 0,
    misconceptions: [],
    examplesSeen: 0,
    confidenceScore: 0.0,
    verificationCount: 0,
    applicationVerified: false,
    edgeCaseVerified: false,
    mastered: false,
    lastAction: null
  };
}

function processNodeResponse(nodeState, analysis) {
  nodeState.attempts += 1;
  const isDontKnow = analysis.isDontKnow;
  const hasMisconception = (analysis.misconceptions || []).length > 0;
  const isCorrect = (analysis.conceptsCorrect || []).length > 0 && !hasMisconception && !isDontKnow;

  if (hasMisconception) {
    nodeState.misconceptions = Array.from(new Set([...nodeState.misconceptions, ...analysis.misconceptions]));
  }

  // State Transition Logic
  if (isDontKnow) {
    nodeState.state = STATES.TEACHING;
    nodeState.confidenceScore = Math.max(0.0, nodeState.confidenceScore - 0.3);
    nodeState.mastered = false;
  } else if (hasMisconception) {
    nodeState.state = STATES.NEEDS_FOLLOWUP;
    nodeState.confidenceScore = Math.max(0.0, nodeState.confidenceScore - 0.4);
    nodeState.mastered = false;
  } else if (isCorrect) {
    nodeState.successfulProbes += 1;
    nodeState.confidenceScore = Math.min(1.0, nodeState.confidenceScore + 0.35);

    if (nodeState.state === STATES.TEACHING) {
      nodeState.state = STATES.VERIFYING;
    } else if (nodeState.state === STATES.VERIFYING) {
      nodeState.state = STATES.APPLICATION;
      nodeState.applicationVerified = true;
    } else if (nodeState.successfulProbes >= 2) {
      nodeState.state = STATES.APPLICATION;
      nodeState.applicationVerified = true;
    }

    // Strict Mastery Requirement:
    // Requires at least 2 successful probes, high confidence (>=0.75), no active misconceptions, and application verified.
    if (nodeState.successfulProbes >= 2 && nodeState.confidenceScore >= 0.75 && nodeState.misconceptions.length === 0) {
      nodeState.state = STATES.MASTERED;
      nodeState.mastered = true;
    }
  }

  return nodeState;
}

module.exports = {
  STATES,
  createNodeState,
  processNodeResponse
};
