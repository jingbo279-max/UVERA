import './sentry.js'  // must run before anything else so init catches early errors
import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import IndexPage from '../index.jsx'
import AdminLogin from './pages/admin/AdminLogin.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import HeroARTest from './pages/HeroARTest.jsx'
// Global version-update toast — was previously mounted only inside
// IndexPage, which meant standalone routes (/series/:id, /my-series,
// /admin, /terms, ...) never showed the prompt to refresh after deploys.
// Mounting at the Router root means every route gets it, including
// freshly-added pages without each having to remember to import it.
import VersionUpdater from './components/VersionUpdater.jsx'
import CookieBanner from './components/CookieBanner.jsx'
// LegalPage lazy-loaded — pulls react-markdown out of the main bundle (~130KB
// gzipped saved on initial load; only paid for by /terms /privacy /content-license visitors).
const LegalPage = lazy(() => import('./pages/LegalPage.jsx'))
// SeriesDetailPage lazy-loaded — only paid for by /series/:id visitors.
const SeriesDetailPage = lazy(() => import('./pages/SeriesDetailPage.jsx'))
const MySeriesPage = lazy(() => import('./pages/MySeriesPage.jsx'))
import './design-system/tokens/index.css'

// Automatically reload when Vite chunk loading fails (usually due to a new deployment)
window.addEventListener('vite:preloadError', (event) => {
  console.warn('Vite preload error (chunk missing). Reloading to fetch new version...');
  window.location.reload();
});

// Register Service Worker for PWA install support (production only)
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        {/* Global overlays — render on top of any route */}
        <VersionUpdater />
        <CookieBanner />
        <Routes>
          <Route path="/" element={<IndexPage />} />
          <Route path="/create" element={<IndexPage />} />
          <Route path="/discover" element={<IndexPage />} />
          <Route path="/discover/browse" element={<IndexPage />} />
          <Route path="/discover/s/:id" element={<IndexPage />} />
          <Route path="/library" element={<IndexPage />} />
          <Route path="/studio" element={<IndexPage />} />
          <Route path="/subscription" element={<IndexPage />} />
          {/* 2026-05-06 Leon — User profile route stub. UserProfilePage
              组件由 Session 3 (scope-3-profile.md) 实现；当前 IndexPage
              fallback 走 catch-all 逻辑落到 discover，等 Session 3 加
              activeSection='user-profile' 处理 + 渲染 UserProfilePage。 */}
          <Route path="/u/:userId" element={<IndexPage />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          {/* Legal docs — slug maps to public/legal/<slug>.md.
              Wrapped in Suspense because LegalPage is lazy-loaded. */}
          <Route path="/terms" element={<Suspense fallback={<div className="p-8 text-zinc-500">Loading…</div>}><LegalPage /></Suspense>} />
          <Route path="/privacy" element={<Suspense fallback={<div className="p-8 text-zinc-500">Loading…</div>}><LegalPage /></Suspense>} />
          <Route path="/content-license" element={<Suspense fallback={<div className="p-8 text-zinc-500">Loading…</div>}><LegalPage /></Suspense>} />
          {/* Series detail + listing — added 2026-05-08 with publish flow */}
          <Route path="/series/:id" element={<Suspense fallback={<div className="p-8 text-zinc-500">Loading…</div>}><SeriesDetailPage /></Suspense>} />
          <Route path="/my-series" element={<Suspense fallback={<div className="p-8 text-zinc-500">Loading…</div>}><MySeriesPage /></Suspense>} />
          {/* Dev-only Hero AR 视觉实测页 — 决策确定后删除 */}
          <Route path="/test/hero-ar" element={<HeroARTest />} />
          <Route path="*" element={<IndexPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>,
)
