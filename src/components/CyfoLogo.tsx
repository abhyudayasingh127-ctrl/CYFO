import { useState } from 'react';
import { assetUrl } from '../lib/utils';

interface CyfoLogoProps {
  compact?: boolean;
  className?: string;
}

export function CyfoLogo({ compact = false, className = '' }: CyfoLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const size = compact ? 30 : 34;

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      {!imgFailed ? (
        <img
          src={assetUrl('pwa-192x192.png')}
          alt="CYFO app icon"
          width={size}
          height={size}
          onError={() => setImgFailed(true)}
          className="rounded-lg border border-slate-200 dark:border-slate-700/80 object-cover shrink-0 bg-[#080C14]"
        />
      ) : (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="CYFO logo"
          className="shrink-0"
        >
          <defs>
            <linearGradient id="cyfoGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop stopColor="#3B82F6" />
              <stop offset="1" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="10" fill="#080C14" stroke="#1E293B" strokeWidth="1.5" />
          <path
            d="M27.5 13.5C25.5 11.4 22.8 10.2 19.8 10.2C14.1 10.2 9.5 14.6 9.5 20C9.5 25.4 14.1 29.8 19.8 29.8C22.8 29.8 25.5 28.6 27.5 26.5"
            stroke="url(#cyfoGrad)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <line x1="17.5" y1="20" x2="30.5" y2="20" stroke="#F8FAFC" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="27" y="16" width="3" height="8" rx="1.2" fill="#06B6D4" />
          <rect x="30.8" y="17.3" width="2.2" height="5.4" rx="0.9" fill="#3B82F6" />
        </svg>
      )}
      {!compact && (
        <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          CYFO
        </span>
      )}
    </div>
  );
}
