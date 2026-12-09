# GDiary

A fast, private, 100% browser-only personal diary web app that saves entries directly to a **`GDiary` Google Sheet** in your own Google Drive.

**Live app:** https://gdiary.johei.fi

## Features

- **Simple 4-column diary (`Entries` tab):** `Date` (editable), `Type` (mandatory), `Text` (optional), and `Extra` (optional).
- **Customizable in Google Sheets (`Config` tab):**
  - Define your own entry types and pick a default type.
  - Attach one or more optional **Extra** fields to any type: `text`, `number`, `yes/no`, or `tags` (with predefined tags + on-the-fly custom tags).
  - Use **Other...** for a one-off temporary type or **Add new...** to save a new type straight to `Config`.
- **Self-documenting (`About` tab):** Created automatically inside your spreadsheet with a quick reference guide.
- **PWA-ready:** Lightweight (~13 kB gzipped), works on desktop and mobile, supports automatic light and dark mode.

## Privacy & Security

- **Zero backend:** There is no server, database, analytics, or cookies. Your browser talks directly to Google APIs.
- **Minimal Google permission (`drive.file`):** GDiary can only create and access the single `GDiary` spreadsheet it creates — it cannot see or read any other files in your Google Drive.
- **Strict Content Security Policy (CSP):** Production builds lock network requests strictly to Google's official endpoints (`accounts.google.com`, `www.googleapis.com`, `sheets.googleapis.com`).
- **Transparent code:** Zero runtime dependencies and unminified production JavaScript so anyone can inspect the live code in browser DevTools.
- **Privacy Policy:** https://gdiary.johei.fi/privacy.html

## Tech Stack

- Vanilla TypeScript + Vite (static build)
- Google Identity Services (OAuth 2.0 Token Model)
- Google Drive API v3 & Google Sheets API v4 (native `fetch`)

## Local Development & Self-Hosting

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Google Drive API** and **Google Sheets API**, configure the OAuth consent screen with the `https://www.googleapis.com/auth/drive.file` scope, and create an **OAuth 2.0 Web Client ID** with `http://localhost:5173` (and/or your production HTTPS origin) under **Authorized JavaScript origins**.
2. Install dependencies and configure your Client ID:
   ```bash
   npm install
   cp .env.example .env.local
   # Set VITE_GOOGLE_CLIENT_ID=...apps.googleusercontent.com in .env.local
   ```
3. Start the local dev server or build static files (`dist/`):
   ```bash
   npm run dev
   npm run build
   ```

## License

[MIT](LICENSE)
