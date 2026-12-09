import { defineConfig, type Plugin } from 'vite';

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/",
  "connect-src 'self' https://www.googleapis.com https://sheets.googleapis.com https://accounts.google.com",
  'frame-src https://accounts.google.com',
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function strictCspPlugin(): Plugin {
  return {
    name: 'gdiary-strict-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP_POLICY}" />`
      );
    },
  };
}

export default defineConfig({
  plugins: [strictCspPlugin()],
  build: {
    target: 'es2022',
    minify: false,
  },
});
