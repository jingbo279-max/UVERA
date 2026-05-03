import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import IndexPage from '../index.jsx'
import AdminLogin from './pages/admin/AdminLogin.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import HeroARTest from './pages/HeroARTest.jsx'
import './design-system/tokens/index.css'
import { Agentation } from 'agentation'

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
        <Routes>
          <Route path="/" element={<IndexPage />} />
          <Route path="/create" element={<IndexPage />} />
          <Route path="/discover" element={<IndexPage />} />
          <Route path="/discover/browse" element={<IndexPage />} />
          <Route path="/discover/s/:id" element={<IndexPage />} />
          <Route path="/library" element={<IndexPage />} />
          <Route path="/studio" element={<IndexPage />} />
          <Route path="/subscription" element={<IndexPage />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          {/* Dev-only Hero AR 视觉实测页 — 决策确定后删除 */}
          <Route path="/test/hero-ar" element={<HeroARTest />} />
          <Route path="*" element={<IndexPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
    {import.meta.env.DEV && <Agentation />}
  </React.StrictMode>,
)
