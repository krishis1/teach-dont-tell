const crypto = require('crypto');

const DEV_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update('teach-dont-tell-stateless-fallback-secret-v1')
  .digest('hex');

function getSecret() {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }
  if (process.env.GEMINI_API_KEY) {
    return crypto
      .createHmac('sha256', 'teach-dont-tell-token-key')
      .update(process.env.GEMINI_API_KEY)
      .digest('hex');
  }
  return DEV_FALLBACK_SECRET;
}

function createInitialState() {
  return {
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    hintedBefore: false,
    status: 'active',
    understandingLabel: null,
    history: []
  };
}

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function computeHmac(payloadB64, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signState(state, secret = getSecret()) {
  const payload = base64UrlEncode(JSON.stringify(state));
  const sig = computeHmac(payload, secret);
  return `${payload}.${sig}`;
}

function verifyToken(token, secret = getSecret()) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) {
    return null;
  }

  const expectedSig = computeHmac(payloadB64, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.turnCount !== 'number' ||
      typeof parsed.hintCount !== 'number' ||
      typeof parsed.clarificationUsed !== 'boolean' ||
      typeof parsed.hintedBefore !== 'boolean' ||
      typeof parsed.status !== 'string' ||
      !Array.isArray(parsed.history)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

module.exports = {
  createInitialState,
  signState,
  verifyToken
};
