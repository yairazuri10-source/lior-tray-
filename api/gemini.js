// Vercel Serverless Function — Save as api/gemini.js in your lior-tray- GitHub repo
// Self-healing Gemini proxy: tries gemini-3.5-flash-lite first, then auto-discovers
// any available Flash model from Google's /v1beta/models list so it NEVER breaks with 404.

const { applyCors, hasAppAccess, denied, parseJsonBody } = require('./_lib/security');

let cachedWorkingModel = null;

// Only these Gemini request fields are forwarded from the app.
const ALLOWED_FIELDS = ['contents', 'systemInstruction', 'generationConfig', 'safetySettings'];
const MAX_BODY = 4 * 1024 * 1024;

async function callModel(modelName, apiKey, payload) {
  const cleanModel = modelName.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 14000) : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data, model: cleanModel };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function discoverFlashModels(apiKey) {
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      { headers: { 'x-goog-api-key': apiKey } }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data.models)) return [];
    const usable = data.models
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(name => /gemini/i.test(name) && !/embedding|imagen|veo|tts|audio|robotics/i.test(name));

    // Prefer newest flash-lite / flash models first
    usable.sort((a, b) => {
      const score = n => (/3\.5-flash-lite/i.test(n) ? 100 : /flash-lite/i.test(n) ? 90 : /3\.5-flash/i.test(n) ? 85 : /flash/i.test(n) ? 70 : 10);
      return score(b) - score(a);
    });
    return usable.slice(0, 4);
  } catch (e) {
    return [];
  }
}

module.exports = async function handler(req, res) {
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
  if (!hasAppAccess(req)) return denied(res);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: 'AI is not configured on the server.' });
  }

  // Diagnostic endpoint: /api/gemini?diag=1
  if (req.method === 'GET') {
    if (req.query && req.query.diag === '1') {
      const discovered = await discoverFlashModels(apiKey);
      const testModels = Array.from(new Set(['gemini-3.5-flash-lite', 'gemini-3.5-flash'].concat(discovered)));
      const testPayload = { contents: [{ role: 'user', parts: [{ text: 'ענה במילה אחת: עובד' }] }] };
      const results = [];
      for (const m of testModels) {
        const r = await callModel(m, apiKey, testPayload);
        results.push({
          model: m,
          status: r.status,
          ok: r.ok,
          reply: r.ok ? (r.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'OK') : (r.data?.error?.message || 'error')
        });
        if (r.ok) {
          cachedWorkingModel = m;
          break;
        }
      }
      return res.status(200).json({ ok: results.some(x => x.ok), cachedWorkingModel, discovered, results });
    }
    return res.status(200).json({ ok: true, configured: true, cachedWorkingModel });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const raw = parseJsonBody(req, MAX_BODY);
    const payload = {};
    for (const k of ALLOWED_FIELDS) if (raw[k] !== undefined) payload[k] = raw[k];
    if (!Array.isArray(payload.contents) || payload.contents.length === 0) {
      return res.status(400).json({ error: 'Missing contents payload' });
    }

    const baseList = cachedWorkingModel
      ? [cachedWorkingModel, 'gemini-3.5-flash-lite', 'gemini-3.5-flash']
      : ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
    const tried = new Set();
    let lastStatus = 500;
    let lastError = null;

    for (const m of baseList) {
      if (tried.has(m)) continue;
      tried.add(m);
      const r = await callModel(m, apiKey, payload);
      if (r.ok) {
        cachedWorkingModel = m;
        return res.status(200).json(r.data);
      }
      lastStatus = r.status;
      lastError = r.data;
    }

    // Auto-discover any live available Gemini model for this key if base models failed!
    const discovered = await discoverFlashModels(apiKey);
    for (const m of discovered) {
      if (tried.has(m)) continue;
      tried.add(m);
      const r = await callModel(m, apiKey, payload);
      if (r.ok) {
        cachedWorkingModel = m;
        return res.status(200).json(r.data);
      }
      lastStatus = r.status;
      lastError = r.data;
    }

    return res.status(lastStatus).json(lastError || { error: 'No working Gemini model found for this key.' });
  } catch (err) {
    return res.status(err && err.status ? err.status : 500).json({ error: 'Server error' });
  }
};
