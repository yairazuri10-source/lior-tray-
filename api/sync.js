// Vercel Serverless Function — Save as api/sync.js in your lior-tray- GitHub repo
// Uses existing SUPABASE_URL and SUPABASE_ANON_KEY in Vercel Environment Variables

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawSupaUrl = (process.env.SUPABASE_URL || '').trim();
  let supabaseUrl = rawSupaUrl.replace(/\/+$/, '');
  try { supabaseUrl = new URL(rawSupaUrl).origin; } catch (e) {}
  const supabaseKey = (process.env.SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({
      ok: false,
      error: 'SUPABASE_URL or SUPABASE_ANON_KEY missing in Vercel Environment Variables.'
    });
  }

  const tableUrl = `${supabaseUrl}/rest/v1/lior_tray_state`;
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    'Content-Type': 'application/json'
  };

  try {
    if (req.method === 'GET') {
      const r = await fetch(`${tableUrl}?id=eq.lior_main&select=payload,updated_at`, {
        method: 'GET',
        headers
      });
      const rows = await r.json().catch(() => []);
      if (!r.ok) {
        return res.status(r.status).json({ ok: false, error: rows });
      }
      const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      return res.status(200).json({
        ok: true,
        payload: row ? row.payload : null,
        updatedAt: row ? row.updated_at : null
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || !body.payload) {
        return res.status(400).json({ ok: false, error: 'Missing payload' });
      }

      const nowIso = new Date().toISOString();
      const r = await fetch(`${tableUrl}?on_conflict=id`, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify([{
          id: 'lior_main',
          payload: body.payload,
          updated_at: nowIso
        }])
      });

      const saved = await r.json().catch(() => ({}));
      if (!r.ok) {
        return res.status(r.status).json({ ok: false, error: saved });
      }
      return res.status(200).json({ ok: true, updatedAt: nowIso });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Sync server error' });
  }
};
