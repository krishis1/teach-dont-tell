const request = require('supertest');
const defaultApp = require('../src/app');

describe('Express API & Signed Session Token Flow', () => {
  test('Reset works, full run completes, and 4th turn or tampered token is rejected', async () => {
    const mockLlm = {
      evaluateTurn: jest
        .fn()
        .mockResolvedValueOnce(
          JSON.stringify({
            classification: 'incorrect',
            misconception: 'linear search',
            reply: 'Start with low = 0 and high = 8 and compute the first mid.'
          })
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            classification: 'correct',
            misconception: null,
            reply: 'Great trace!'
          })
        )
    };

    const app = defaultApp.createApp({ llmClient: mockLlm });

    const newRun = await request(app).post('/api/run/new').expect(200);
    expect(newRun.body.token).toBeTruthy();
    expect(newRun.body.state.turnCount).toBe(0);
    expect(newRun.body.state.hintCount).toBe(0);

    // Tampered token rejected
    await request(app)
      .post('/api/turn')
      .send({ token: `${newRun.body.token}tampered`, message: 'hello' })
      .expect(400);

    // Turn 1 incorrect -> Hint 1
    const turn1 = await request(app)
      .post('/api/turn')
      .send({ token: newRun.body.token, message: 'checks one by one' })
      .expect(200);
    expect(turn1.body.state.turnCount).toBe(1);
    expect(turn1.body.state.hintCount).toBe(1);
    expect(turn1.body.mode).toBe('HINT_1');

    // Turn 2 correct -> Developing summary
    const turn2 = await request(app)
      .post('/api/turn')
      .send({
        token: turn1.body.token,
        message: 'low=0, high=8, mid=4(23)->low=5, mid=6(38)->high=5, mid=5(31). index 5, 3 mids.'
      })
      .expect(200);
    expect(turn2.body.state.status).toBe('solved');
    expect(turn2.body.summary.label).toBe('Developing');

    // Further message after run ends rejected
    await request(app)
      .post('/api/turn')
      .send({ token: turn2.body.token, message: 'another try' })
      .expect(400);

    // Start New Run resets everything
    const resetRun = await request(app).post('/api/run/new').expect(200);
    expect(resetRun.body.state.turnCount).toBe(0);
    expect(resetRun.body.state.hintCount).toBe(0);
    expect(resetRun.body.state.status).toBe('active');
    expect(resetRun.body.state.history).toEqual([]);
  });

  test('API returns fallbackUsed=true when Gemini fails', async () => {
    const failingLlm = {
      evaluateTurn: jest.fn().mockRejectedValue(new Error('Network error'))
    };
    const app = defaultApp.createApp({ llmClient: failingLlm });

    const newRun = await request(app).post('/api/run/new').expect(200);
    const turn1 = await request(app)
      .post('/api/turn')
      .send({ token: newRun.body.token, message: 'first mid is 4... index 5' })
      .expect(200);

    expect(turn1.body.fallbackUsed).toBe(true);
    expect(turn1.body.classification).toBe('partial');
    expect(turn1.body.mode).toBe('HINT_1');
  });

  test('src/app.js exports Express app directly for Vercel and works statelessly across cold instances', async () => {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    let vercelApp;
    try {
      jest.isolateModules(() => {
        vercelApp = require('../src/app');
      });
    } finally {
      if (prevVercel === undefined) {
        delete process.env.VERCEL;
      } else {
        process.env.VERCEL = prevVercel;
      }
    }

    expect(typeof vercelApp).toBe('function');

    const health = await request(vercelApp).get('/api/health').expect(200);
    expect(health.body.ok).toBe(true);

    const newRun = await request(vercelApp).post('/api/run/new').expect(200);
    expect(newRun.body.token).toBeTruthy();

    // Verify a fresh module instance (simulating a different serverless instance) validates the token
    let secondInstanceApp;
    jest.isolateModules(() => {
      secondInstanceApp = require('../src/app');
    });

    const turn1 = await request(secondInstanceApp)
      .post('/api/turn')
      .send({ token: newRun.body.token, message: 'checks one by one' })
      .expect(200);

    expect(turn1.body.state.turnCount).toBe(1);
    expect(turn1.body.state.hintCount).toBe(1);
    expect(turn1.body.mode).toBe('HINT_1');
  });
});
