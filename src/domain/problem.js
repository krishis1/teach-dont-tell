const PRACTICE_PROBLEM = Object.freeze({
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
  initialLow: 0,
  initialHigh: 8,
  expectedMidSequence: [4, 6, 5],
  expectedFinalIndex: 5,
  expectedMidsInspected: 3,
  prompt:
    'Explain how Binary Search locates target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56], including initial low/high, each mid index and value, how low/high change, the final index, and the number of mids inspected.'
});

const CONCEPT_CARD = `CONCEPT CARD: BINARY SEARCH (SOURCE OF TRUTH)
1. Precondition (Why sorted input is required):
   Binary Search requires the input array to be sorted in ascending order. Only because elements are ordered can comparing the middle element with the target guarantee that the target cannot lie in the discarded half.
2. Search Bounds (low and high):
   Initialize low = 0 (first index) and high = array.length - 1 (last index). The candidate search interval is always inclusive: [low, high].
3. Mid Calculation:
   At each step while low <= high, compute mid = Math.floor((low + high) / 2). Inspect array[mid].
4. Comparison and Half-Elimination:
   - If array[mid] === target: target is found at index mid; stop immediately.
   - If array[mid] < target: because the array is sorted, every element at indices <= mid is strictly smaller than target, so discard the left half including mid by setting low = mid + 1 (high stays unchanged).
   - If array[mid] > target: because the array is sorted, every element at indices >= mid is strictly larger than target, so discard the right half including mid by setting high = mid - 1 (low stays unchanged).
5. Termination:
   The algorithm terminates either when array[mid] === target (found) or when low > high (the search interval is empty, meaning the target is absent).
6. Evaluation Checkpoints:
   - Why sorted input matters
   - How mid is calculated: floor((low + high) / 2)
   - Why half the remaining range can be safely discarded
   - How low and high update (mid + 1 / mid - 1, never keeping mid)
   - Why the search terminates (match found or low > high)`;

const REFERENCE_ANSWER = `REFERENCE SOLUTION FOR [3, 8, 12, 17, 23, 31, 38, 42, 56], TARGET = 31:
- Initial bounds: low = 0, high = 8.
- Iteration 1: mid = floor((0 + 8) / 2) = 4. Value at index 4 is 23. Since 23 < 31, discard indices 0..4 and set low = 5 (high remains 8).
- Iteration 2: mid = floor((5 + 8) / 2) = 6. Value at index 6 is 38. Since 38 > 31, discard indices 6..8 and set high = 5 (low remains 5).
- Iteration 3: mid = floor((5 + 5) / 2) = 5. Value at index 5 is 31. Match found!
- Result: Final index = 5, 3 mids inspected (mid sequence: 4, 6, 5).`;

const WORKED_SOLUTION_TEXT = [
  'Here is the complete worked solution for finding **31** in `[3, 8, 12, 17, 23, 31, 38, 42, 56]`:',
  '',
  '1. **Initial bounds:** `low = 0`, `high = 8`.',
  '2. **Iteration 1:** `mid = floor((0 + 8) / 2) = 4` -> `arr[4] = 23`. Because `23 < 31` (and the array is sorted), discard the left half (`0..4`) and update `low = 5` (`high` stays `8`).',
  '3. **Iteration 2:** `mid = floor((5 + 8) / 2) = 6` -> `arr[6] = 38`. Because `38 > 31`, discard the right half (`6..8`) and update `high = 5` (`low` stays `5`).',
  '4. **Iteration 3:** `mid = floor((5 + 5) / 2) = 5` -> `arr[5] = 31`. Target found!',
  '',
  '**Final result:** Found at **index 5** after inspecting **3 mids** (mid sequence: `4, 6, 5`).'
].join('\n');

module.exports = {
  PRACTICE_PROBLEM,
  CONCEPT_CARD,
  REFERENCE_ANSWER,
  WORKED_SOLUTION_TEXT
};
