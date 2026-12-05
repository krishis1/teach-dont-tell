const { PRACTICE_PROBLEM } = require('./problem');

const UNDERSTANDING_LABELS = Object.freeze({
  DEMONSTRATED: 'Demonstrated Understanding',
  DEVELOPING: 'Developing',
  GETTING_STARTED: 'Getting Started'
});

function computeUnderstandingLabel({ solved, hintCount }) {
  if (!solved) {
    return UNDERSTANDING_LABELS.GETTING_STARTED;
  }
  if (hintCount === 0) {
    return UNDERSTANDING_LABELS.DEMONSTRATED;
  }
  return UNDERSTANDING_LABELS.DEVELOPING;
}

function selectSingleNextStep({ solved, misconception }) {
  if (solved && !misconception) {
    return 'Next step: Trace Binary Search on [1, 4, 7, 10, 13] with absent target 6 to practice verifying termination when low > high.';
  }

  const gap = (misconception || '').toLowerCase();
  if (gap.includes('sorted') || gap.includes('linear') || gap.includes('one by one')) {
    return 'Next step: Practice explaining why Binary Search requires a sorted array before discarding half the elements.';
  }
  if (gap.includes('mid') || gap.includes('formula') || gap.includes('floor')) {
    return 'Next step: Practice computing mid = floor((low + high) / 2) on small sub-ranges such as low = 5, high = 8.';
  }
  if (gap.includes('low') || gap.includes('high') || gap.includes('bound') || gap.includes('update')) {
    return 'Next step: Practice updating low = mid + 1 and high = mid - 1 so the inspected mid is never revisited.';
  }
  return 'Next step: Practice tracing each iteration (low, high, mid, value, and bound update) on [2, 5, 9, 14, 20] for target 14.';
}

function buildSummary({ solved, hintCount, turnCount, clarificationUsed, misconception, revealedByUser }) {
  const label = computeUnderstandingLabel({ solved, hintCount });

  let reason;
  if (solved && hintCount === 0) {
    const clarifyNote = clarificationUsed ? ' after answering a neutral clarifying question' : '';
    reason = `You accurately traced Binary Search for target ${PRACTICE_PROBLEM.target} (initial bounds, mid sequence 4, 6, 5, low/high updates, index 5, and 3 mids) in ${turnCount} turn${turnCount === 1 ? '' : 's'} with zero hints${clarifyNote}.`;
  } else if (solved) {
    const gapNote = misconception ? ` after addressing "${misconception}"` : '';
    reason = `You reached the complete Binary Search trace (mid sequence 4, 6, 5, low/high updates, index 5, and 3 mids) in ${turnCount} turn${turnCount === 1 ? '' : 's'} using ${hintCount} hint${hintCount === 1 ? '' : 's'}${gapNote}.`;
  } else if (revealedByUser) {
    reason = `The worked solution was revealed on turn ${turnCount} before a complete trace was submitted.`;
  } else {
    const gapNote = misconception ? ` Key gap observed: ${misconception}.` : '';
    reason = `All ${turnCount} turns were used without a complete trace, so the worked solution was revealed.${gapNote}`;
  }

  const nextStep = selectSingleNextStep({
    solved,
    misconception: solved && hintCount === 0 ? null : misconception
  });

  return {
    label,
    reason,
    nextStep
  };
}

module.exports = {
  UNDERSTANDING_LABELS,
  computeUnderstandingLabel,
  selectSingleNextStep,
  buildSummary
};
