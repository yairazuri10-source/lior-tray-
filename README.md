# LIOR TRAY

אפליקציית PWA בעברית (RTL) למעקב תוספים, תזונה ותזכורות. התראות דחיפה דרך OneSignal, סנכרון ב-Supabase, ו"רופא" מבוסס Gemini.

## מבנה
- `index.html`, `css/app.css`, `js/profile.js` (כל המידע האישי ב-`window.LT_PROFILE`), `js/app.js`
- `api/` – פונקציות Vercel: `cron.js` (התראות), `sync.js`, `gemini.js`, `_lib/security.js`
- `OneSignalSDKWorker.js` – service worker (אופליין + התראות)

## משתני סביבה (Vercel)
`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APP_ACCESS_CODE`, `ONESIGNAL_REST_API_KEY`, `LIOR_DB_SECRET`; מומלץ: `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`.

## פיתוח ובדיקות
```bash
npm install
npx playwright install chromium
npm start   # שרת מקומי בפורט 8765
npm test    # בדיקות מקצה לקצה
```
המיזוג ל-`main` מפרסם אוטומטית ב-Vercel.
