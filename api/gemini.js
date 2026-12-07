// Vercel Serverless Function — Save as api/gemini.js in your lior-tray- GitHub repo
// Set GEMINI_API_KEY once in Vercel -> Project Settings -> Environment Variables

async function callUpstream(url, apiKey, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function getEndpoints(apiKey) {
  const enc = encodeURIComponent(apiKey);
  return [
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${enc}`,
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${enc}`,
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${enc}`,
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${enc}`,
    `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash:generateContent?key=${enc}`,
    `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${enc}`
  ];
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (req.method === 'GET') {
    if (req.query && req.query.diag === '1') {
      if (!apiKey) return res.status(503).json({ ok: false, error: 'GEMINI_API_KEY missing' });
      const testPayload = { contents: [{ role: 'user', parts: [{ text: 'Say OK' }] }] };
      const results = [];
      for (const url of getEndpoints(apiKey)) {
        const cleanUrl = url.split('?')[0];
        const r = await callUpstream(url, apiKey, testPayload);
        results.push({
          endpoint: cleanUrl,
          status: r.status,
          ok: r.ok,
          message: r.ok ? 'WORKING' : ((r.data && r.data.error && r.data.error.message) || JSON.stringify(r.data).slice(0, 180))
        });
      }
      return res.status(200).json({ ok: results.some(x => x.ok), keyPrefix: apiKey.slice(0, 6), results });
    }
    return res.status(200).json({ ok: !!apiKey, configured: !!apiKey });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.'
    });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!payload || !payload.contents) {
      return res.status(400).json({ error: 'Missing contents payload' });
    }

    let lastStatus = 500;
    let lastError = null;

    for (const url of getEndpoints(apiKey)) {
      const r = await callUpstream(url, apiKey, payload);
      if (r.ok) {
        return res.status(200).json(r.data);
      }
      lastStatus = r.status;
      lastError = r.data;
    }

    return res.status(lastStatus).json(lastError || { error: 'Upstream Gemini request failed' });
  } catch (err) {
    return res.status(500).json({ error: err && err.message ? err.message : 'Server error' });
  }
};
