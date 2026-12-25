import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  Linkedin,
  Loader2,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Table2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildUtf8CsvWithBom,
  ENGINE_CATEGORIES,
  EngineCategoryId,
  exportRecordsToPdf,
  formatCellValue,
  isSafeHttpUrl,
  triggerFileDownload,
  validateTargetUrl
} from '../services/webDataEngineApi';

type BackendStatusState = 'checking' | 'online' | 'offline';
type ViewTab = 'extractor' | 'history';
type CrawlJobStatus = 'queued' | 'running' | 'completed' | 'failed';

interface InspectData {
  url: string;
  domain: string;
  rendered_with_browser: boolean;
  suggested_categories: string[];
  detected_socials: string[];
}

interface TenantEngineJob {
  id: string;
  tenant_id: string;
  engine_job_id: string;
  target_url: string;
  domain: string;
  categories: string[];
  max_pages: number;
  crawl_profiles: boolean;
  max_profiles: number;
  status: CrawlJobStatus;
  progress: number;
  pages_crawled: number;
  total_records: number;
  error_message: string | null;
  results_preview: Record<string, any>[];
  created_at: string;
  updated_at: string;
}

interface ActiveJobState {
  job_id: string;
  status: CrawlJobStatus;
  progress: number;
  pages_crawled: number;
  total_records: number;
  results: Record<string, any>[];
  error: string | null;
  target_url?: string;
  domain?: string;
  fromCache?: boolean;
}

const COLUMN_ORDER_PRIORITY = [
  'Category',
  'category',
  'type',
  'Page #',
  'Profile / Shop Name',
  'Page Title',
  'Company',
  'Book Title',
  'Quote',
  'Author',
  'title',
  'name',
  'Business Emails',
  'Personal Emails',
  'email',
  'Phone Numbers',
  'phone',
  'WhatsApp',
  'whatsapp',
  'LinkedIn',
  'Instagram',
  'Twitter/X',
  'Facebook',
  'YouTube',
  'TikTok',
  'Official External Website',
  'Website',
  'Price',
  'Availability',
  'Rating',
  'Meta Description',
  'Source Page',
  'url',
  'source_url'
];

const COPYABLE_COLUMN_HINT =
  /(email|phone|whatsapp|website|url|instagram|linkedin|twitter|facebook|youtube|tiktok|link)/i;

const JOB_STATUS_STYLES: Record<CrawlJobStatus, string> = {
  queued: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25',
  running: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/30',
  completed: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
  failed: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
};

function sanitizeCsvFormulaCell(raw: string): string {
  if (/^[=+\-@\t\r]/.test(raw) && !/^\+\d[\d\s().-]{6,}$/.test(raw.trim())) {
    return `'${raw}`;
  }
  return raw;
}

export const WebDataEngineView: React.FC = () => {
  const { authToken, currentTenant, setActiveTab, showToast } = useApp();

  const [viewTab, setViewTab] = useState<ViewTab>('extractor');

  // Health state
  const [healthStatus, setHealthStatus] = useState<BackendStatusState>('checking');
  const [engineLabel, setEngineLabel] = useState<string>('ALM Nexus Deep Web Data Engine');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  // Crawl config state
  const [targetUrl, setTargetUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [maxPages, setMaxPages] = useState(5);
  const [crawlProfiles, setCrawlProfiles] = useState(false);
  const [maxProfiles, setMaxProfiles] = useState(10);
  const [selectedCategories, setSelectedCategories] = useState<EngineCategoryId[]>([
    'business_emails',
    'phones',
    'whatsapp',
    'socials',
    'directory_profiles',
    'meta_info'
  ]);

  // Inspect & crawl state
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<InspectData | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmittingCrawl, setIsSubmittingCrawl] = useState(false);
  const [activeJob, setActiveJob] = useState<ActiveJobState | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Tenant history
  const [jobs, setJobs] = useState<TenantEngineJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Results table state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());
  const [isPushing, setIsPushing] = useState(false);
  const [lastPushSummary, setLastPushSummary] = useState<{
    inserted: number;
    skippedDuplicates: number;
    skippedInvalid: number;
  } | null>(null);
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const getHeaders = useCallback((): Record<string, string> => {
    const token =
      authToken ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('clerk_token') || localStorage.getItem('alm_nexus_token')
        : null);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (currentTenant?.id) headers['X-Tenant-Id'] = currentTenant.id;
    return headers;
  }, [authToken, currentTenant?.id]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const checkHealth = useCallback(async () => {
    setHealthStatus('checking');
    setHealthError(null);
    try {
      const res = await fetch('/api/web-data-engine/status', {
        method: 'GET',
        headers: getHeaders()
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.online) {
        setHealthStatus('online');
        setEngineLabel(data.engine || 'ALM Nexus Deep Web Data Engine');
        setLatencyMs(typeof data.latencyMs === 'number' ? data.latencyMs : null);
      } else {
        setHealthStatus('offline');
        setLatencyMs(null);
        setHealthError(data?.error || 'Live extraction engine is currently unreachable.');
      }
    } catch (err: any) {
      setHealthStatus('offline');
      setLatencyMs(null);
      setHealthError(err?.message || 'Unable to verify engine status.');
    }
  }, [getHeaders]);

  const loadTenantJobs = useCallback(async () => {
    if (!currentTenant?.id) return;
    setLoadingJobs(true);
    try {
      const res = await fetch('/api/web-data-engine/jobs?limit=50', {
        method: 'GET',
        headers: getHeaders()
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      }
    } catch {
      // Keep UI calm on transient fetch errors
    } finally {
      setLoadingJobs(false);
    }
  }, [currentTenant?.id, getHeaders]);

  const pollJobStatus = useCallback(
    async (jobId: string, meta?: { target_url?: string; domain?: string }) => {
      stopPolling();
      try {
        const res = await fetch(`/api/web-data-engine/jobs/${encodeURIComponent(jobId)}`, {
          method: 'GET',
          headers: getHeaders()
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setActionError(data?.error || 'Lost connection while polling extraction job.');
          return;
        }

        const nextResults = Array.isArray(data.results) ? data.results : [];
        const nextStatus = (data.status || 'queued') as CrawlJobStatus;

        setActiveJob((prev) => ({
          job_id: data.job_id || jobId,
          status: nextStatus,
          progress: Number(data.progress ?? 0),
          pages_crawled: Number(data.pages_crawled ?? 0),
          total_records: Number(data.total_records ?? nextResults.length),
          results: nextResults,
          error: data.error || null,
          target_url: meta?.target_url || data.job?.target_url || prev?.target_url,
          domain: meta?.domain || data.job?.domain || prev?.domain,
          fromCache: Boolean(data.fromCache)
        }));

        if (nextStatus === 'queued' || nextStatus === 'running') {
          if (typeof window !== 'undefined') {
            pollTimerRef.current = window.setTimeout(() => {
              pollJobStatus(jobId, meta);
            }, 2200);
          }
        } else {
          loadTenantJobs();
          if (nextStatus === 'completed') {
            showToast(
              `Extraction completed — ${Number(data.total_records ?? nextResults.length)} records ready.`,
              'success'
            );
          } else if (nextStatus === 'failed') {
            setActionError(data.error || 'Extraction job failed.');
          }
        }
      } catch (err: any) {
        setActionError(err?.message || 'Lost connection while polling extraction job.');
      }
    },
    [getHeaders, loadTenantJobs, showToast, stopPolling]
  );

  // Reset per-tenant state cleanly on workspace switch
  useEffect(() => {
    stopPolling();
    setActiveJob(null);
    setInspectResult(null);
    setSelectedRowKeys(new Set());
    setLastPushSummary(null);
    setActionError(null);
    checkHealth();
    loadTenantJobs();
    return () => stopPolling();
  }, [currentTenant?.id, checkHealth, loadTenantJobs, stopPolling]);

  const handleRefreshAll = () => {
    checkHealth();
    loadTenantJobs();
  };

  const toggleCategory = (id: EngineCategoryId) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleInspect = async () => {
    setActionError(null);
    const check = validateTargetUrl(targetUrl);
    if (!check.valid) {
      setUrlError(check.error);
      return;
    }
    setUrlError(null);
    setTargetUrl(check.normalizedUrl);
    setIsInspecting(true);
    setInspectResult(null);

    try {
      const res = await fetch('/api/web-data-engine/inspect', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ url: check.normalizedUrl })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.data) {
        setActionError(data?.error || 'Could not inspect that website URL.');
        return;
      }

      const info = data.data as InspectData;
      setInspectResult(info);

      if (Array.isArray(info.suggested_categories) && info.suggested_categories.length > 0) {
        const validIds = new Set(ENGINE_CATEGORIES.map((c) => c.id));
        const mapped = info.suggested_categories.filter((c): c is EngineCategoryId =>
          validIds.has(c as EngineCategoryId)
        );
        if (mapped.length > 0) {
          setSelectedCategories(mapped);
        }
      }
      showToast(`Smart inspect detected ${info.domain}.`, 'success');
    } catch (err: any) {
      setActionError(err?.message || 'Smart inspect request failed.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleStartCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setLastPushSummary(null);

    const check = validateTargetUrl(targetUrl);
    if (!check.valid) {
      setUrlError(check.error);
      return;
    }
    setUrlError(null);
    setTargetUrl(check.normalizedUrl);
    setIsSubmittingCrawl(true);
    stopPolling();

    try {
      const res = await fetch('/api/web-data-engine/crawl', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          url: check.normalizedUrl,
          categories: selectedCategories.length > 0 ? selectedCategories : null,
          max_pages: maxPages,
          crawl_profiles: crawlProfiles,
          max_profiles: maxProfiles
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.job_id) {
        setActionError(data?.error || 'Could not start extraction job.');
        return;
      }

      const domain = (() => {
        try {
          return new URL(check.normalizedUrl).hostname.replace(/^www\./, '');
        } catch {
          return '';
        }
      })();

      setSelectedRowKeys(new Set());
      setSearchQuery('');
      setCategoryFilter('all');
      setActiveJob({
        job_id: data.job_id,
        status: (data.status || 'queued') as CrawlJobStatus,
        progress: 5,
        pages_crawled: 0,
        total_records: 0,
        results: [],
        error: null,
        target_url: check.normalizedUrl,
        domain
      });
      setViewTab('extractor');
      loadTenantJobs();
      pollJobStatus(data.job_id, { target_url: check.normalizedUrl, domain });
    } catch (err: any) {
      setActionError(err?.message || 'Failed to queue extraction job.');
    } finally {
      setIsSubmittingCrawl(false);
    }
  };

  const handleLoadHistoryJob = (job: TenantEngineJob) => {
    setViewTab('extractor');
    setActionError(null);
    setLastPushSummary(null);
    setSelectedRowKeys(new Set());
    setSearchQuery('');
    setCategoryFilter('all');
    setTargetUrl(job.target_url);

    setActiveJob({
      job_id: job.engine_job_id,
      status: job.status,
      progress: job.progress,
      pages_crawled: job.pages_crawled,
      total_records: job.total_records,
      results: job.results_preview || [],
      error: job.error_message,
      target_url: job.target_url,
      domain: job.domain,
      fromCache: true
    });

    pollJobStatus(job.engine_job_id, { target_url: job.target_url, domain: job.domain });
  };

  // Dynamic columns & filtering
  const rawRows = useMemo(() => activeJob?.results || [], [activeJob?.results]);

  const columns = useMemo(() => {
    const colSet = new Set<string>();
    for (const row of rawRows) {
      if (row && typeof row === 'object') {
        Object.keys(row).forEach((k) => colSet.add(k));
      }
    }
    const ordered: string[] = [];
    for (const priorityKey of COLUMN_ORDER_PRIORITY) {
      if (colSet.has(priorityKey)) {
        ordered.push(priorityKey);
        colSet.delete(priorityKey);
      }
    }
    for (const rest of Array.from(colSet).sort((a, b) => a.localeCompare(b))) {
      ordered.push(rest);
    }
    return ordered;
  }, [rawRows]);

  const categoryColumn = useMemo(() => {
    return columns.find((c) => ['category', 'type'].includes(c.toLowerCase())) || null;
  }, [columns]);

  const availableCategoryValues = useMemo(() => {
    if (!categoryColumn) return [];
    const set = new Set<string>();
    for (const row of rawRows) {
      const val = formatCellValue(row?.[categoryColumn]).trim();
      if (val) set.add(val);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rawRows, categoryColumn]);

  const indexedRows = useMemo(() => {
    return rawRows.map((row, idx) => ({ key: String(idx), row }));
  }, [rawRows]);

  const filteredIndexedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return indexedRows.filter(({ row }) => {
      if (categoryFilter !== 'all' && categoryColumn) {
        const val = formatCellValue(row?.[categoryColumn]).trim();
        if (val !== categoryFilter) return false;
      }
      if (!q) return true;
      return columns.some((col) => formatCellValue(row?.[col]).toLowerCase().includes(q));
    });
  }, [indexedRows, searchQuery, categoryFilter, categoryColumn, columns]);

  const allFilteredSelected =
    filteredIndexedRows.length > 0 &&
    filteredIndexedRows.every((item) => selectedRowKeys.has(item.key));

  const toggleSelectAllFiltered = () => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredIndexedRows.forEach((item) => next.delete(item.key));
      } else {
        filteredIndexedRows.forEach((item) => next.add(item.key));
      }
      return next;
    });
  };

  const toggleRowSelection = (key: string) => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const recordsToPush = useMemo(() => {
    if (selectedRowKeys.size > 0) {
      return indexedRows.filter((item) => selectedRowKeys.has(item.key)).map((item) => item.row);
    }
    return filteredIndexedRows.map((item) => item.row);
  }, [selectedRowKeys, indexedRows, filteredIndexedRows]);

  const handlePushToLinkedInSync = async () => {
    if (recordsToPush.length === 0) {
      showToast('No extracted rows available to push.', 'error');
      return;
    }

    const batch = recordsToPush.slice(0, 200);
    setIsPushing(true);
    setLastPushSummary(null);
    setActionError(null);

    try {
      const res = await fetch('/api/web-data-engine/push-to-prospects', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          source_domain: activeJob?.domain || inspectResult?.domain || '',
          records: batch
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.summary) {
        setActionError(data?.error || 'Could not send extracted records to LinkedIn Sync.');
        return;
      }

      setLastPushSummary(data.summary);
      showToast(
        `Sent ${data.summary.inserted} new prospect${data.summary.inserted === 1 ? '' : 's'} to LinkedIn Sync (${data.summary.skippedDuplicates} duplicates skipped).`,
        'success'
      );
    } catch (err: any) {
      setActionError(err?.message || 'Failed to push leads to LinkedIn Sync.');
    } finally {
      setIsPushing(false);
    }
  };

  const exportFileBase = (activeJob?.domain || inspectResult?.domain || 'opsly-extraction')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');

  const handleExportCsv = () => {
    const rows = filteredIndexedRows.map((item) => item.row);
    if (rows.length === 0 || columns.length === 0) return;
    const sanitizedRows = rows.map((row) => {
      const out: Record<string, any> = {};
      for (const col of columns) {
        const val = formatCellValue(row?.[col]);
        out[col] = sanitizeCsvFormulaCell(val);
      }
      return out;
    });
    const csv = buildUtf8CsvWithBom(sanitizedRows, columns);
    triggerFileDownload(csv, 'text/csv;charset=utf-8;', `${exportFileBase}.csv`);
    showToast(`Exported ${rows.length} records to CSV.`, 'success');
  };

  const handleExportJson = () => {
    const rows = filteredIndexedRows.map((item) => item.row);
    if (rows.length === 0) return;
    triggerFileDownload(
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8;',
      `${exportFileBase}.json`
    );
    showToast(`Exported ${rows.length} records to JSON.`, 'success');
  };

  const handleExportPdf = async () => {
    const rows = filteredIndexedRows.map((item) => item.row);
    if (rows.length === 0 || columns.length === 0) return;
    setIsExportingPdf(true);
    try {
      await exportRecordsToPdf({
        rows,
        columns,
        targetDomain: activeJob?.domain || inspectResult?.domain || '',
        targetUrl: activeJob?.target_url || targetUrl,
        pagesCrawled: activeJob?.pages_crawled || 0,
        totalExtracted: activeJob?.total_records || rawRows.length,
        filename: `${exportFileBase}.pdf`
      });
      showToast(`Exported ${rows.length} records to PDF.`, 'success');
    } catch {
      showToast('Failed to generate PDF export.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyCell = (cellKey: string, value: string) => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedCellKey(cellKey);
      window.setTimeout(() => {
        setCopiedCellKey((prev) => (prev === cellKey ? null : prev));
      }, 1400);
    });
  };

  const isJobRunning = activeJob?.status === 'queued' || activeJob?.status === 'running';

  return (
    <div className="max-w-7xl mx-auto py-2 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8]/20 to-[#6366F1]/20 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Radar className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Web Data Engine
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                healthStatus === 'online'
                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                  : healthStatus === 'offline'
                    ? 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10'
              }`}
              title={healthError || engineLabel}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  healthStatus === 'online'
                    ? 'bg-emerald-500'
                    : healthStatus === 'offline'
                      ? 'bg-rose-500'
                      : 'bg-slate-400 animate-pulse'
                }`}
              />
              <span>
                {healthStatus === 'online'
                  ? `Online${latencyMs !== null ? ` · ${latencyMs}ms` : ''}`
                  : healthStatus === 'offline'
                    ? 'Offline'
                    : 'Checking...'}
              </span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Crawl public directories and company sites, then bridge qualified leads straight into LinkedIn Sync and Email Outreach.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
          <div
            role="tablist"
            aria-label="Web Data Engine sections"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0D111A] border border-slate-200 dark:border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'extractor'}
              onClick={() => setViewTab('extractor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                viewTab === 'extractor'
                  ? 'bg-white dark:bg-cyan-500/15 text-slate-950 dark:text-white border border-slate-200 dark:border-cyan-400/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 border border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Extractor</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'history'}
              onClick={() => setViewTab('history')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                viewTab === 'history'
                  ? 'bg-white dark:bg-cyan-500/15 text-slate-950 dark:text-white border border-slate-200 dark:border-cyan-400/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 border border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Recent Jobs</span>
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 text-[10px] font-mono tabular-nums">
                {jobs.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] hover:border-cyan-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${healthStatus === 'checking' || loadingJobs ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {healthStatus === 'offline' && healthError && (
        <div className="rounded-xl p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{healthError} You can still view past tenant jobs and export saved previews.</span>
        </div>
      )}

      {viewTab === 'extractor' && (
        <div className="space-y-5">
          {/* Compact Crawl Configuration Card */}
          <form
            onSubmit={handleStartCrawl}
            className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 sm:p-6 space-y-5"
          >
            {/* Target URL + Smart Inspect */}
            <div className="space-y-2">
              <label
                htmlFor="wde-target-url"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Target Website URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="wde-target-url"
                    type="text"
                    value={targetUrl}
                    onChange={(e) => {
                      setTargetUrl(e.target.value);
                      if (urlError) setUrlError(null);
                    }}
                    placeholder="https://example-directory.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs sm:text-sm outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleInspect}
                  disabled={isInspecting || healthStatus === 'offline'}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                >
                  {isInspecting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Inspecting...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Smart Inspect URL</span>
                    </>
                  )}
                </button>
              </div>
              {urlError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {urlError}
                </p>
              )}
              {inspectResult && (
                <div className="mt-2 p-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-cyan-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="font-semibold truncate">{inspectResult.domain}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {inspectResult.rendered_with_browser ? 'Headless Browser Mode' : 'Fast HTTP Mode'}
                    </span>
                  </div>
                  {inspectResult.detected_socials?.length > 0 && (
                    <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-mono">
                      Socials: {inspectResult.detected_socials.join(', ')}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Sliders & Deep Crawl Toggle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="wde-max-pages" className="font-medium text-slate-700 dark:text-slate-300">
                    Max Pages
                  </label>
                  <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums">
                    {maxPages} {maxPages === 1 ? 'page' : 'pages'}
                  </span>
                </div>
                <input
                  id="wde-max-pages"
                  type="range"
                  min={1}
                  max={20}
                  value={maxPages}
                  onChange={(e) => setMaxPages(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>1</span>
                  <span>20</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Deep Directory / Profile Crawl
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Follow linked profile pages for nested contacts
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={crawlProfiles}
                    aria-label="Toggle Deep Directory / Profile Crawl"
                    onClick={() => setCrawlProfiles((prev) => !prev)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      crawlProfiles
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#6366F1] border-cyan-400/40'
                        : 'bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transform transition-transform ${
                        crawlProfiles ? 'translate-x-4.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {crawlProfiles && (
                  <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="wde-max-profiles" className="text-slate-600 dark:text-slate-400">
                        Max Profiles
                      </label>
                      <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums">
                        {maxProfiles}
                      </span>
                    </div>
                    <input
                      id="wde-max-profiles"
                      type="range"
                      min={1}
                      max={25}
                      value={maxProfiles}
                      onChange={(e) => setMaxProfiles(Number(e.target.value))}
                      className="w-full accent-cyan-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Rounded Pill Toggles for Data Fields */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Data Fields to Extract
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {selectedCategories.length} selected
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {ENGINE_CATEGORIES.map((cat) => {
                  const active = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      title={cat.description}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-[#38BDF8]/20 to-[#6366F1]/20 border-cyan-500/45 text-cyan-700 dark:text-cyan-200'
                          : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-cyan-500/30 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 text-cyan-500 shrink-0" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {actionError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Public sites only. Jobs and history are isolated to{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {currentTenant?.name || 'this workspace'}
                </strong>
                .
              </span>
              <button
                type="submit"
                disabled={isSubmittingCrawl || isJobRunning || healthStatus === 'offline'}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
              >
                {isSubmittingCrawl || isJobRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isJobRunning ? 'Extracting...' : 'Queueing Job...'}</span>
                  </>
                ) : (
                  <>
                    <span>Extract Data Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Active Job Progress Banner */}
          {activeJob && (
            <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono uppercase font-semibold border ${JOB_STATUS_STYLES[activeJob.status]}`}
                  >
                    {activeJob.status}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {activeJob.domain || activeJob.target_url || activeJob.job_id}
                  </span>
                  {activeJob.fromCache && (
                    <span className="text-[11px] text-slate-400">(Saved preview)</span>
                  )}
                </div>
                <div className="flex items-center gap-4 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Pages: {activeJob.pages_crawled}</span>
                  <span>Records: {activeJob.total_records}</span>
                  <span>{Math.min(100, Math.max(0, activeJob.progress))}%</span>
                </div>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    activeJob.status === 'failed'
                      ? 'bg-rose-500'
                      : activeJob.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-[#38BDF8] to-[#6366F1]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, activeJob.progress))}%` }}
                />
              </div>
            </div>
          )}

          {/* Results & One-Click Opsly Actions */}
          <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Extracted Records
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {filteredIndexedRows.length} shown
                    {selectedRowKeys.size > 0 ? ` · ${selectedRowKeys.size} selected` : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={filteredIndexedRows.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    disabled={filteredIndexedRows.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    disabled={filteredIndexedRows.length === 0 || isExportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition cursor-pointer"
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePushToLinkedInSync}
                    disabled={recordsToPush.length === 0 || isPushing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-40 transition cursor-pointer whitespace-nowrap"
                  >
                    {isPushing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Linkedin className="w-3.5 h-3.5" />
                        <span>
                          Send {selectedRowKeys.size > 0 ? `Selected (${selectedRowKeys.size})` : 'Filtered'} to LinkedIn Sync
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {lastPushSummary && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs flex flex-wrap items-center justify-between gap-2 text-emerald-800 dark:text-emerald-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Added <strong>{lastPushSummary.inserted}</strong> new prospect
                      {lastPushSummary.inserted === 1 ? '' : 's'} to LinkedIn Sync (
                      {lastPushSummary.skippedDuplicates} duplicates skipped
                      {lastPushSummary.skippedInvalid > 0
                        ? `, ${lastPushSummary.skippedInvalid} skipped without contact details`
                        : ''}
                      ).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('linkedin_sync')}
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80"
                  >
                    <span>Open LinkedIn Sync</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {rawRows.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by domain, email, phone, company, or URL..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/50"
                    />
                  </div>
                  {availableCategoryValues.length > 1 && (
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500/50"
                    >
                      <option value="all">All Categories</option>
                      {availableCategoryValues.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {filteredIndexedRows.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center mx-auto">
                  <Radar className="w-4 h-4 text-slate-400" />
                </div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {rawRows.length === 0
                    ? isJobRunning
                      ? 'Crawling target site and structuring records...'
                      : 'No extracted records loaded yet'
                    : 'No records match your current filter'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {rawRows.length === 0
                    ? 'Enter a public website URL above and run Extract Data Now to populate dynamic contact columns and push leads straight into LinkedIn Sync.'
                    : 'Clear your search or category filter to view all extracted rows.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0B0F17] border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-2.5 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label="Select all filtered rows"
                          className="rounded border-slate-300 dark:border-white/20 accent-cyan-500 cursor-pointer"
                        />
                      </th>
                      {columns.map((col) => (
                        <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {filteredIndexedRows.slice(0, 200).map(({ key, row }) => {
                      const isSelected = selectedRowKeys.has(key);
                      return (
                        <tr
                          key={key}
                          className={`transition-colors ${
                            isSelected
                              ? 'bg-cyan-500/[0.07]'
                              : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'
                          }`}
                        >
                          <td className="py-2.5 px-3 align-top">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRowSelection(key)}
                              aria-label={`Select row ${Number(key) + 1}`}
                              className="rounded border-slate-300 dark:border-white/20 accent-cyan-500 cursor-pointer mt-0.5"
                            />
                          </td>
                          {columns.map((col) => {
                            const val = formatCellValue(row?.[col]);
                            const cellKey = `${key}:${col}`;
                            const isLink = isSafeHttpUrl(val);
                            const canCopy = val && COPYABLE_COLUMN_HINT.test(col);
                            return (
                              <td
                                key={col}
                                className="py-2.5 px-3 align-top max-w-[260px] text-slate-800 dark:text-slate-200"
                              >
                                <div className="flex items-start gap-1.5 min-w-0">
                                  {isLink ? (
                                    <a
                                      href={val}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 hover:underline truncate"
                                      title={val}
                                    >
                                      <span className="truncate">{val}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="break-words line-clamp-3" title={val}>
                                      {val || '—'}
                                    </span>
                                  )}
                                  {canCopy && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyCell(cellKey, val)}
                                      className="text-slate-400 hover:text-cyan-500 shrink-0 mt-0.5 cursor-pointer"
                                      title="Copy value"
                                      aria-label={`Copy ${col}`}
                                    >
                                      {copiedCellKey === cellKey ? (
                                        <Check className="w-3 h-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Tenant Jobs Tab */}
      {viewTab === 'history' && (
        <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Recent Extraction Jobs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tenant-isolated crawl history for {currentTenant?.name || 'this company'}.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {jobs.length} total
            </span>
          </div>

          {loadingJobs && jobs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
              <span>Loading extraction history...</span>
            </div>
          ) : jobs.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No crawl jobs yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Run your first extraction from the Extractor tab to build this workspace&apos;s job history.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0B0F17] border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-4">Target Domain</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Pages</th>
                    <th className="py-2.5 px-4">Records</th>
                    <th className="py-2.5 px-4">Created</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {jobs.map((job) => (
                    <tr
                      key={job.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[260px]">
                          {job.domain || 'Target Site'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                          {job.target_url}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono uppercase font-semibold border ${JOB_STATUS_STYLES[job.status]}`}
                        >
                          {job.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {job.pages_crawled} / {job.max_pages}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {job.total_records}
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(job.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleLoadHistoryJob(job)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs font-medium cursor-pointer transition"
                        >
                          <span>Load Results</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
