import { useState } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  QrCode,
  BarChart3,
  Eye,
  EyeOff,
  KeyRound,
  UserCheck,
  UserPlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CyfoLogo } from './CyfoLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CYFO_IMAGES } from '../lib/utils';
import { checkMemberIdAvailability, suggestMemberIdFromName } from '../lib/db';

interface LoginScreenProps {
  onMemberSignIn: (memberCode: string, password: string) => Promise<void>;
  onMemberRegister: (input: {
    fullName: string;
    mobile: string;
    memberCode: string;
    password: string;
    confirmPassword: string;
  }) => Promise<void>;
  onOwnerPasswordSignIn: (password: string) => Promise<void>;
  error?: string | null;
}

export function LoginScreen({
  onMemberSignIn,
  onMemberRegister,
  onOwnerPasswordSignIn,
  error,
}: LoginScreenProps) {
  const [tab, setTab] = useState<'member' | 'owner'>('member');
  const [memberMode, setMemberMode] = useState<'login' | 'register'>('login');

  // Member login fields
  const [memberCode, setMemberCode] = useState('');
  const [memberPassword, setMemberPassword] = useState('');

  // Member registration fields
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regMemberId, setRegMemberId] = useState('');
  const [regIdEdited, setRegIdEdited] = useState(false);
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Owner login (strictly single password field)
  const [ownerPassword, setOwnerPassword] = useState('');

  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? error;

  const idCheck = regMemberId.trim() ? checkMemberIdAvailability(regMemberId) : null;

  const handleRegNameChange = (value: string) => {
    setRegName(value);
    if (!regIdEdited) {
      setRegMemberId(value.trim() ? suggestMemberIdFromName(value) : '');
    }
  };

  const handleMemberLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLoading(true);
    try {
      await onMemberSignIn(memberCode, memberPassword);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleMemberRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (regPassword !== regConfirm) {
      setLocalError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await onMemberRegister({
        fullName: regName,
        mobile: regMobile,
        memberCode: regMemberId,
        password: regPassword,
        confirmPassword: regConfirm,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not complete registration.');
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLoading(true);
    try {
      await onOwnerPasswordSignIn(ownerPassword);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Incorrect owner password. Access denied.');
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
              <p className="text-sm font-medium text-white">Daily Attendance</p>
              <p className="text-xs text-slate-400 mt-1">One entry per day with duplicate protection.</p>
            </div>
            <div>
              <BarChart3 className="w-4 h-4 text-blue-400 mb-2" />
              <p className="text-sm font-medium text-white">Revenue & Plans</p>
              <p className="text-xs text-slate-400 mt-1">Verified fee ledger, receipts & expiry tracking.</p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-white">Role Security</p>
              <p className="text-xs text-slate-400 mt-1">Attendance-only Member view & full Owner control.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-14">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <CyfoLogo />
          </div>
          <div className="ml-auto">
            <PWAInstallButton variant="login" />
          </div>
        </div>

        <div className="max-w-sm w-full mx-auto my-auto py-8">
          <div className="hidden lg:block mb-5">
            <p className="text-xs font-medium text-slate-400">Member & Owner Portal</p>
          </div>
          <h2 className="font-display text-3xl font-bold text-white tracking-tight mb-2">
            {tab === 'owner'
              ? 'Owner Login'
              : memberMode === 'register'
              ? 'Member Registration'
              : 'Sign in to CYFO'}
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed mb-6">
            {tab === 'owner'
              ? 'Enter the owner password to open the full management dashboard.'
              : memberMode === 'register'
              ? 'Create your unique Member ID and password to mark daily attendance.'
              : 'Sign in with your Member ID and password to view and mark attendance.'}
          </p>

          {/* Role tab switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('member');
                setLocalError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-colors ${
                tab === 'member'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Member
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('owner');
                setLocalError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-colors ${
                tab === 'owner'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Owner
            </button>
          </div>

          {activeError && (
            <div className="mb-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {activeError}
            </div>
          )}

          {tab === 'member' ? (
            <div className="space-y-4">
              {/* Member Login / Register toggle */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMemberMode('login');
                    setLocalError(null);
                  }}
                  className={`py-2 rounded-lg border font-semibold transition-colors ${
                    memberMode === 'login'
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  Member Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemberMode('register');
                    setLocalError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border font-semibold transition-colors ${
                    memberMode === 'register'
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  New Member
                </button>
              </div>

              {memberMode === 'login' ? (
                <form onSubmit={handleMemberLoginSubmit} className="space-y-4">
                  <label className="block text-xs font-medium text-slate-300">
                    Member ID
                    <input
                      required
                      type="text"
                      autoComplete="username"
                      value={memberCode}
                      onChange={(e) => setMemberCode(e.target.value)}
                      placeholder="e.g. rahulkumar"
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-300">
                    Password
                    <div className="relative mt-1.5">
                      <input
                        required
                        type={showPass ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={memberPassword}
                        onChange={(e) => setMemberPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    <span>{loading ? 'Signing in...' : 'Sign in as Member'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMemberRegisterSubmit} className="space-y-3.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Full Name
                    <input
                      required
                      type="text"
                      value={regName}
                      onChange={(e) => handleRegNameChange(e.target.value)}
                      placeholder="e.g. Rahul Kumar"
                      className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-300">
                    Mobile Number
                    <input
                      required
                      type="tel"
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-slate-300">
                      Create Member ID
                      <input
                        required
                        type="text"
                        value={regMemberId}
                        onChange={(e) => {
                          setRegIdEdited(true);
                          setRegMemberId(e.target.value.replace(/\s+/g, ''));
                        }}
                        placeholder="e.g. rahulkumar"
                        className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                      />
                    </label>
                    {idCheck && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                        {idCheck.available ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ID &ldquo;{idCheck.normalized}&rdquo; is available
                          </span>
                        ) : !idCheck.valid ? (
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Use 3–32 letters, numbers, &ldquo;-&rdquo; or &ldquo;_&rdquo;
                          </span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Taken. Suggested: <strong className="font-mono">{idCheck.suggestion}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setRegMemberId(idCheck.suggestion);
                                setRegIdEdited(true);
                              }}
                              className="text-cyan-400 hover:text-cyan-300 font-semibold whitespace-nowrap"
                            >
                              Use ID
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <label className="block text-xs font-medium text-slate-300">
                    Create Password
                    <div className="relative mt-1">
                      <input
                        required
                        minLength={4}
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimum 4 characters"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <label className="block text-xs font-medium text-slate-300">
                    Confirm Password
                    <input
                      required
                      minLength={4}
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      className="mt-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    <span>{loading ? 'Registering...' : 'Register & Open Attendance'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleOwnerSubmit} className="space-y-4">
              <div className="relative">
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-label="Owner password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Enter owner password"
                  className="w-full pl-4 pr-11 py-3 rounded-lg border border-slate-700 bg-slate-900/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                <span>{loading ? 'Verifying...' : 'Open Owner Dashboard'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>

        <p className="text-xs text-slate-500 text-center lg:text-left">
          CYFO Smart Gym Management · Encrypted Passwords & Role Protection
        </p>
      </div>
    </div>
  );
}
