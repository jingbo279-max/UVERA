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

// Sentry DSN — public by design. Sentry DSNs only grant the client permission
// to send events to this specific project; they're meant to live in frontend
// bundles. Hardcoded here so deploys work without the operator needing to
// remember a build-time env var; can still be overridden via VITE_SENTRY_DSN
// if a fork wants to send to a different Sentry project.
const FALLBACK_DSN = 'https://21a3c47a7693d64560407794714ca82f@o4511337293479936.ingest.us.sentry.io/4511341588316160';

const dsn = import.meta.env.VITE_SENTRY_DSN || FALLBACK_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE, // 'production' | 'development'
    release: import.meta.env.VITE_APP_VERSION || 'unknown',

    // Performance monitoring — keep low until we know traffic shape.
    tracesSampleRate: 0.1,

    // Session Replay — disabled by default to keep bundle small + privacy-safe.
    // Enable later if we need to see user interactions before a crash.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,

    // PII handling: DON'T auto-send IP addresses, emails, or other user
    // identifiers by default — that conflicts with our privacy posture
    // (docs/legal/PRIVACY.md doesn't list Sentry as a PII recipient). When we
    // need to debug a specific user's issue, attach context per-event
    // via Sentry.setUser({ id: ... }) explicitly.
    sendDefaultPii: false,

    // Filter out known noise to keep error budget meaningful.
    ignoreErrors: [
      // Service worker / PWA chunk errors handled by main.jsx auto-reload
      /Failed to fetch dynamically imported module/,
      // Browser extension noise
      /chrome-extension:\/\//,
      /moz-extension:\/\//,
      // Supabase auth uses Web Locks API to coordinate token refresh across
      // tabs. When two tabs race, the loser sees an AbortError as the winner
      // steals the lock. Harmless — auth still succeeds in the winner. See
      // https://github.com/supabase/auth-js/issues/762 for upstream tracking.
      /Lock broken by another request with the 'steal' option/,
      /Lock acquired with the 'steal' option/,
      // Cross-tab navigation cancellations — Network errors on aborted fetches
      // when a user navigates away mid-request. Not actionable.
      /AbortError: signal is aborted without reason/,
      /AbortError: The operation was aborted/,
    ],
  });
}

export { Sentry };
