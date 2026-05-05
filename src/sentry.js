/**
 * Sentry error monitoring init.
 *
 * Set VITE_SENTRY_DSN env var (Cloudflare Pages → Settings → Env Vars,
 * AND in your local .env.local for dev) to enable. If unset, this module
 * is a no-op — Sentry stays inactive, no crashes from missing config.
 *
 * Get the DSN at sentry.io: New Project → React → copy the DSN string
 * (looks like https://xxx@oNNN.ingest.sentry.io/NNN).
 *
 * Imported by src/main.jsx before ReactDOM.render so init runs as early
 * as possible.
 */
import * as Sentry from '@sentry/react';

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE, // 'production' | 'development'
    // Tag the build so multiple deploys are distinguishable in Sentry.
    // generate-version.mjs writes the package.json version to public/version.json;
    // we read package.json's version at build time via Vite's define.
    release: import.meta.env.VITE_APP_VERSION || 'unknown',

    // Performance monitoring — keep low until we know traffic shape.
    tracesSampleRate: 0.1,

    // Session Replay — disabled by default to keep bundle small + privacy-safe.
    // Enable later if we need to see user interactions before a crash.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,

    // Filter out known noise to keep error budget meaningful.
    ignoreErrors: [
      // Service worker / PWA chunk errors handled by main.jsx auto-reload
      /Failed to fetch dynamically imported module/,
      // Browser extension noise
      /chrome-extension:\/\//,
      /moz-extension:\/\//,
    ],
  });
}

export { Sentry };
