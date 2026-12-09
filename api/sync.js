// LIOR TRAY — cloud sync (Supabase table lior_tray_state, row "lior_main").
// GET  → { ok, payload, updatedAt }
// POST { payload, baseUpdatedAt? } → { ok, updatedAt }
//   When baseUpdatedAt is sent and the cloud copy is newer, the write is
//   rejected with 409 + the newer cloud copy, so an outdated device never
//   overwrites fresher data.

const { applyCors, hasAppAccess, denied, parseJsonBody, supabaseConfig } = require('./_lib/security');

const MAX_BODY = 2 * 1024 * 1024;

module.exports = async function handler(req, res) {
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
  if (!hasAppAccess(req)) return denied(res);

  const supa = supabaseConfig();
  if (!supa.url || !supa.key) {
    return res.status(503).json({ ok: false, error: 'Cloud sync is not configured on the server.' });
  }
  const tableUrl = `${supa.url}/rest/v1/lior_tray_state`;

  async function readRow() {
    const r = await fetch(`${tableUrl}?id=eq.lior_main&select=payload,updated_at`, { headers: supa.headers });
    const rows = await r.json().catch(() => []);
    if (!r.ok) {
      const e = new Error('Cloud read failed');
      e.status = r.status;
      throw e;
    }
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }

  try {
    if (req.method === 'GET') {
      const row = await readRow();
      return res.status(200).json({
        ok: true,
        payload: row ? row.payload : null,
        updatedAt: row ? row.updated_at : null
      });
    }

    if (req.method === 'POST') {
      const body = parseJsonBody(req, MAX_BODY);
      const payload = body.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return res.status(400).json({ ok: false, error: 'Missing payload' });
      }

      if (body.baseUpdatedAt) {
        const row = await readRow();
        if (row && row.updated_at && Date.parse(row.updated_at) > Date.parse(body.baseUpdatedAt)) {
          return res.status(409).json({
            ok: false,
            conflict: true,
            payload: row.payload,
            updatedAt: row.updated_at
          });
        }
      }

      const nowIso = new Date().toISOString();
      const r = await fetch(`${tableUrl}?on_conflict=id`, {
        method: 'POST',
        headers: { ...supa.headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{ id: 'lior_main', payload, updated_at: nowIso }])
      });
      if (!r.ok) {
        return res.status(502).json({ ok: false, error: 'Cloud write failed' });
      }
      return res.status(200).json({ ok: true, updatedAt: nowIso });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    return res.status(status).json({ ok: false, error: (err && err.message) || 'Sync server error' });
  }
};
