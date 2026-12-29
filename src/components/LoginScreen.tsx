import { useState } from 'react';
import { ArrowRight, ShieldCheck, QrCode, BarChart3 } from 'lucide-react';
import { CyfoLogo } from './CyfoLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CYFO_IMAGES } from '../lib/utils';

interface LoginScreenProps {
  onSignIn: () => Promise<void>;
  error?: string | null;
}

export function LoginScreen({ onSignIn, error }: LoginScreenProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#080C14] text-slate-100">
      {/* Left architectural gym hero */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 overflow-hidden border-r border-slate-800/80">
        <img
          src={CYFO_IMAGES.loginHero}
          alt="CYFO luxury modern gym floor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080C14] via-[#080C14]/65 to-[#080C14]/45" />

        <div className="relative z-10">
          <CyfoLogo />
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="text-sm font-medium text-cyan-400 mb-3">
            Train Smart. Track Progress. Stay Strong.
          </p>
          <h1 className="font-display text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.1] text-balance mb-6">
            One platform to run every floor, coach, and member.
          </h1>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-700/70">
            <div>
              <QrCode className="w-4 h-4 text-cyan-400 mb-2" />
              <p className="text-sm font-medium text-white">QR Check-In</p>
              <p className="text-xs text-slate-400 mt-1">Instant status verification with duplicate protection.</p>
            </div>
            <div>
              <BarChart3 className="w-4 h-4 text-blue-400 mb-2" />
              <p className="text-sm font-medium text-white">Revenue & Plans</p>
              <p className="text-xs text-slate-400 mt-1">Verified fee ledger, receipts & expiry tracking.</p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-white">Role Security</p>
              <p className="text-xs text-slate-400 mt-1">Isolated views for Admin, Trainer, and Member.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-16">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <CyfoLogo />
          </div>
          <div className="ml-auto">
            <PWAInstallButton variant="login" />
          </div>
        </div>

        <div className="max-w-sm w-full mx-auto my-auto py-12">
          <div className="hidden lg:block mb-8">
            <p className="text-xs font-medium text-slate-400">Member, Trainer & Owner Portal</p>
          </div>
          <h2 className="font-display text-3xl font-bold text-white tracking-tight mb-2">
            Sign in to CYFO
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed mb-8">
            Use your verified Google account to access your gym workspace. Permissions apply automatically based on your assigned role.
          </p>

          {error && (
            <div className="mb-6 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>

          <div className="mt-8 pt-6 border-t border-slate-800 space-y-2.5 text-xs text-slate-400">
            <p className="font-medium text-slate-300">Workspace access levels</p>
            <p>Admin / Owner — Full gym operations, finance verification & reports</p>
            <p>Trainer — Assigned members, schedules & QR attendance</p>
            <p>Gym Member — Personal pass, expiry status & payment history</p>
          </div>
        </div>

        <p className="text-xs text-slate-500 text-center lg:text-left">
          CYFO Smart Gym Management · Secure Cloud Data
        </p>
      </div>
    </div>
  );
}
