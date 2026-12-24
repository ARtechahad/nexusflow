import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  FolderKanban,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ThemeToggle } from './ThemeToggle';
import { OpslyLogo, applyOpslyBrowserMeta } from './opsly/OpslyLogo';

const PRESET_DEPARTMENTS = ['Operations', 'Engineering', 'Sales', 'Design', 'Support'];

const ANALYZE_STATUS_STEPS = [
  'Fetching site metadata…',
  'Extracting brand & services…',
  'Mapping starter departments…'
] as const;

const PREVIEW_MODULES = [
  { label: 'Client Portals', icon: Users },
  { label: 'Email Hub', icon: Mail },
  { label: 'Deal Pipeline', icon: FolderKanban },
  { label: 'API Key Vault', icon: KeyRound }
] as const;

function slugifyTenant(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'your-company';
}

function getInitials(name?: string | null): string {
  const parts = (name || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isSafeDisplayImageUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface AnalyzedMeta {
  url: string;
  description: string;
  logoUrl: string;
  contactEmail: string;
  socialLinks: string[];
  detectedFields: string[];
  missingFields: string[];
}

export const CompanyOnboardingView: React.FC = () => {
  const {
    currentUser,
    authToken,
    pendingInvites,
    invitePreview,
    acceptInvite,
    createCompany,
    logout
  } = useApp();

  // Website Auto-Fill state
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatusIdx, setAnalyzeStatusIdx] = useState(0);
  const [analyzeNotice, setAnalyzeNotice] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analyzedMeta, setAnalyzedMeta] = useState<AnalyzedMeta | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const statusTimerRef = useRef<number | null>(null);

  // Form fields
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('Software & Technology');
  const [companySize, setCompanySize] = useState('1-10 employees');
  const [selectedDepts, setSelectedDepts] = useState<string[]>(['Operations', 'Engineering']);
  const [customDeptInput, setCustomDeptInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyOpslyBrowserMeta('Opsly');
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearInterval(statusTimerRef.current);
      }
    };
  }, []);

  const toggleDept = (dept: string) => {
    setSelectedDepts((prev) =>
      prev.includes(dept) ? prev.filter((d) => d !== dept) : [...prev, dept]
    );
  };

  const handleAddCustomDept = () => {
    const clean = customDeptInput.trim();
    if (!clean) return;
    if (!selectedDepts.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setSelectedDepts((prev) => [...prev, clean]);
    }
    setCustomDeptInput('');
  };

  const handleAnalyzeWebsite = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setAnalyzeError('Please enter your company website URL first.');
      return;
    }

    const token =
      authToken ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('clerk_token') || localStorage.getItem('alm_nexus_token')
        : null);

    setAnalyzing(true);
    setAnalyzeStatusIdx(0);
    setAnalyzeError(null);
    setAnalyzeNotice(null);
    setError(null);

    if (typeof window !== 'undefined') {
      if (statusTimerRef.current !== null) {
        window.clearInterval(statusTimerRef.current);
      }
      statusTimerRef.current = window.setInterval(() => {
        setAnalyzeStatusIdx((prev) =>
          prev < ANALYZE_STATUS_STEPS.length - 1 ? prev + 1 : prev
        );
      }, 950);
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/companies/analyze-website', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: trimmed })
      });

      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.ok || !payload?.data) {
        setAnalyzedMeta(null);
        setAnalyzeError(
          payload?.error ||
            "Couldn't reach that site automatically — no problem, enter your details below."
        );
        return;
      }

      const data = payload.data as {
        url: string;
        companyName: string;
        description: string;
        logoUrl: string;
        industry: string;
        contactEmail: string;
        socialLinks: string[];
        suggestedDepartments: string[];
        detectedFields: string[];
        missingFields: string[];
      };

      setLogoLoadFailed(false);
      setAnalyzedMeta({
        url: data.url,
        description: data.description || '',
        logoUrl: data.logoUrl || '',
        contactEmail: data.contactEmail || '',
        socialLinks: Array.isArray(data.socialLinks) ? data.socialLinks : [],
        detectedFields: Array.isArray(data.detectedFields) ? data.detectedFields : [],
        missingFields: Array.isArray(data.missingFields) ? data.missingFields : []
      });

      if (data.companyName) {
        setCompanyName(data.companyName);
      }
      if (data.industry) {
        setIndustry(data.industry);
      }
      if (Array.isArray(data.suggestedDepartments) && data.suggestedDepartments.length > 0) {
        setSelectedDepts(data.suggestedDepartments);
      }

      const detectedCount = Array.isArray(data.detectedFields)
        ? data.detectedFields.filter((f) =>
            ['companyName', 'industry', 'departments', 'description', 'logoUrl'].includes(f)
          ).length
        : 0;

      setAnalyzeNotice(
        detectedCount > 0
          ? `Pre-filled ${detectedCount} details from ${new URL(data.url).hostname}. Just confirm anything marked below.`
          : 'Loaded website metadata — please review and complete the fields below.'
      );
    } catch {
      setAnalyzedMeta(null);
      setAnalyzeError(
        "Couldn't reach that site automatically — no problem, enter your details below."
      );
    } finally {
      if (statusTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearInterval(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  const handleCreateFirstCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || companyName.trim().length < 2) {
      setError('Please enter your Company Name (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await createCompany({
      name: companyName.trim(),
      industry,
      size: companySize,
      description: analyzedMeta?.description || undefined,
      initialDepartments: selectedDepts.length > 0 ? selectedDepts : ['Operations']
    });
    setSubmitting(false);

    if (!res.success) {
      setError(res.message || 'Could not create company.');
    }
  };

  const handleAccept = async (token: string) => {
    setAcceptingToken(token);
    setError(null);
    const res = await acceptInvite(token);
    setAcceptingToken(null);
    if (!res.success) {
      setError(res.message || 'Could not accept invitation.');
    }
  };

  const allPendingCards = [...pendingInvites];
  if (
    invitePreview &&
    !allPendingCards.some((inv) => inv.token === invitePreview.token)
  ) {
    allPendingCards.unshift(invitePreview);
  }

  const tenantSlug = useMemo(() => slugifyTenant(companyName), [companyName]);
  const displayCompanyName = companyName.trim() || 'Untitled Workspace';
  const activeDepartments = selectedDepts.length > 0 ? selectedDepts : ['Operations'];
  const allDeptPills = useMemo(
    () => Array.from(new Set([...PRESET_DEPARTMENTS, ...selectedDepts])),
    [selectedDepts]
  );

  const isDetected = (field: string) =>
    Boolean(analyzedMeta?.detectedFields.includes(field));
  const isMissing = (field: string) =>
    Boolean(analyzedMeta?.missingFields.includes(field));

  const renderFieldStatusPill = (field: string) => {
    if (!analyzedMeta) return null;
    if (isDetected(field)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-medium text-emerald-300">
          <Check className="w-2.5 h-2.5" />
          Auto-detected
        </span>
      );
    }
    if (isMissing(field)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-medium text-amber-300">
          Please confirm
        </span>
      );
    }
    return null;
  };

  const validPreviewLogo =
    analyzedMeta?.logoUrl && !logoLoadFailed && isSafeDisplayImageUrl(analyzedMeta.logoUrl)
      ? analyzedMeta.logoUrl
      : '';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
      {/* Slim Top Header */}
      <header className="sticky top-0 z-30 h-16 border-b border-white/[0.08] bg-[#0B0F17]/90 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <OpslyLogo variant="full" size="md" />
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-[11px] font-medium text-cyan-200 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              Tenant Onboarding
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-xs text-slate-200 max-w-[220px]"
              title={currentUser?.email || ''}
            >
              <span className="w-6 h-6 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 font-mono text-[10px] font-semibold flex items-center justify-center shrink-0">
                {getInitials(currentUser?.name)}
              </span>
              <span className="truncate font-medium">
                {currentUser?.name || currentUser?.email}
              </span>
            </div>

            <ThemeToggle variant="compact" />

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Enterprise 2-Column Split Onboarding Body */}
      <main className="flex-1 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_15%_0%,rgba(6,182,212,0.11),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_55%_at_85%_35%,rgba(59,130,246,0.10),transparent_72%)]"
        />

        <div className="relative max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-14">
          {/* Pending Invitations Section */}
          {allPendingCards.length > 0 && (
            <div className="mb-8 rounded-2xl bg-[#0D111A]/90 border border-cyan-500/25 p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-cyan-400" />
                  <span>Pending Company Invitations</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Accept an invitation to join an existing isolated tenant immediately.
                </p>
              </div>

              <div className="space-y-3">
                {allPendingCards.map((inv) => {
                  const emailMismatch =
                    currentUser?.email.toLowerCase() !== inv.email.toLowerCase();
                  return (
                    <div
                      key={inv.id || inv.token}
                      className="p-4 rounded-xl border border-white/[0.08] bg-[#111827]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-white">
                          {inv.companyName}
                        </div>
                        <div className="text-xs text-slate-300">
                          Department: <strong className="text-white">{inv.departmentName}</strong>{' '}
                          &middot;{' '}
                          <span>
                            {inv.role === 'department_head' ? 'Department Head' : 'Employee'}
                          </span>{' '}
                          &middot; <span>{inv.designation}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Invited by {inv.invitedByName} &middot; Issued to {inv.email}
                        </div>
                        {emailMismatch && (
                          <div className="text-[11px] text-amber-300 font-medium">
                            Sign in with {inv.email} to accept this invitation.
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={emailMismatch || acceptingToken === inv.token}
                        onClick={() => handleAccept(inv.token)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                      >
                        <span>
                          {acceptingToken === inv.token ? 'Joining...' : 'Accept & Join Company'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-start">
            {/* LEFT COLUMN: Progress Stepper + Website Auto-Fill + Guided Form */}
            <div className="lg:col-span-6 space-y-6 animate-fadeIn">
              {/* Minimal 3-Step Horizontal Progress Bar */}
              <nav aria-label="Onboarding progress" className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-medium whitespace-nowrap">
                  <Check className="w-3 h-3" />
                  <span>1. Account Verified</span>
                </span>
                <span aria-hidden="true" className="text-slate-600 hidden sm:inline">→</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 font-semibold whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  <span>2. Workspace Setup</span>
                </span>
                <span aria-hidden="true" className="text-slate-600 hidden sm:inline">→</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/10 text-slate-400 font-medium whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full border border-slate-500" />
                  <span>3. Launch Command Center</span>
                </span>
              </nav>

              {/* Headline */}
              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.12]">
                  Provision Your Isolated Workspace
                </h1>
                <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                  Paste your company website to auto-fill workspace details, or configure your
                  isolated multi-tenant boundary manually below.
                </p>
              </div>

              {/* Step 0 / Fast-Track Bar: Website Auto-Fill */}
              <form
                onSubmit={handleAnalyzeWebsite}
                className="p-4 rounded-2xl bg-[#0D111A]/90 border border-cyan-500/25 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Fast-Track Setup from Your Website</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Optional
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-website-autofill"
                      type="text"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="Enter your company website (e.g. https://yourcompany.com)"
                      disabled={analyzing}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111827]/90 border border-white/10 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-400/60 transition-all disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="submit"
                    id="btn-autofill-workspace"
                    disabled={analyzing || !websiteUrl.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Analyzing…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Auto-Fill Workspace</span>
                      </>
                    )}
                  </button>
                </div>

                {analyzing && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 text-[11px] font-mono text-cyan-300"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    <span>{ANALYZE_STATUS_STEPS[analyzeStatusIdx]}</span>
                  </div>
                )}

                {analyzeNotice && !analyzing && (
                  <div className="flex items-start gap-2 text-xs text-emerald-300">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{analyzeNotice}</span>
                  </div>
                )}

                {analyzeError && !analyzing && (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
                    <span>{analyzeError}</span>
                  </div>
                )}
              </form>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCreateFirstCompany} className="space-y-5">
                {/* Company Name */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="input-first-company-name"
                      className="text-xs font-medium text-slate-300"
                    >
                      Company Name
                    </label>
                    {renderFieldStatusPill('companyName')}
                  </div>
                  <input
                    id="input-first-company-name"
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Northstar Logistics Ltd"
                    className={`w-full px-4 py-3 rounded-xl bg-[#111827]/80 border text-white placeholder-slate-500 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 transition-all ${
                      analyzedMeta && isMissing('companyName')
                        ? 'border-amber-500/40'
                        : 'border-white/10'
                    }`}
                  />
                </div>

                {/* Industry & Company Size */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="select-first-company-industry"
                        className="text-xs font-medium text-slate-300"
                      >
                        Industry
                      </label>
                      {renderFieldStatusPill('industry')}
                    </div>
                    <select
                      id="select-first-company-industry"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className={`w-full px-4 py-3 rounded-xl bg-[#111827]/80 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 transition-all ${
                        analyzedMeta && isMissing('industry')
                          ? 'border-amber-500/40'
                          : 'border-white/10'
                      }`}
                    >
                      <option value="Software & Technology" className="bg-[#0D111A]">
                        Software &amp; Technology
                      </option>
                      <option value="Digital Agency & Consulting" className="bg-[#0D111A]">
                        Digital Agency &amp; Consulting
                      </option>
                      <option value="Logistics & Supply Chain" className="bg-[#0D111A]">
                        Logistics &amp; Supply Chain
                      </option>
                      <option value="Financial Services" className="bg-[#0D111A]">
                        Financial Services
                      </option>
                      <option value="E-Commerce & Retail" className="bg-[#0D111A]">
                        E-Commerce &amp; Retail
                      </option>
                      <option value="Healthcare & Biotech" className="bg-[#0D111A]">
                        Healthcare &amp; Biotech
                      </option>
                      <option value="Other B2B Services" className="bg-[#0D111A]">
                        Other B2B Services
                      </option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="select-first-company-size"
                        className="text-xs font-medium text-slate-300"
                      >
                        Company Size
                      </label>
                      {renderFieldStatusPill('companySize')}
                    </div>
                    <select
                      id="select-first-company-size"
                      value={companySize}
                      onChange={(e) => setCompanySize(e.target.value)}
                      className={`w-full px-4 py-3 rounded-xl bg-[#111827]/80 border text-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 transition-all ${
                        analyzedMeta && isMissing('companySize')
                          ? 'border-amber-500/40'
                          : 'border-white/10'
                      }`}
                    >
                      <option value="1-10 employees" className="bg-[#0D111A]">
                        1–10 employees
                      </option>
                      <option value="11-50 employees" className="bg-[#0D111A]">
                        11–50 employees
                      </option>
                      <option value="51-200 employees" className="bg-[#0D111A]">
                        51–200 employees
                      </option>
                      <option value="200+ employees" className="bg-[#0D111A]">
                        200+ employees
                      </option>
                    </select>
                  </div>
                </div>

                {/* Starter Departments */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-slate-300">
                        Starter Departments
                      </label>
                      {renderFieldStatusPill('departments')}
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {activeDepartments.length} selected
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {allDeptPills.map((dept) => {
                      const active = selectedDepts.includes(dept);
                      return (
                        <button
                          key={dept}
                          type="button"
                          onClick={() => toggleDept(dept)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            active
                              ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.12)]'
                              : 'bg-[#111827]/80 border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 text-cyan-300" />}
                          <span>{dept}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 pt-0.5">
                    <input
                      type="text"
                      value={customDeptInput}
                      onChange={(e) => setCustomDeptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomDept();
                        }
                      }}
                      placeholder="Add custom department (e.g. Data Ops)..."
                      className="flex-1 px-4 py-2.5 rounded-xl bg-[#111827]/80 border border-white/10 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 transition-all"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomDept}
                      className="px-4 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                {/* Primary CTA */}
                <button
                  type="submit"
                  id="btn-create-first-company"
                  disabled={submitting}
                  className="w-full py-3.5 px-5 rounded-xl bg-white hover:bg-cyan-100 text-[#0B0F17] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors shadow-[0_0_28px_rgba(34,211,238,0.16)]"
                >
                  <span>
                    {submitting
                      ? 'Provisioning Isolated Workspace...'
                      : 'Create Workspace & Launch'}
                  </span>
                  {!submitting && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            </div>

            {/* RIGHT COLUMN: Live Workspace Preview Card (Desktop lg:) */}
            <div className="hidden lg:block lg:col-span-6 lg:sticky lg:top-24 space-y-4">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-mono uppercase tracking-[0.16em] text-cyan-400">
                  Live Workspace Preview
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {analyzedMeta ? 'Synced from website' : 'Updates as you type'}
                </span>
              </div>

              <div className="rounded-2xl bg-[#0D111A] border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.55)] overflow-hidden">
                {/* Tenant URL Bar */}
                <div className="px-4 py-3 bg-[#090D14] border-b border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                  </div>
                  <div className="flex-1 max-w-sm mx-auto px-3 py-1 rounded-md bg-[#111827] border border-white/[0.08] flex items-center gap-2 text-[11px] font-mono text-slate-300 truncate">
                    <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      opsly.app / tenant /{' '}
                      <strong className="text-cyan-300 font-semibold">{tenantSlug}</strong>
                    </span>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 shrink-0">
                    Preview
                  </span>
                </div>

                {/* Preview Workspace Body */}
                <div className="p-6 space-y-6">
                  {/* Live Workspace Header with Real Extracted Logo */}
                  <div className="space-y-3 pb-5 border-b border-white/[0.08]">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {validPreviewLogo ? (
                          <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/10 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                            <img
                              src={validPreviewLogo}
                              alt={`${displayCompanyName} logo`}
                              onError={() => setLogoLoadFailed(true)}
                              className="w-full h-full object-contain rounded-md"
                            />
                          </div>
                        ) : (
                          <OpslyLogo variant="mark" size="lg" />
                        )}
                        <div className="min-w-0">
                          <h2 className="font-display text-lg font-bold text-white truncate">
                            {displayCompanyName}
                          </h2>
                          <p className="text-xs text-slate-400 truncate mt-0.5">
                            {industry} &middot; {companySize}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-medium text-emerald-300">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Ready
                      </span>
                    </div>

                    {analyzedMeta?.description && (
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                        {analyzedMeta.description}
                      </p>
                    )}

                    {analyzedMeta?.contactEmail && (
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                        <Mail className="w-3 h-3 text-cyan-400 shrink-0" />
                        <span className="truncate">{analyzedMeta.contactEmail}</span>
                      </div>
                    )}
                  </div>

                  {/* Mini Simulated KPI Strip */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#111827]/75 border border-white/[0.08]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        Active Portals
                      </p>
                      <p className="mt-1 font-display text-base font-bold text-white tabular-nums">
                        0/0
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#111827]/75 border border-white/[0.08]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        Access Policy
                      </p>
                      <p className="mt-1 font-display text-sm font-semibold text-cyan-300">
                        RBAC Ready
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#111827]/75 border border-white/[0.08]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        BYOK Vault
                      </p>
                      <p className="mt-1 font-display text-sm font-semibold text-emerald-300">
                        Isolated
                      </p>
                    </div>
                  </div>

                  {/* Active Department Badges */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300 inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                        Active Departments
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {activeDepartments.length} scoped
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeDepartments.map((dept) => (
                        <span
                          key={dept}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-xs font-medium text-cyan-200"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                          {dept}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Provisioned Modules Preview */}
                  <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      Modules Ready on Launch
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {PREVIEW_MODULES.map(({ label, icon: Icon }) => (
                        <div
                          key={label}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#090D14] border border-white/[0.06] text-xs text-slate-300"
                        >
                          <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <span className="truncate">{label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Subtle Security Footer */}
              <p className="text-center text-[11px] font-mono text-slate-500 pt-1">
                PostgreSQL schema-scoped isolation · Zero cross-tenant access
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
