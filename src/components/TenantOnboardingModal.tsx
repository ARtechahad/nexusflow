import React, { useState, useEffect } from 'react';
import {
  Building2,
  X,
  Check,
  Plus,
  ArrowRight,
  AlertCircle,
  Globe,
  Loader2,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface TenantOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STARTER_DEPT_PRESETS = ['Operations', 'Engineering', 'Sales', 'Design', 'Support'];

export const TenantOnboardingModal: React.FC<TenantOnboardingModalProps> = ({ isOpen, onClose }) => {
  const { createCompany, authToken } = useApp();

  const [websiteUrl, setWebsiteUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeNotice, setAnalyzeNotice] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('Software & Technology');
  const [companySize, setCompanySize] = useState('1-10 employees');
  const [description, setDescription] = useState('');
  const [selectedDepts, setSelectedDepts] = useState<string[]>(['Operations', 'Engineering']);
  const [customDept, setCustomDept] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleDept = (dept: string) => {
    setSelectedDepts((prev) =>
      prev.includes(dept) ? prev.filter((d) => d !== dept) : [...prev, dept]
    );
  };

  const addCustomDept = () => {
    const clean = customDept.trim();
    if (!clean) return;
    if (!selectedDepts.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setSelectedDepts((prev) => [...prev, clean]);
    }
    setCustomDept('');
  };

  const handleAnalyzeWebsite = async () => {
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setAnalyzeError('Enter a company website URL first.');
      return;
    }

    const token =
      authToken ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('clerk_token') || localStorage.getItem('alm_nexus_token')
        : null);

    setAnalyzing(true);
    setAnalyzeError(null);
    setAnalyzeNotice(null);
    setError(null);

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
        setAnalyzeError(
          payload?.error || "Couldn't reach that site automatically — enter your details below."
        );
        return;
      }

      const data = payload.data as {
        url: string;
        companyName?: string;
        description?: string;
        industry?: string;
        suggestedDepartments?: string[];
        detectedFields?: string[];
      };

      if (data.companyName) setCompanyName(data.companyName);
      if (data.industry) setIndustry(data.industry);
      if (data.description) setDescription(data.description.slice(0, 180));
      if (Array.isArray(data.suggestedDepartments) && data.suggestedDepartments.length > 0) {
        setSelectedDepts(data.suggestedDepartments);
      }

      const hostname = (() => {
        try {
          return new URL(data.url).hostname;
        } catch {
          return trimmed;
        }
      })();
      const count = Array.isArray(data.detectedFields) ? data.detectedFields.length : 0;
      setAnalyzeNotice(
        count > 0
          ? `Pre-filled details from ${hostname}. Review and confirm below.`
          : `Loaded metadata from ${hostname} — complete any remaining fields below.`
      );
    } catch {
      setAnalyzeError("Couldn't reach that site automatically — enter your details below.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || companyName.trim().length < 2) {
      setError('Company Name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await createCompany({
      name: companyName.trim(),
      industry,
      size: companySize,
      description: description.trim() || undefined,
      initialDepartments: selectedDepts.length > 0 ? selectedDepts : ['Operations']
    });
    setSubmitting(false);

    if (res.success) {
      setWebsiteUrl('');
      setAnalyzeNotice(null);
      setAnalyzeError(null);
      setCompanyName('');
      setDescription('');
      onClose();
    } else {
      setError(res.message || 'Could not register new company.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-add-company-title"
        className="relative w-full max-w-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#38BDF8] to-[#6366F1] text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="modal-add-company-title"
                className="text-base font-semibold text-slate-950 dark:text-white tracking-tight"
              >
                Register New Company
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provision an isolated workspace under your account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
            aria-label="Close Register New Company Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Website Auto-Fill Bar */}
          <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-[#0B0F17] border border-cyan-500/25 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                <span>Website Auto-Fill</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Optional · Pulls name, industry &amp; description
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAnalyzeWebsite();
                    }
                  }}
                  placeholder="https://yourcompany.com"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15"
                />
              </div>
              <button
                type="button"
                onClick={handleAnalyzeWebsite}
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-xs font-semibold transition cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Scanning...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Fill</span>
                  </>
                )}
              </button>
            </div>

            {analyzeNotice && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{analyzeNotice}</span>
              </div>
            )}
            {analyzeError && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{analyzeError}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Company Name
            </label>
            <input
              id="input-modal-company-name"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Horizon Cloud Studio"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-medium outline-none focus:ring-2 focus:ring-cyan-500/15 focus:border-cyan-500/60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Industry
              </label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white text-xs font-medium outline-none focus:ring-2 focus:ring-cyan-500/15 focus:border-cyan-500/60"
              >
                <option value="Software & Technology">Software &amp; Technology</option>
                <option value="Digital Agency & Consulting">Digital Agency &amp; Consulting</option>
                <option value="Logistics & Supply Chain">Logistics &amp; Supply Chain</option>
                <option value="Financial Services">Financial Services</option>
                <option value="E-Commerce & Retail">E-Commerce &amp; Retail</option>
                <option value="Other B2B Services">Other B2B Services</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Company Size
              </label>
              <select
                value={companySize}
                onChange={(e) => setCompanySize(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white text-xs font-medium outline-none focus:ring-2 focus:ring-cyan-500/15 focus:border-cyan-500/60"
              >
                <option value="1-10 employees">1–10 employees</option>
                <option value="11-50 employees">11–50 employees</option>
                <option value="51-200 employees">51–200 employees</option>
                <option value="200+ employees">200+ employees</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief focus of this company..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs outline-none focus:ring-2 focus:ring-cyan-500/15 focus:border-cyan-500/60"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Starter Departments
            </label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...STARTER_DEPT_PRESETS, ...selectedDepts])).map((dept) => {
                const active = selectedDepts.includes(dept);
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => toggleDept(dept)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white border-transparent'
                        : 'bg-slate-50 dark:bg-[#0B0F17] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-cyan-500/40'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{dept}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customDept}
                onChange={(e) => setCustomDept(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomDept();
                  }
                }}
                placeholder="Custom department..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs outline-none focus:border-cyan-500/60"
              />
              <button
                type="button"
                onClick={addCustomDept}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="pt-3.5 border-t border-slate-200 dark:border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              id="btn-modal-create-company"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 hover:opacity-95 transition"
            >
              <span>{submitting ? 'Creating...' : 'Create Company'}</span>
              {!submitting && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
