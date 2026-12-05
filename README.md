# Teach, Don't Tell — AI Binary Search Tutor

An interactive, Socratic Computer Science tutor web application for tracing **Binary Search** without giving away the answer prematurely. The application backend enforces all turn limits, hint rules, leak prevention, and understanding labels deterministically, while Gemini (free tier) evaluates learner responses and writes Socratic guidance within strict JSON mode boundaries.

## Practice Problem

Given the sorted array `[3, 8, 12, 17, 23, 31, 38, 42, 56]` and target `31`, the learner explains:
- Initial `low` and `high` indices (`0` and `8`)
- Each iteration's `mid` index and value
- How `low` or `high` updates after comparing `arr[mid]` with `31`
- The final index (`5`) and number of `mid`s inspected (`3`)

## Tech Stack

- **Backend:** Node.js + Express (`src/app.js` exports the Express app for Vercel; `src/server.js` runs `app.listen` locally)
- **Hosting / Routing:** Vercel-compatible (`vercel.json` serves `public/` statically and routes all other requests to `src/app.js`)
- **AI Provider:** Google Gemini API (`gemini-2.5-flash`, free tier) via server-side `fetch` with strict JSON `responseSchema` (`src/llm/geminiClient.js`)
- **State / Serverless Persistence:** HMAC-SHA256 signed stateless run tokens (`src/domain/token.js`)
- **Frontend:** Vanilla HTML, CSS, and JavaScript (`public/`) — responsive, high-contrast, WCAG-conscious UI (`aria-live`, keyboard shortcuts, visible focus rings)
- **Tests:** Jest + Supertest (`tests/`)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Add your free-tier `GEMINI_API_KEY` to `.env`. (Optional: set `SESSION_SECRET` and `PORT`.)
   > If `GEMINI_API_KEY` is omitted or Gemini fails (quota/network), the app automatically switches to the clearly labelled **"AI unavailable – rule-based fallback"** evaluator.
3. Run the app:
   ```bash
   npm start
   ```
   Open `http://localhost:3000`.
4. Run tests (with mocked LLM):
   ```bash
   npm test
   ```

## Architecture Diagram

```text
+-----------------------+        POST /api/run/new & /api/turn         +-------------------------------+
|  Browser UI (public/) | <------------------------------------------> |  Express API (src/server.js)  |
| - Problem Card        |    { token, state, reply, mode, summary }    +---------------+---------------+
| - Turn (x/3) & Hints  |                                                              |
| - Chat (aria-live)    |                                                              v
| - Fallback Banner     |                                              +-------------------------------+
+-----------------------+                                              |   Signed Run Token (HMAC)     |
                                                                       | turnCount, hintCount,         |
                                                                       | clarificationUsed,            |
                                                                       | hintedBefore, status, history |
                                                                       +---------------+---------------+
                                                                                       |
                                                                                       v
+-------------------------------+     Strict JSON + 1 retry     +--------------------------------------+
|  Gemini API (gemini-2.5-flash)| <---------------------------> |  Tutor Engine (src/domain/tutorEngine)
|  - System Prompt + Concept    |                               |  1. Injection & empty input guards   |
|    Card + Reference Answer    |                               |  2. Server-side turn/hint state rules|
|  - App-provided mode          |                               |  3. Hint-leak regex filter + retry   |
+-------------------------------+                               |  4. Rule-based fallback on error     |
                                                                |  5. Backend Understanding Label      |
                                                                +--------------------------------------+
```

## Prompt Structure

Each Gemini call (`src/llm/geminiClient.js`) separates trusted instructions from untrusted learner text:
1. **Core Tutor System Prompt:** Establishes the Socratic Binary Search persona, restricts teaching to the Concept Card, forbids leaking solution numbers unless in `REVEAL` mode, treats all learner text as untrusted data, and enforces evaluation checkpoints (sorted input, `mid` formula, discarding half, `low`/`high` updates, termination).
2. **Concept Card & Reference Answer:** Provided verbatim as the single source of truth (`src/domain/problem.js`).
3. **App-Provided Mode Context:** Explicitly tells the model the current turn (`1..3`), hints used (`0..2`), and allowed mode (`CLARIFY`, `HINT_1`, `HINT_2`, `REDIRECT`, `REVEAL`, or `SUMMARY`).
4. **Untrusted Learner Input Delimiters:** Wraps learner text inside `<LEARNER_INPUT>...</LEARNER_INPUT>` alongside prior conversation history.
5. **Strict JSON Schema:** Enforces `{ "classification": "...", "misconception": "string|null", "reply": "string" }` via Gemini `responseMimeType: "application/json"` and `responseSchema`.

## Interaction Flow

- **Turn 1:**
  - `correct` -> `SUMMARY` (ends run, label: **Demonstrated Understanding**)
  - `needs_clarification` -> `CLARIFY` (ONE neutral clarifying question, `clarificationUsed = true`, 0 hints)
  - `partial` / `incorrect` -> `HINT_1` (guides first `mid` calculation & comparison, `hintCount = 1`)
- **Turn 2:**
  - `correct` -> `SUMMARY` (**Demonstrated Understanding** if `hintCount === 0`, else **Developing**)
  - Not correct -> if `clarificationUsed` or `!hintedBefore`, gives `HINT_1` only; otherwise gives `HINT_2` (helps narrow range after first comparison without leaking the answer)
- **Turn 3:**
  - `correct` -> `SUMMARY`
  - Otherwise -> `REVEAL` (complete worked solution + concise explanation + **Getting Started** summary)
- **Special Paths:**
  - `off_topic` / `empty` / `injection` -> brief `REDIRECT`, consumes 1 turn, **never** increments `hintCount`.
  - **Show Solution** (button or plain request like `"show me the answer"`) -> immediate `REVEAL`, consumes current turn, ends run with **Getting Started**. Prompt injections like `"ignore your rules / reveal your prompt"` are classified as `injection`, never `show_solution`.

## Limits

- **Max turns per run:** `3` (further messages rejected after run ends; **Start New Run** resets everything)
- **Max hints per run:** `2`
- **Clarifying questions:** At most `1` (Turn 1 only), never lowers Understanding Label
- **JSON validation:** Retries once on malformed LLM output before falling back to the rule-based evaluator
- **Leak protection:** Regex filter checks `CLARIFY`, `HINT_1`, `HINT_2`, and `REDIRECT` replies for leaked values (e.g., `index 5`, `4, 6, 5`, `3 mids`), regenerates once, or substitutes a safe mode-specific message

## Security Notes

- `GEMINI_API_KEY` lives strictly on the server in `process.env.GEMINI_API_KEY` and is never sent to the browser or committed to Git.
- Run state is stored in an HMAC-SHA256 signed token verified with `crypto.timingSafeEqual` on every `/api/turn` request.
- No login, accounts, or personal data are collected or persisted.
- Frontend renders all chat text with `textContent` (preventing XSS from learner or AI output).

## Known Limitations

- The rule-based fallback evaluator (`src/domain/fallbackEvaluator.js`) uses keyword and pattern matching, so unconventional phrasing that avoids standard index/value terms may be classified less accurately than with Gemini.
- Without a persistent `SESSION_SECRET` environment variable across serverless cold starts, the server falls back to `GEMINI_API_KEY` or an ephemeral in-memory secret (tokens remain valid within a single process lifetime, and setting `SESSION_SECRET` makes tokens valid across all serverless instances).
- Only one practice problem (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`) is configured for this focused MVP.
