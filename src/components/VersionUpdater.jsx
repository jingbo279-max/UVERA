import React, { useState, useEffect } from 'react';
import { DownloadSimple, X } from '@phosphor-icons/react';

// Simulated server verison for demonstration
const SIMULATED_LATEST_VERSION = '1.0.6';
const LOCAL_STORAGE_KEY_UPDATED = 'uvera_current_version';
const LOCAL_STORAGE_KEY_DISMISSED = 'uvera_dismissed_version';

export default function VersionUpdater() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Check if the user is already on the latest version or dismissed this specific version
    const currentVersion = localStorage.getItem(LOCAL_STORAGE_KEY_UPDATED) || '1.0.0';
    const dismissedVersion = localStorage.getItem(LOCAL_STORAGE_KEY_DISMISSED);

    if (currentVersion === SIMULATED_LATEST_VERSION || dismissedVersion === SIMULATED_LATEST_VERSION) {
      return; 
    }

    // Simulate checking for a version update 4 seconds after app launch
    const timer = setTimeout(() => {
      setShow(true);
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  const handleUpdate = () => {
    // Mark the new version as installed
    localStorage.setItem(LOCAL_STORAGE_KEY_UPDATED, SIMULATED_LATEST_VERSION);
    localStorage.removeItem(LOCAL_STORAGE_KEY_DISMISSED);
    
    // In a real PWA context, this would trigger the service worker's skipWaiting
    // followed by a reload. Here we simulate it with a hard reload.
    window.location.reload(true);
  };

  const handleDismiss = () => {
    // Dismiss the prompt for this specific version so it doesn't repeatedly annoy the user
    localStorage.setItem(LOCAL_STORAGE_KEY_DISMISSED, SIMULATED_LATEST_VERSION);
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
              Version {SIMULATED_LATEST_VERSION} is ready. Restart the app to apply the latest features and fixes.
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
