import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  Building2,
  Eye,
  EyeOff,
  X,
  Shield,
  KeyRound,
  Layers
} from 'lucide-react';
import { SignInButton, SignUpButton, SignedOut } from '@clerk/clerk-react';
import { useApp } from '../context/AppContext';
import { useClerkContext } from '../lib/clerk';
import { OpslyLogo } from './opsly/OpslyLogo';

export type AuthTabMode = 'signin' | 'signup';

interface RoleLoginViewProps {
  initialMode?: AuthTabMode;
  onSuccess?: () => void;
  onBack?: () => void;
  onClose?: () => void;
  backLabel?: string;
}

interface PendingVerificationState {
  email: string;
  fullName: string;
  deliveryProvider?: string;
}

const ONBOARDING_STEPS = [
  {
    number: '01',
    title: 'Create your account',
    description: 'Personal profile secured via email verification or SSO.',
    icon: User
  },
  {
    number: '02',
    title: 'Provision or join a tenant',
    description: 'Create a brand-new company workspace or accept an invite.',
    icon: Building2
  },
  {
    number: '03',
    title: 'Launch command center',
    description: 'Connect email, assign department RBAC, and manage clients.',
    icon: Layers
  }
] as const;

export const RoleLoginView: React.FC<RoleLoginViewProps> = ({
  initialMode = 'signin',
  onSuccess,
  onBack,
  onClose,
  backLabel = 'Back to Opsly'
}) => {
  const {
    login,
    requestSignupOtp,
    resendSignupOtp,
    verifySignupOtp,
    inviteToken,
    invitePreview,
    acceptInvite,
    showToast
  } = useApp();

  const { isConfigured: isClerkConfigured } = useClerkContext();

  const [mode, setMode] = useState<AuthTabMode>(initialMode);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  // Sign In fields
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);

  // Individual-first Create Account fields
  const [fullName, setFullName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // Email OTP Verification state
  const [verificationStep, setVerificationStep] = useState<PendingVerificationState | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [resendingCode, setResendingCode] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Forgot Password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setShowForgotPassword(false);
    setVerificationStep(null);
    setOtpDigits(['', '', '', '', '', '']);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [initialMode]);

  // Allow Escape key to dismiss overlay when onClose is provided
  useEffect(() => {
    if (!onClose || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Pre-fill email if arriving from an invite link
  useEffect(() => {
    if (invitePreview?.email) {
      setSignInEmail((prev) => prev || invitePreview.email);
      setSignUpEmail((prev) => prev || invitePreview.email);
    }
  }, [invitePreview?.email]);

  useEffect(() => {
    if (resendCooldown <= 0 || typeof window === 'undefined') return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (verificationStep && typeof window !== 'undefined') {
      const id = window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [verificationStep]);

  const handleBackAction = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (onBack) {
      onBack();
      return;
    }
    if (onClose) {
      onClose();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/opsly';
    }
  };

  const handleTabSwitch = (nextMode: AuthTabMode) => {
    setMode(nextMode);
    setShowForgotPassword(false);
    setVerificationStep(null);
    setOtpDigits(['', '', '', '', '', '']);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = signInEmail.trim();
    if (!email || !signInPassword) {
      setErrorMessage('Please enter your email address and password.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await login(email, signInPassword);
      if (res.success) {
        if (inviteToken) {
          await acceptInvite(inviteToken);
        }
        onSuccess?.();
      } else {
        setErrorMessage(res.message || 'Invalid email address or password.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanEmail = signUpEmail.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !signUpPassword) {
      setErrorMessage('Please enter your full name, email address, and password.');
      return;
    }
    if (signUpPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await requestSignupOtp({
        fullName: cleanName,
        email: cleanEmail,
        password: signUpPassword
      });

      if (res.success) {
        setVerificationStep({
          email: res.email || cleanEmail,
          fullName: cleanName,
          deliveryProvider: res.deliveryProvider
        });
        setOtpDigits(['', '', '', '', '', '']);
        setResendCooldown(res.cooldownSeconds || 30);
        setStatusMessage(res.message || `We sent a 6-digit code to ${cleanEmail}.`);
      } else {
        if (typeof res.retryAfterSeconds === 'number' && res.retryAfterSeconds > 0) {
          setResendCooldown(res.retryAfterSeconds);
        }
        setErrorMessage(res.message || 'Could not send verification code.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network error while requesting verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpInputChange = (index: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, '');
    setErrorMessage(null);

    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6 && index + i < 6; i++) {
        if (digitsOnly[i]) {
          next[index + i] = digitsOnly[i];
        }
      }
      setOtpDigits(next);
      const nextFocus = Math.min(index + digitsOnly.length, 5);
      otpInputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    setErrorMessage(null);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const combinedOtp = otpDigits.join('');

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationStep) return;

    if (!/^\d{6}$/.test(combinedOtp)) {
      setErrorMessage('Please enter all 6 digits of your verification code.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await verifySignupOtp(verificationStep.email, combinedOtp);
      if (res.success) {
        if (inviteToken) {
          await acceptInvite(inviteToken);
        }
        onSuccess?.();
      } else {
        setErrorMessage(res.message || 'Invalid or expired verification code.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to verify email code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!verificationStep || resendCooldown > 0 || resendingCode) return;

    setResendingCode(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await resendSignupOtp(verificationStep.email);
      if (res.success) {
        setOtpDigits(['', '', '', '', '', '']);
        setResendCooldown(res.cooldownSeconds || 30);
        setStatusMessage(res.message || `A new 6-digit code was sent to ${verificationStep.email}.`);
        otpInputRefs.current[0]?.focus();
      } else {
        if (typeof res.retryAfterSeconds === 'number' && res.retryAfterSeconds > 0) {
          setResendCooldown(res.retryAfterSeconds);
        }
        setErrorMessage(res.message || 'Unable to resend verification code.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network error while resending code.');
    } finally {
      setResendingCode(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim();
    if (!cleanEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResetSent(true);
        showToast('Password reset instructions sent if an account exists.', 'info');
      } else {
        setErrorMessage(data.message || 'Unable to send reset email.');
      }
    } catch {
      setErrorMessage('Network error while requesting password reset.');
    } finally {
      setLoading(false);
    }
  };

  const signUpPasswordLength = signUpPassword.length;
  const isPasswordValid = signUpPasswordLength >= 6;
  const isPasswordStrong = signUpPasswordLength >= 10 && /[0-9]/.test(signUpPassword) && /[A-Z]/.test(signUpPassword);
  const isSignUpEmailInvalid =
    signUpEmail.trim().length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signUpEmail.trim());

  const inputBaseClass =
    'w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/10 bg-[#111722]/90 text-slate-100 placeholder-slate-500 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-400/70 transition-all';

  return (
    <div className="min-h-screen w-full bg-[#0B0F17] text-slate-100 grid grid-cols-1 lg:grid-cols-12 font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
      {/* LEFT PANEL (Desktop lg: only) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative flex-col justify-between bg-[#0D111A] border-r border-white/[0.08] p-10 xl:p-14 overflow-hidden">
        {/* Ambient radial glow + subtle architectural grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_15%_10%,rgba(6,182,212,0.16),rgba(59,130,246,0.06)_45%,transparent_75%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_90%_90%,rgba(59,130,246,0.12),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_85%_80%_at_30%_30%,#000_35%,transparent_100%)]"
        />

        {/* Top Branding & Back Link */}
        <div className="relative flex items-center justify-between gap-4">
          <a
            href="/opsly"
            onClick={handleBackAction}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
            aria-label="Opsly Home"
          >
            <OpslyLogo variant="full" size="lg" />
          </a>

          <a
            href="/opsly"
            onClick={handleBackAction}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </a>
        </div>

        {/* Center Headline & 3-Step Visual Onboarding Guide */}
        <div className="relative max-w-lg my-auto py-12 space-y-10">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[11px] font-medium text-cyan-200">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              <span>Multi-Tenant Operations OS</span>
            </div>
            <h1 className="font-display text-3xl xl:text-[42px] font-bold tracking-tight text-white leading-[1.12]">
              Your isolated company operations OS awaits.
            </h1>
            <p className="text-sm xl:text-[15px] text-slate-400 leading-relaxed">
              Unite isolated client portals, connected email hubs, department RBAC,
              deal pipelines, and encrypted BYOK credentials in one dedicated workspace.
            </p>
          </div>

          <ol className="relative space-y-6">
            {ONBOARDING_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.number} className="relative flex items-start gap-4">
                  {index < ONBOARDING_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[19px] top-11 bottom-[-22px] w-px bg-gradient-to-b from-cyan-400/40 via-white/10 to-white/5"
                    />
                  )}
                  <div className="relative z-10 w-10 h-10 rounded-xl bg-[#111722] border border-white/12 flex items-center justify-center text-cyan-300 shrink-0 shadow-[0_0_20px_rgba(6,182,212,0.08)]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="pt-0.5 space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-cyan-400 tabular-nums">
                        {step.number}
                      </span>
                      <h2 className="font-display text-sm font-semibold text-white">
                        {step.title}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Subtle Trust Footer */}
        <div className="relative pt-6 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-mono text-slate-400">
          <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Strict multi-tenant isolation</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>TLS/STARTTLS mail</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="inline-flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-slate-500" />
            BYOK encrypted vault
          </span>
        </div>
      </aside>

      {/* RIGHT PANEL: Centered Auth Form on #0B0F17 Canvas */}
      <main className="lg:col-span-7 xl:col-span-6 relative flex flex-col justify-between min-h-screen bg-[#0B0F17] p-5 sm:p-8 lg:p-12 overflow-y-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 w-[420px] h-[320px] bg-[radial-gradient(ellipse_at_top_right,rgba(6,182,212,0.08),transparent_70%)]"
        />

        {/* Top Bar: Mobile Logo / Back + Close Button */}
        <div className="relative flex items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-3 lg:hidden">
            <a
              href="/opsly"
              onClick={handleBackAction}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
              aria-label="Opsly Home"
            >
              <OpslyLogo variant="full" size="md" />
            </a>
          </div>

          <div className="hidden lg:block" />

          <div className="flex items-center gap-2.5">
            <a
              href="/opsly"
              onClick={handleBackAction}
              className="lg:hidden inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </a>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Authentication"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Centered Clean Auth Card */}
        <div className="relative w-full max-w-[440px] mx-auto my-auto py-8 animate-fadeIn">
          <div className="rounded-2xl bg-[#0D111A]/90 border border-white/[0.09] shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl p-6 sm:p-8 space-y-6">
            {/* Heading */}
            <div className="space-y-1.5">
              {verificationStep && (
                <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-500/25 text-cyan-300 flex items-center justify-center mb-3">
                  <ShieldCheck className="w-5 h-5" />
                </div>
              )}
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {verificationStep
                  ? 'Verify your email'
                  : showForgotPassword
                  ? 'Reset your password'
                  : mode === 'signin'
                  ? 'Welcome back'
                  : 'Create your account'}
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                {verificationStep ? (
                  <>
                    Enter the 6-digit verification code sent to{' '}
                    <strong className="text-slate-100 font-medium">{verificationStep.email}</strong>.
                    Code expires in 10 minutes.
                  </>
                ) : showForgotPassword ? (
                  'Enter the email linked to your account and we will send recovery instructions.'
                ) : mode === 'signin' ? (
                  'Sign in to access your isolated tenants, mail hub, and team operations.'
                ) : (
                  'Register your personal profile first, then provision or join a company workspace.'
                )}
              </p>
            </div>

            {/* Invitation Banner */}
            {invitePreview && !verificationStep && !showForgotPassword && (
              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-xs space-y-1">
                <div className="flex items-center gap-2 font-semibold text-cyan-200">
                  <Building2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Team Invitation: {invitePreview.companyName}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  <strong className="text-white">{invitePreview.invitedByName}</strong> invited{' '}
                  <strong className="text-white">{invitePreview.email}</strong> to{' '}
                  <strong className="text-white">{invitePreview.departmentName}</strong> as{' '}
                  <strong className="text-white">
                    {invitePreview.role === 'department_head' ? 'Department Head' : 'Employee'}
                  </strong>{' '}
                  ({invitePreview.designation}).
                </p>
              </div>
            )}

            {/* Smooth Sign In / Create Account Segmented Toggle */}
            {!showForgotPassword && !verificationStep && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="relative grid grid-cols-2 p-1 rounded-xl bg-[#090D14] border border-white/[0.08]"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg bg-[#161E2E] border border-white/10 shadow-sm transition-transform duration-200 ease-out ${
                    mode === 'signin' ? 'translate-x-1' : 'translate-x-[calc(100%+4px)]'
                  }`}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => handleTabSwitch('signin')}
                  className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signin' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => handleTabSwitch('signup')}
                  className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {/* Inline Error Alert */}
            {errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Inline Status Notice */}
            {statusMessage && !errorMessage && (
              <div
                role="status"
                className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 text-xs flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span className="leading-relaxed">{statusMessage}</span>
              </div>
            )}

            {/* Clerk SSO Section (ONLY when Clerk is configured & active) */}
            {isClerkConfigured && !showForgotPassword && !verificationStep && (
              <SignedOut>
                <div className="space-y-4">
                  {mode === 'signin' ? (
                    <SignInButton mode="modal">
                      <button
                        type="button"
                        className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                      >
                        <Shield className="w-4 h-4 text-slate-800" />
                        <span>Continue with SSO / Google</span>
                      </button>
                    </SignInButton>
                  ) : (
                    <SignUpButton mode="modal">
                      <button
                        type="button"
                        className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                      >
                        <Shield className="w-4 h-4 text-slate-800" />
                        <span>Sign Up with SSO / Google</span>
                      </button>
                    </SignUpButton>
                  )}

                  <div className="relative flex items-center">
                    <div className="flex-grow border-t border-white/[0.08]" />
                    <span className="mx-3 text-[11px] font-mono uppercase tracking-wider text-slate-500 shrink-0">
                      or continue with email
                    </span>
                    <div className="flex-grow border-t border-white/[0.08]" />
                  </div>
                </div>
              </SignedOut>
            )}

            {/* EMAIL OTP VERIFICATION VIEW */}
            {verificationStep ? (
              <form onSubmit={handleVerifyOtpSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2.5 text-center">
                    6-Digit Verification Code
                  </label>
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5" id="otp-input-group">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        id={`input-otp-digit-${idx}`}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        aria-label={`Verification digit ${idx + 1}`}
                        className="h-12 text-center text-lg font-mono font-bold tabular-nums rounded-xl border border-white/12 bg-[#111722] text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 transition"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  id="btn-verify-email-submit"
                  disabled={loading || combinedOtp.length !== 6}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>{loading ? 'Verifying Email...' : 'Verify Email'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    id="btn-otp-back"
                    onClick={() => {
                      setVerificationStep(null);
                      setOtpDigits(['', '', '', '', '', '']);
                      setErrorMessage(null);
                      setStatusMessage(null);
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Edit details</span>
                  </button>

                  <button
                    type="button"
                    id="btn-resend-otp"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0 || resendingCode}
                    className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed tabular-nums transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendingCode ? 'animate-spin' : ''}`} />
                    <span>
                      {resendingCode
                        ? 'Sending...'
                        : resendCooldown > 0
                        ? `Resend (${resendCooldown}s)`
                        : 'Resend Code'}
                    </span>
                  </button>
                </div>
              </form>
            ) : showForgotPassword ? (
              resetSent ? (
                <div className="space-y-4 text-center py-2">
                  <div className="w-11 h-11 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Recovery instructions have been sent to{' '}
                    <strong className="text-white">{resetEmail}</strong> if an account matches.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      setResetSent(false);
                    }}
                    className="w-full py-2.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="input-reset-email"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="input-reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@company.com"
                        className={inputBaseClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-sm font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {loading ? 'Sending...' : 'Send Reset Link'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      setErrorMessage(null);
                    }}
                    className="w-full text-center text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </form>
              )
            ) : mode === 'signin' ? (
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="input-signin-email"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-signin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={signInEmail}
                      onChange={(e) => setSignInEmail(e.target.value)}
                      placeholder="you@company.com"
                      className={inputBaseClass}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="input-signin-password"
                      className="text-xs font-medium text-slate-300"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(signInEmail);
                        setShowForgotPassword(true);
                        setErrorMessage(null);
                      }}
                      className="text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-signin-password"
                      type={showSignInPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${inputBaseClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword((v) => !v)}
                      aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer p-0.5"
                    >
                      {showSignInPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  id="btn-signin-submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors mt-2 shadow-[0_0_24px_rgba(34,211,238,0.14)]"
                >
                  <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateAccountSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="input-signup-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-signup-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Mercer"
                      className={inputBaseClass}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="input-signup-email"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="you@company.com"
                      className={inputBaseClass}
                    />
                  </div>
                  {isSignUpEmailInvalid && (
                    <p className="mt-1.5 text-[11px] text-amber-300">
                      Enter a valid work or personal email address.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="input-signup-password"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-signup-password"
                      type={showSignUpPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={`${inputBaseClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignUpPassword((v) => !v)}
                      aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer p-0.5"
                    >
                      {showSignUpPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span
                      className={
                        signUpPasswordLength === 0
                          ? 'text-slate-500'
                          : isPasswordValid
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }
                    >
                      {signUpPasswordLength === 0
                        ? 'Must be at least 6 characters.'
                        : isPasswordStrong
                        ? 'Strong password.'
                        : isPasswordValid
                        ? 'Meets minimum length.'
                        : `${6 - signUpPasswordLength} more character${
                            6 - signUpPasswordLength === 1 ? '' : 's'
                          } required.`}
                    </span>
                    {signUpPasswordLength > 0 && (
                      <div className="flex items-center gap-1" aria-hidden="true">
                        <span
                          className={`h-1 w-4 rounded-full ${
                            signUpPasswordLength > 0 ? 'bg-amber-400' : 'bg-white/10'
                          }`}
                        />
                        <span
                          className={`h-1 w-4 rounded-full ${
                            isPasswordValid ? 'bg-cyan-400' : 'bg-white/10'
                          }`}
                        />
                        <span
                          className={`h-1 w-4 rounded-full ${
                            isPasswordStrong ? 'bg-emerald-400' : 'bg-white/10'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  id="btn-signup-submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors mt-2 shadow-[0_0_24px_rgba(34,211,238,0.14)]"
                >
                  <span>
                    {loading ? 'Sending Verification Code...' : 'Continue & Verify Email'}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Mobile Trust Footer */}
        <p className="lg:hidden relative text-center text-[11px] font-mono text-slate-500 pt-2">
          Strict multi-tenant isolation · TLS/STARTTLS mail · BYOK vault
        </p>
        <div className="hidden lg:block" />
      </main>
    </div>
  );
};
