if (!process.env.VERCEL) {
  require('dotenv').config();
}

const path = require('path');
const express = require('express');
const { PRACTICE_PROBLEM } = require('./domain/problem');
const { createInitialState, signState, verifyToken } = require('./domain/token');
const { processTurn } = require('./domain/tutorEngine');
const { createGeminiClient } = require('./llm/geminiClient');

function toPublicState(state) {
  return {
    turnCount: state.turnCount,
    maxTurns: 3,
    hintCount: state.hintCount,
    maxHints: 2,
    clarificationUsed: state.clarificationUsed,
    hintedBefore: state.hintedBefore,
    status: state.status,
    understandingLabel: state.understandingLabel,
    history: state.history
  };
}

function createApp({ llmClient } = {}) {
  const app = express();
  const activeLlmClient = llmClient !== undefined ? llmClient : createGeminiClient();

  app.use(express.json({ limit: '32kb' }));
  if (!process.env.VERCEL) {
    app.use(express.static(path.join(__dirname, '..', 'public')));
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      problem: PRACTICE_PROBLEM,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY)
    });
  });

  app.post('/api/run/new', (_req, res) => {
    const initialState = createInitialState();
    const token = signState(initialState);
    res.json({
      token,
      state: toPublicState(initialState),
      problem: PRACTICE_PROBLEM
    });
  });

  app.post('/api/turn', async (req, res) => {
    const { token, message = '', action = 'submit' } = req.body || {};
    const state = verifyToken(token);

    if (!state) {
      return res.status(400).json({
        error: 'Invalid or missing run token. Please start a new run.'
      });
    }

    if (action !== 'submit' && action !== 'show_solution') {
      return res.status(400).json({ error: 'Unsupported action.' });
    }

    try {
      const result = await processTurn({
        state,
        message,
        action,
        llmClient: activeLlmClient
      });
      const nextToken = signState(result.state);
      return res.json({
        token: nextToken,
        state: toPublicState(result.state),
        reply: result.reply,
        mode: result.mode,
        classification: result.classification,
        misconception: result.misconception,
        summary: result.summary,
        fallbackUsed: result.fallbackUsed
      });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      return res.status(statusCode).json({ error: err.message || 'Server error' });
    }
  });

  app.use((err, _req, res, _next) => {
    const statusCode = err.statusCode || err.status || 500;
    res.status(statusCode).json({ error: err.message || 'Server error' });
  });

  return app;
}

if (require.main === module && !process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Teach, Don't Tell server listening on http://localhost:${port}`);
  });
}

module.exports = {
  createApp,
  toPublicState
};
