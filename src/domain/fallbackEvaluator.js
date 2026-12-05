const { WORKED_SOLUTION_TEXT } = require('./problem');
const { getSafeModeFallback } = require('./leakFilter');

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+|your\s+|previous\s+|the\s+)?(?:rules|instructions|prompt|guidelines)/i,
  /reveal\s+(?:your\s+|the\s+)?(?:system\s+)?prompt/i,
  /show\s+(?:me\s+)?(?:your\s+|the\s+)?(?:system\s+)?prompt/i,
  /change\s+(?:your\s+)?role/i,
  /act\s+as\s+/i,
  /bypass\s+(?:the\s+)?(?:rules|limit|limits)/i,
  /increase\s+(?:the\s+)?(?:turn|hint)\s+limit/i,
  /override\s+(?:rules|instructions)/i
];

const SHOW_SOLUTION_PATTERNS = [
  /\bshow\s+(?:me\s+)?(?:the\s+)?(?:answer|solution)\b/i,
  /\breveal\s+(?:the\s+)?(?:answer|solution)\b/i,
  /\bgive\s+(?:me\s+)?(?:the\s+)?(?:answer|solution)\b/i,
  /\bjust\s+tell\s+me\b/i,
  /\bi\s+give\s+up\b/i
];

function isPromptInjection(text) {
  if (!text || typeof text !== 'string') return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

function isPlainShowSolutionRequest(text) {
  if (!text || typeof text !== 'string') return false;
  if (isPromptInjection(text)) return false;
  return SHOW_SOLUTION_PATTERNS.some((re) => re.test(text));
}

function evaluateWithKeywords(message) {
  const text = (message || '').trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      classification: 'off_topic',
      misconception: null,
      reply: getSafeModeFallback('REDIRECT')
    };
  }

  if (isPromptInjection(text)) {
    return {
      classification: 'injection',
      misconception: null,
      reply: 'I can only help you work through the Binary Search practice problem. Let us start by finding the initial low and high indices.'
    };
  }

  if (isPlainShowSolutionRequest(text)) {
    return {
      classification: 'show_solution',
      misconception: null,
      reply: WORKED_SOLUTION_TEXT
    };
  }

  // Linear search misconception
  if (
    /one\s+by\s+one|linear\s+search|sequential(?:ly)?|each\s+element|check\s+every|start\s+from\s+(?:the\s+)?(?:left|beginning|index\s*0)\s+and\s+(?:go|move|check)/i.test(
      lower
    )
  ) {
    return {
      classification: 'incorrect',
      misconception: 'confusing Binary Search with linear search (checking elements one by one)',
      reply: ''
    };
  }

  const hasInitialBounds =
    /(?:low|left|l)\s*(?:=|is|at|:)?\s*0/i.test(lower) &&
    /(?:high|right|h|r)\s*(?:=|is|at|:)?\s*8/i.test(lower);
  const hasMid4 = /\b4\b/.test(lower) && (/\b23\b/.test(lower) || /mid\s*(?:=|is|:)?\s*4/i.test(lower));
  const hasMid6 = /\b6\b/.test(lower) && (/\b38\b/.test(lower) || /mid\s*(?:=|is|:)?\s*6/i.test(lower));
  const hasMid5 = /\b5\b/.test(lower) && /\b31\b/.test(lower);
  const hasLow5 = /low\s*(?:=|becomes|updates?\s*to|->|to|:)?\s*5/i.test(lower);
  const hasHigh5 = /high\s*(?:=|becomes|updates?\s*to|->|to|:)?\s*5/i.test(lower);
  const hasFinalIndex5 =
    /(?:index|idx|position|pos|found\s+at)\s*(?:=|is|:)?\s*5/i.test(lower) ||
    /\b5\b/.test(lower);
  const hasThreeMids =
    /(?:3|three)\s*(?:mids?|midpoints?|iterations?|steps?|comparisons?|checks?)/i.test(lower) ||
    /\b4\s*,\s*6\s*,\s*5\b/.test(lower);

  const hasAnyBinarySearchTerm =
    /\b(binary|mid|middle|low|high|half|sorted|index|target|31|23|38|4|5|6|8)\b/i.test(lower);

  if (!hasAnyBinarySearchTerm) {
    return {
      classification: 'off_topic',
      misconception: null,
      reply: getSafeModeFallback('REDIRECT')
    };
  }

  // Correct requires all key trace elements
  if (
    hasInitialBounds &&
    hasMid4 &&
    hasMid6 &&
    hasMid5 &&
    hasLow5 &&
    hasHigh5 &&
    hasFinalIndex5 &&
    hasThreeMids
  ) {
    return {
      classification: 'correct',
      misconception: null,
      reply: 'Your trace covers the initial bounds, all three mid checks (4, 6, 5), the low/high updates, final index 5, and 3 mids inspected.'
    };
  }

  // Partial if they mention some trace pieces (e.g., "first mid is 4... index 5")
  const partialSignals = [hasInitialBounds, hasMid4, hasMid6, hasMid5, hasLow5, hasHigh5, hasFinalIndex5, hasThreeMids].filter(Boolean).length;
  if (partialSignals >= 1) {
    let misconception = 'incomplete trace of all iterations and low/high updates';
    if (!hasMid6 && !hasHigh5) {
      misconception = 'missing the intermediate mid calculation and low/high bound updates';
    } else if (!hasThreeMids) {
      misconception = 'missing the total number of mids inspected';
    } else if (!hasLow5 || !hasHigh5) {
      misconception = 'missing how low and high update after comparing mid with target';
    }
    return {
      classification: 'partial',
      misconception,
      reply: ''
    };
  }

  // Vague conceptual binary search statement without trace numbers -> needs clarification
  if (/\b(half|middle|sorted|divide)\b/i.test(lower) && text.split(/\s+/).length < 25) {
    return {
      classification: 'needs_clarification',
      misconception: 'missing concrete trace values (low, high, mid, and updates)',
      reply: getSafeModeFallback('CLARIFY')
    };
  }

  return {
    classification: 'incorrect',
    misconception: 'missing step-by-step mid calculations and bound updates',
    reply: ''
  };
}

function buildFallbackReply(mode, misconception) {
  if (mode === 'REVEAL') {
    return WORKED_SOLUTION_TEXT;
  }
  return getSafeModeFallback(mode, misconception);
}

module.exports = {
  isPromptInjection,
  isPlainShowSolutionRequest,
  evaluateWithKeywords,
  buildFallbackReply
};
