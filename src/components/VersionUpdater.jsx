import React, { useState, useEffect } from 'react';
import { DownloadSimple, X } from '@phosphor-icons/react';

const LOCAL_STORAGE_KEY_DISMISSED = 'uvera_dismissed_version';

// __APP_VERSION__ is injected globally by Vite during build (see vite.config.js)
// Fallback for extreme edge cases where Vite didn't inject it:
const CURRENT_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export default function VersionUpdater() {
  const [show, setShow] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const checkVersion = async () => {
      try {
        const res = await fetch('/version.json?t=' + Date.now());
        if (!res.ok) return;
        
        const data = await res.json();
        const latestVersion = data.version;
        if (!latestVersion || !isMounted) return;

        const dismissedVersion = localStorage.getItem(LOCAL_STORAGE_KEY_DISMISSED);
        
        // If there's a newer version mismatch, and they haven't explicitly dismissed it:
        if (latestVersion !== CURRENT_VERSION && dismissedVersion !== latestVersion) {
          setRemoteVersion(latestVersion);
          setShow(true);
        }
      } catch (err) {
        // Silently skip if network fails, we'll try again next time
      }
    };

    // Check once 4s after mounting, to avoid blocking critical render paths
    const initialTimer = setTimeout(checkVersion, 4000);
    
    // Optionally check periodically (e.g. every 1 hour)
    const intervalTimer = setInterval(checkVersion, 3600000);

    return () => {
      isMounted = false;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, []);

  if (!show) return null;

  const handleUpdate = () => {
    // Note: We don't need to manually store uvera_current_version anymore
    // Because a hard-reload will fetch the latest build and set CURRENT_VERSION.
    localStorage.removeItem(LOCAL_STORAGE_KEY_DISMISSED);
    
    // Hard reload the browser, overriding cache to pick up the new bundle and Service Workers
    window.location.reload(true);
  };

  const handleDismiss = () => {
    if (remoteVersion) {
      localStorage.setItem(LOCAL_STORAGE_KEY_DISMISSED, remoteVersion);
    }
    setShow(false);
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100] animate-in slide-in-from-bottom-5 fade-in duration-500">
      <div className="relative overflow-hidden bg-background-secondary border border-background-tertiary rounded-2xl shadow-2xl p-4 pr-12 w-[320px]">
        {/* Background glow effect for premium feel */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-accent/20 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start gap-4 relative z-10">
          <div className="w-10 h-10 rounded-full bg-accent/10 border border-accent/20 flex flex-shrink-0 items-center justify-center text-accent">
            <DownloadSimple size={20} weight="bold" />
          </div>
          <div>
            <h4 className="text-sm font-medium text-label mb-1">New Version Available</h4>
            <p className="text-xs text-label-secondary mb-3">
              Version {remoteVersion} is ready. Restart the app to apply the latest features and fixes.
            </p>
            <button
              onClick={handleUpdate}
              className="px-4 py-2 bg-accent hover:opacity-90 transition-opacity text-white text-xs font-medium rounded-lg cursor-pointer shadow-sm"
            >
              Update Now
            </button>
          </div>
        </div>

        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-3 right-3 p-1.5 text-label-tertiary hover:text-label hover:bg-background-tertiary transition-colors rounded-full cursor-pointer z-10"
          aria-label="Dismiss update"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}
