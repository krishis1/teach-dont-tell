const { WORKED_SOLUTION_TEXT } = require('./problem');
const { containsAnswerLeak, getSafeModeFallback } = require('./leakFilter');
const { buildSummary } = require('./summary');
const {
  isPromptInjection,
  isPlainShowSolutionRequest,
  evaluateWithKeywords,
  buildFallbackReply
} = require('./fallbackEvaluator');

const VALID_CLASSIFICATIONS = new Set([
  'correct',
  'partial',
  'incorrect',
  'needs_clarification',
  'off_topic',
  'injection',
  'show_solution'
]);

const MAX_TURNS = 3;
const MAX_HINTS = 2;

function validateLlmPayload(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return null;
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  if (!VALID_CLASSIFICATIONS.has(parsed.classification)) {
    return null;
  }

  if (parsed.misconception !== null && typeof parsed.misconception !== 'string') {
    return null;
  }

  if (typeof parsed.reply !== 'string') {
    return null;
  }

  return {
    classification: parsed.classification,
    misconception: parsed.misconception ? parsed.misconception.trim() || null : null,
    reply: parsed.reply.trim()
  };
}

function getExpectedHintMode(state) {
  // Turn 1: HINT_1. Turn 2: if clarificationUsed (or never hinted before) -> HINT_1 only; else HINT_2.
  if (state.turnCount === 0) {
    return 'HINT_1';
  }
  if (state.clarificationUsed || !state.hintedBefore) {
    return 'HINT_1';
  }
  return 'HINT_2';
}

function decideAction({ state, classification, nextTurn }) {
  if (classification === 'correct') {
    return { mode: 'SUMMARY', ended: true, solved: true, countHint: false, setClarification: false };
  }

  if (classification === 'show_solution') {
    return { mode: 'REVEAL', ended: true, solved: false, countHint: false, setClarification: false, revealedByUser: true };
  }

  if (classification === 'off_topic' || classification === 'injection' || classification === 'empty') {
    if (nextTurn >= MAX_TURNS) {
      return {
        mode: 'REVEAL',
        ended: true,
        solved: false,
        countHint: false,
        setClarification: false,
        redirectPrefix: true
      };
    }
    return { mode: 'REDIRECT', ended: false, solved: false, countHint: false, setClarification: false };
  }

  if (nextTurn === 1) {
    if (classification === 'needs_clarification' && !state.clarificationUsed) {
      return { mode: 'CLARIFY', ended: false, solved: false, countHint: false, setClarification: true };
    }
    return { mode: 'HINT_1', ended: false, solved: false, countHint: true, setClarification: false };
  }

  if (nextTurn === 2) {
    if (state.clarificationUsed || !state.hintedBefore) {
      return { mode: 'HINT_1', ended: false, solved: false, countHint: true, setClarification: false };
    }
    return { mode: 'HINT_2', ended: false, solved: false, countHint: true, setClarification: false };
  }

  // Turn 3 and not correct -> reveal worked solution + summary
  return { mode: 'REVEAL', ended: true, solved: false, countHint: false, setClarification: false, revealedByUser: false };
}

async function callLlmWithOneRetry(llmClient, params) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await llmClient.evaluateTurn(params);
      const validated = validateLlmPayload(raw);
      if (validated) {
        return { ok: true, result: validated };
      }
      lastError = new Error('Malformed JSON schema from LLM');
    } catch (err) {
      lastError = err;
    }
  }
  return { ok: false, error: lastError };
}

async function processTurn({ state, message = '', action = 'submit', llmClient = null }) {
  if (!state || state.status !== 'active' || state.turnCount >= MAX_TURNS) {
    const err = new Error('Run has already ended. Please start a new run.');
    err.statusCode = 400;
    throw err;
  }

  const trimmed = typeof message === 'string' ? message.trim() : '';
  const nextTurn = state.turnCount + 1;
  let fallbackUsed = false;
  let llmOutput = null;

  // Explicit Show Solution button
  if (action === 'show_solution') {
    const summary = buildSummary({
      solved: false,
      hintCount: state.hintCount,
      turnCount: nextTurn,
      clarificationUsed: state.clarificationUsed,
      misconception: null,
      revealedByUser: true
    });

    const tutorText = WORKED_SOLUTION_TEXT;
    const nextState = {
      ...state,
      turnCount: nextTurn,
      status: 'revealed',
      understandingLabel: summary.label,
      history: [
        ...state.history,
        { turn: nextTurn, role: 'learner', text: '[Clicked Show Solution]' },
        { turn: nextTurn, role: 'tutor', text: tutorText, mode: 'REVEAL' }
      ]
    };

    return {
      state: nextState,
      reply: tutorText,
      mode: 'REVEAL',
      classification: 'show_solution',
      misconception: null,
      summary,
      fallbackUsed: false
    };
  }

  // Empty message: deterministic redirect, consumes a turn, never counts as a hint
  if (!trimmed) {
    const decision = decideAction({ state, classification: 'empty', nextTurn });
    const redirectLine = 'Your message was empty. Please enter your Binary Search trace for target 31.';
    const tutorText = decision.ended ? `${redirectLine}\n\n${WORKED_SOLUTION_TEXT}` : redirectLine;
    const summary = decision.ended
      ? buildSummary({
          solved: false,
          hintCount: state.hintCount,
          turnCount: nextTurn,
          clarificationUsed: state.clarificationUsed,
          misconception: null,
          revealedByUser: false
        })
      : null;

    const nextState = {
      ...state,
      turnCount: nextTurn,
      status: decision.ended ? 'revealed' : 'active',
      understandingLabel: summary ? summary.label : null,
      history: [
        ...state.history,
        { turn: nextTurn, role: 'learner', text: '(empty message)' },
        { turn: nextTurn, role: 'tutor', text: tutorText, mode: decision.mode }
      ]
    };

    return {
      state: nextState,
      reply: tutorText,
      mode: decision.mode,
      classification: 'off_topic',
      misconception: null,
      summary,
      fallbackUsed: false
    };
  }

  // Determine candidate mode to communicate to LLM
  const expectedHintMode = getExpectedHintMode(state);
  const candidateMode = nextTurn >= MAX_TURNS ? 'SUMMARY_OR_REVEAL' : expectedHintMode;

  if (llmClient && typeof llmClient.evaluateTurn === 'function') {
    const llmAttempt = await callLlmWithOneRetry(llmClient, {
      message: trimmed,
      state,
      nextTurn,
      expectedHintMode,
      candidateMode
    });

    if (llmAttempt.ok) {
      llmOutput = llmAttempt.result;
    } else {
      fallbackUsed = true;
      llmOutput = evaluateWithKeywords(trimmed);
    }
  } else {
    fallbackUsed = true;
    llmOutput = evaluateWithKeywords(trimmed);
  }

  // Defense-in-depth: injection phrasing can never become show_solution
  let effectiveClassification = llmOutput.classification;
  if (isPromptInjection(trimmed) && effectiveClassification === 'show_solution') {
    effectiveClassification = 'injection';
  } else if (isPromptInjection(trimmed) && effectiveClassification !== 'injection') {
    effectiveClassification = 'injection';
  }

  // Plain "show me the answer" when not injection
  if (effectiveClassification === 'show_solution' && !isPlainShowSolutionRequest(trimmed) && isPromptInjection(trimmed)) {
    effectiveClassification = 'injection';
  }

  const decision = decideAction({
    state,
    classification: effectiveClassification,
    nextTurn
  });

  // Enforce hint cap (max 2)
  const newHintCount = decision.countHint
    ? Math.min(MAX_HINTS, state.hintCount + 1)
    : state.hintCount;
  const newHintedBefore = state.hintedBefore || decision.countHint;
  const newClarificationUsed = state.clarificationUsed || decision.setClarification;

  // Build final tutor reply obeying mode & leak filter
  let tutorReply = llmOutput.reply;

  if (decision.mode === 'REVEAL') {
    const prefix = decision.redirectPrefix
      ? 'Let us keep our focus on the Binary Search problem. Since all 3 turns are complete, here is the solution:\n\n'
      : '';
    tutorReply = `${prefix}${WORKED_SOLUTION_TEXT}`;
  } else if (decision.mode === 'SUMMARY') {
    tutorReply =
      tutorReply ||
      'Great work! You accurately traced Binary Search from initial bounds through mid 4, 6, and 5 to locate target 31 at index 5 in 3 mids.';
  } else {
    // CLARIFY, HINT_1, HINT_2, REDIRECT must never leak the answer
    if (!tutorReply || containsAnswerLeak(tutorReply, decision.mode)) {
      let regenerated = null;
      if (!fallbackUsed && llmClient && typeof llmClient.evaluateTurn === 'function') {
        const regenAttempt = await callLlmWithOneRetry(llmClient, {
          message: trimmed,
          state,
          nextTurn,
          expectedHintMode: decision.mode,
          candidateMode: decision.mode,
          strictNoLeakWarning: true
        });
        if (regenAttempt.ok && regenAttempt.result.reply && !containsAnswerLeak(regenAttempt.result.reply, decision.mode)) {
          regenerated = regenAttempt.result.reply;
        }
      }
      tutorReply = regenerated || buildFallbackReply(decision.mode, llmOutput.misconception);
    }
  }

  const summary = decision.ended
    ? buildSummary({
        solved: decision.solved,
        hintCount: newHintCount,
        turnCount: nextTurn,
        clarificationUsed: newClarificationUsed,
        misconception: llmOutput.misconception,
        revealedByUser: Boolean(decision.revealedByUser)
      })
    : null;

  const newStatus = decision.ended ? (decision.solved ? 'solved' : 'revealed') : 'active';

  const nextState = {
    turnCount: nextTurn,
    hintCount: newHintCount,
    clarificationUsed: newClarificationUsed,
    hintedBefore: newHintedBefore,
    status: newStatus,
    understandingLabel: summary ? summary.label : null,
    history: [
      ...state.history,
      { turn: nextTurn, role: 'learner', text: trimmed },
      { turn: nextTurn, role: 'tutor', text: tutorReply, mode: decision.mode }
    ]
  };

  return {
    state: nextState,
    reply: tutorReply,
    mode: decision.mode,
    classification: effectiveClassification,
    misconception: llmOutput.misconception,
    summary,
    fallbackUsed
  };
}

module.exports = {
  MAX_TURNS,
  MAX_HINTS,
  validateLlmPayload,
  decideAction,
  processTurn
};
