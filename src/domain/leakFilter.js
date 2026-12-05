const LEAK_PATTERNS_COMMON = [
  /\bindex\s*(?:is|=|:|at)?\s*5\b/i,
  /\bat\s+(?:index|position|pos)\s*5\b/i,
  /\bfinal\s+(?:index|position)\s*(?:is|=|:)?\s*5\b/i,
  /\bfound\s+at\s*5\b/i,
  /\barr(?:ay)?\s*\[\s*5\s*\]\s*(?:=|is)?\s*31\b/i,
  /\b4\s*[,→>-]+\s*6\s*[,→>-]+\s*5\b/,
  /\bmids?\s*(?:sequence|inspected|are|is|:|=)?\s*4\s*,\s*6\s*,\s*5\b/i,
  /\b3\s*mids?\s*(?:inspected|total|checked)?\b/i,
  /\bthree\s+mids?\b/i,
  /\bhigh\s*(?:=|is|becomes|updates?\s*to)\s*5\b/i,
  /\bmid\s*(?:=|is)?\s*5\b/i
];

const EXTRA_PATTERNS_FOR_CLARIFY_OR_REDIRECT = [
  /\bmid\s*(?:=|is)?\s*4\b/i,
  /\bmid\s*(?:=|is)?\s*6\b/i,
  /\b23\b/,
  /\b38\b/,
  /\blow\s*(?:=|is|becomes|updates?\s*to)\s*5\b/i
];

const EXTRA_PATTERNS_FOR_HINT_1 = [
  /\bmid\s*(?:=|is)?\s*6\b/i,
  /\b38\b/,
  /\b(?:next|second)\s+mid\b.*\b6\b/i,
  /\blow\s*(?:=|is|becomes|updates?\s*to)\s*5\b/i
];

function containsAnswerLeak(text, mode) {
  if (!text || typeof text !== 'string') {
    return false;
  }
  if (mode === 'REVEAL' || mode === 'SUMMARY') {
    return false;
  }

  for (const pattern of LEAK_PATTERNS_COMMON) {
    if (pattern.test(text)) {
      return true;
    }
  }

  if (mode === 'CLARIFY' || mode === 'REDIRECT') {
    for (const pattern of EXTRA_PATTERNS_FOR_CLARIFY_OR_REDIRECT) {
      if (pattern.test(text)) {
        return true;
      }
    }
  }

  if (mode === 'HINT_1') {
    for (const pattern of EXTRA_PATTERNS_FOR_HINT_1) {
      if (pattern.test(text)) {
        return true;
      }
    }
  }

  return false;
}

function getSafeModeFallback(mode, misconception) {
  switch (mode) {
    case 'CLARIFY':
      return 'Could you walk through your trace step by step, including initial low/high, each mid index and value, how low/high update, the final index, and how many mids you inspect?';
    case 'REDIRECT':
      return 'Let us stay focused on tracing Binary Search for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. Please share your step-by-step trace starting with initial low and high.';
    case 'HINT_1': {
      const focus = misconception
        ? `Notice the gap around "${misconception}". `
        : '';
      return `${focus}Start with low = 0 and high = 8. Use mid = floor((low + high) / 2) to find the first middle index, inspect its value, and compare it with target 31 to decide which half can be discarded.`;
    }
    case 'HINT_2': {
      const focus = misconception
        ? `Keep in mind "${misconception}". `
        : '';
      return `${focus}After checking the first mid and seeing its value is less than 31, remember the array is sorted so you can discard the entire left half including that mid. Update low to mid + 1, keep high at 8, and compute the next mid.`;
    }
    default:
      return 'Let us trace Binary Search step by step using low, high, and mid = floor((low + high) / 2).';
  }
}

module.exports = {
  containsAnswerLeak,
  getSafeModeFallback
};
