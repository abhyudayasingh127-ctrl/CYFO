import { useState } from 'react';
import { Download, Smartphone, Share, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';
import { assetUrl } from '../lib/utils';

interface PWAInstallButtonProps {
  variant?: 'header' | 'login';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'login' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          title="Install CYFO App"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          Install app
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          title="Install CYFO App"
          aria-label="Install CYFO App"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-500/35 bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-cyan-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Install</span>
        </button>
      )}

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Install CYFO App"
        subtitle="Add CYFO to your home screen or desktop with the app icon."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70">
            <img
              src={assetUrl('pwa-192x192.png')}
              alt="CYFO app icon"
              width={56}
              height={56}
              className="rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 bg-[#080C14]"
            />
            <div>
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                CYFO – Smart Gym
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Opens full-screen like a native app
              </p>
            </div>
          </div>

          {isIOS ? (
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-3">
                <Share className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <p>1. Tap the <strong>Share</strong> icon in Safari toolbar.</p>
              </div>
              <div className="flex items-start gap-3">
                <Smartphone className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-3">
                <MoreVertical className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <p>1. Open this app directly in Chrome or Edge (outside preview frame) and click the browser menu <strong>⋮</strong>.</p>
              </div>
              <div className="flex items-start gap-3">
                <Download className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                <p>2. Select <strong>Install CYFO</strong> or <strong>Add to Home Screen</strong>.</p>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
