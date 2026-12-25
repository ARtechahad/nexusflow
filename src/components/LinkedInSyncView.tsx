import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Linkedin,
  Plus,
  Upload,
  ExternalLink,
  Copy,
  Check,
  Search,
  RefreshCw,
  ShieldCheck,
  Clock,
  CheckCircle2,
  X,
  Trash2,
  CalendarCheck,
  MessageSquare,
  UserCheck,
  Send,
  AlertCircle,
  Ban,
  FileSpreadsheet
} from 'lucide-react';
import { useApp } from '../context/AppContext';

type ProspectStatus =
  | 'new'
  | 'connect_sent'
  | 'connected'
  | 'dm_sent'
  | 'replied'
  | 'call_booked'
  | 'not_interested';

type ActivityType =
  | 'connect_sent'
  | 'connected'
  | 'dm_sent'
  | 'comment'
  | 'reply'
  | 'call_booked'
  | 'not_interested';

type ActiveViewTab = 'queue' | 'prospects' | 'tasks';
type NoteMode = 'connection_note' | 'dm_note' | 'follow_up_note';

interface Prospect {
  id: string;
  tenant_id: string;
  company: string;
  contact_name: string;
  role: string;
  linkedin_url: string;
  company_linkedin_url: string | null;
  email: string | null;
  phone: string | null;
  segment: string;
  fit_score: number;
  signal: string | null;
  source: string;
  status: ProspectStatus;
  created_at: string;
  updated_at: string;
  draft_notes?: {
    connection_note: string;
    dm_note: string;
    follow_up_note: string;
  };
}

interface OutreachActivity {
  id: string;
  tenant_id: string;
  prospect_id: string;
  actor_user_id: string;
  channel: 'linkedin' | 'email' | 'call';
  type: ActivityType;
  note: string | null;
  created_at: string;
}

interface OutreachTask {
  id: string;
  tenant_id: string;
  prospect_id: string;
  assignee_user_id: string | null;
  due_at: string;
  kind: string;
  status: 'open' | 'completed' | 'cancelled';
  created_at: string;
  completed_at: string | null;
  prospect?: {
    id: string;
    contact_name: string;
    company: string;
    role: string;
    linkedin_url: string;
    status: ProspectStatus;
    fit_score: number;
    segment: string;
  };
}

interface LinkedInMetrics {
  dailyQueueCompleted: number;
  dailyQueueTarget: number;
  connected: number;
  replied: number;
  callsBooked: number;
  overdueFollowUps: number;
  totalProspects: number;
  openTasks: number;
}

const STATUS_META: Record<ProspectStatus, { label: string; badgeClass: string }> = {
  new: {
    label: 'New',
    badgeClass: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.06] border-slate-200 dark:border-white/10'
  },
  connect_sent: {
    label: 'Connect Sent',
    badgeClass: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/25'
  },
  connected: {
    label: 'Connected',
    badgeClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border-indigo-500/25'
  },
  dm_sent: {
    label: 'DM Sent',
    badgeClass: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/25'
  },
  replied: {
    label: 'Replied',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
  },
  call_booked: {
    label: 'Call Booked',
    badgeClass: 'text-emerald-700 dark:text-emerald-200 bg-emerald-500/15 border-emerald-500/35'
  },
  not_interested: {
    label: 'Not Interested',
    badgeClass: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
  }
};

function isSafeLinkedInUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return (
      (u.protocol === 'https:' || u.protocol === 'http:') &&
      (u.hostname === 'linkedin.com' || u.hostname.endsWith('.linkedin.com'))
    );
  } catch {
    return false;
  }
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatActivityLabel(type: ActivityType): string {
  const map: Record<ActivityType, string> = {
    connect_sent: 'Connection request sent',
    connected: 'Connection accepted',
    dm_sent: 'Direct message sent',
    comment: 'Left profile/post comment',
    reply: 'Prospect replied',
    call_booked: 'Discovery call booked',
    not_interested: 'Marked not interested'
  };
  return map[type] || type;
}

const SAMPLE_CSV_TEMPLATE = `contact_name,company,role,linkedin_url,email,segment,fit_score,signal
Alex Mercer,Northstar Systems,VP Operations,https://www.linkedin.com/in/alex-mercer-example,alex@northstar.example,B2B SaaS,92,Hiring 2 RevOps leads this quarter
Priya Nair,Kestrel Labs,Head of Growth,https://www.linkedin.com/in/priya-nair-example,priya@kestrel.example,AI Agencies,86,Published post on outbound deliverability`;

export const LinkedInSyncView: React.FC = () => {
  const { authToken, currentTenant, showToast } = useApp();

  const [activeTab, setActiveTab] = useState<ActiveViewTab>('queue');
  const [metrics, setMetrics] = useState<LinkedInMetrics>({
    dailyQueueCompleted: 0,
    dailyQueueTarget: 12,
    connected: 0,
    replied: 0,
    callsBooked: 0,
    overdueFollowUps: 0,
    totalProspects: 0,
    openTasks: 0
  });
  const [queueProspects, setQueueProspects] = useState<Prospect[]>([]);
  const [allProspects, setAllProspects] = useState<Prospect[]>([]);
  const [segments, setSegments] = useState<string[]>([]);
  const [tasks, setTasks] = useState<OutreachTask[]>([]);
  const [taskFilter, setTaskFilter] = useState<'open' | 'completed' | 'all'>('open');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('all');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyProspectId, setBusyProspectId] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Per-prospect note editor state
  const [noteModeMap, setNoteModeMap] = useState<Record<string, NoteMode>>({});
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});

  // Timeline drawer state
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    prospect: Prospect;
    activities: OutreachActivity[];
    tasks: OutreachTask[];
  } | null>(null);
  const [drawerNote, setDrawerNote] = useState('');

  // Add Prospect Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    contact_name: '',
    company: '',
    role: '',
    linkedin_url: '',
    company_linkedin_url: '',
    email: '',
    phone: '',
    segment: 'B2B SaaS',
    fit_score: '80',
    signal: ''
  });

  // Import CSV Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    totalRows: number;
    inserted: number;
    skippedDuplicates: number;
    invalidRows: number;
    errors: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const buildHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(currentTenant?.id ? { 'X-Tenant-Id': currentTenant.id } : {}),
      ...(extra || {})
    }),
    [authToken, currentTenant?.id]
  );

  const fetchMetrics = useCallback(async () => {
    if (!authToken || !currentTenant?.id) return;
    const res = await fetch('/api/linkedin-sync/metrics', { headers: buildHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (data?.metrics) setMetrics(data.metrics);
    }
  }, [authToken, currentTenant?.id, buildHeaders]);

  const fetchQueue = useCallback(async () => {
    if (!authToken || !currentTenant?.id) return;
    const res = await fetch('/api/linkedin-sync/prospects?dailyBatch=true', { headers: buildHeaders() });
    if (res.ok) {
      const data = await res.json();
      setQueueProspects(Array.isArray(data.prospects) ? data.prospects : []);
      if (Array.isArray(data.segments)) setSegments(data.segments);
    }
  }, [authToken, currentTenant?.id, buildHeaders]);

  const fetchAllProspects = useCallback(async () => {
    if (!authToken || !currentTenant?.id) return;
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (segmentFilter !== 'all') params.set('segment', segmentFilter);
    const qs = params.toString();
    const res = await fetch(`/api/linkedin-sync/prospects${qs ? `?${qs}` : ''}`, {
      headers: buildHeaders()
    });
    if (res.ok) {
      const data = await res.json();
      setAllProspects(Array.isArray(data.prospects) ? data.prospects : []);
      if (Array.isArray(data.segments)) setSegments(data.segments);
    }
  }, [authToken, currentTenant?.id, buildHeaders, searchQuery, statusFilter, segmentFilter]);

  const fetchTasks = useCallback(async () => {
    if (!authToken || !currentTenant?.id) return;
    const res = await fetch(`/api/linkedin-sync/tasks?status=${taskFilter}`, {
      headers: buildHeaders()
    });
    if (res.ok) {
      const data = await res.json();
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
    }
  }, [authToken, currentTenant?.id, buildHeaders, taskFilter]);

  const refreshAll = useCallback(async () => {
    if (!authToken || !currentTenant?.id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await Promise.all([fetchMetrics(), fetchQueue(), fetchAllProspects(), fetchTasks()]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load LinkedIn Sync workspace.');
    } finally {
      setLoading(false);
    }
  }, [authToken, currentTenant?.id, fetchMetrics, fetchQueue, fetchAllProspects, fetchTasks]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const loadProspectDetail = useCallback(
    async (prospectId: string) => {
      if (!authToken || !currentTenant?.id) return;
      setSelectedProspectId(prospectId);
      setDetailLoading(true);
      setDrawerNote('');
      try {
        const res = await fetch(`/api/linkedin-sync/prospects/${prospectId}`, {
          headers: buildHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          setDetailData({
            prospect: data.prospect,
            activities: Array.isArray(data.activities) ? data.activities : [],
            tasks: Array.isArray(data.tasks) ? data.tasks : []
          });
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [authToken, currentTenant?.id, buildHeaders]
  );

  const getActiveNote = (p: Prospect): string => {
    const mode = noteModeMap[p.id] || (p.status === 'connected' ? 'dm_note' : p.status === 'connect_sent' || p.status === 'dm_sent' ? 'follow_up_note' : 'connection_note');
    const editKey = `${p.id}:${mode}`;
    if (draftEdits[editKey] !== undefined) return draftEdits[editKey];
    return p.draft_notes?.[mode] || '';
  };

  const getCurrentMode = (p: Prospect): NoteMode =>
    noteModeMap[p.id] ||
    (p.status === 'connected'
      ? 'dm_note'
      : p.status === 'connect_sent' || p.status === 'dm_sent'
        ? 'follow_up_note'
        : 'connection_note');

  const handleCopyAndOpen = async (p: Prospect) => {
    const noteText = getActiveNote(p);
    try {
      if (navigator.clipboard && noteText) {
        await navigator.clipboard.writeText(noteText);
      }
      setCopiedId(p.id);
      setTimeout(() => setCopiedId((prev) => (prev === p.id ? null : prev)), 2200);
      showToast('Note copied to clipboard. Opening LinkedIn profile...', 'success');
    } catch {
      showToast('Opening LinkedIn profile. Select and copy the note manually.', 'info');
    }
    if (isSafeLinkedInUrl(p.linkedin_url)) {
      window.open(p.linkedin_url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleLogActivity = async (
    prospectId: string,
    type: ActivityType,
    channel: 'linkedin' | 'email' | 'call' = 'linkedin',
    note?: string
  ) => {
    if (!authToken || !currentTenant?.id) return;
    setBusyProspectId(prospectId);
    try {
      const res = await fetch(`/api/linkedin-sync/prospects/${prospectId}/activity`, {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ channel, type, note: note || undefined })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not log outreach activity.', 'error');
        return;
      }

      const followUpCount = Array.isArray(data.createdTasks) ? data.createdTasks.length : 0;
      if (data.handoff?.label) {
        showToast(`${formatActivityLabel(type)} · ${data.handoff.label}`, 'success');
      } else if (followUpCount > 0) {
        showToast(`${formatActivityLabel(type)} · Created ${followUpCount} follow-up tasks (+3d/+7d)`, 'success');
      } else {
        showToast(formatActivityLabel(type), 'success');
      }

      await Promise.all([fetchMetrics(), fetchQueue(), fetchAllProspects(), fetchTasks()]);
      if (selectedProspectId === prospectId) {
        await loadProspectDetail(prospectId);
      }
    } catch (err: any) {
      showToast(err?.message || 'Network error while logging activity.', 'error');
    } finally {
      setBusyProspectId(null);
    }
  };

  const handleUpdateTask = async (taskId: string, status: 'open' | 'completed') => {
    if (!authToken || !currentTenant?.id) return;
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/linkedin-sync/tasks/${taskId}`, {
        method: 'PATCH',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not update task.', 'error');
        return;
      }
      showToast(status === 'completed' ? 'Follow-up task completed.' : 'Follow-up task reopened.', 'success');
      await Promise.all([fetchMetrics(), fetchTasks()]);
      if (selectedProspectId) {
        await loadProspectDetail(selectedProspectId);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteProspect = async (prospectId: string) => {
    if (!authToken || !currentTenant?.id) return;
    setBusyProspectId(prospectId);
    try {
      const res = await fetch(`/api/linkedin-sync/prospects/${prospectId}`, {
        method: 'DELETE',
        headers: buildHeaders()
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data?.error || 'Could not delete prospect.', 'error');
        return;
      }
      showToast('Prospect removed from workspace.', 'info');
      setSelectedProspectId(null);
      setDetailData(null);
      await Promise.all([fetchMetrics(), fetchQueue(), fetchAllProspects(), fetchTasks()]);
    } finally {
      setBusyProspectId(null);
    }
  };

  const handleCreateProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!formState.contact_name.trim() || !formState.company.trim() || !formState.linkedin_url.trim()) {
      setAddError('Contact name, company, and LinkedIn profile URL are required.');
      return;
    }

    setAddSubmitting(true);
    try {
      const res = await fetch('/api/linkedin-sync/prospects', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...formState,
          fit_score: Number(formState.fit_score) || 70
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data?.error || 'Failed to add prospect.');
        return;
      }
      showToast(`Added ${data.prospect.contact_name} to LinkedIn Sync queue.`, 'success');
      setShowAddModal(false);
      setFormState({
        contact_name: '',
        company: '',
        role: '',
        linkedin_url: '',
        company_linkedin_url: '',
        email: '',
        phone: '',
        segment: 'B2B SaaS',
        fit_score: '80',
        signal: ''
      });
      await refreshAll();
    } catch (err: any) {
      setAddError(err?.message || 'Network error while saving prospect.');
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSummary(null);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.onerror = () => setImportError('Failed to read the selected CSV file.');
    reader.readAsText(file);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSummary(null);
    if (!csvText.trim()) {
      setImportError('Paste CSV rows or select a .csv file to import.');
      return;
    }
    setImporting(true);
    try {
      const res = await fetch('/api/linkedin-sync/prospects/import', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ csv: csvText })
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data?.error || 'CSV import failed.');
        return;
      }
      setImportSummary(data.summary);
      showToast(`Imported ${data.summary.inserted} new prospects.`, 'success');
      await refreshAll();
    } catch (err: any) {
      setImportError(err?.message || 'Network error during CSV import.');
    } finally {
      setImporting(false);
    }
  };

  const queueProgressPct = useMemo(() => {
    if (!metrics.dailyQueueTarget) return 0;
    return Math.min(100, Math.round((metrics.dailyQueueCompleted / metrics.dailyQueueTarget) * 100));
  }, [metrics.dailyQueueCompleted, metrics.dailyQueueTarget]);

  const hasAnyProspects = metrics.totalProspects > 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              LinkedIn Sync
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>100% Compliant &middot; Human-in-the-Loop</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            No bots, scraping, or browser cookies. Copy tailored outreach notes, open profiles directly, and log real progress with auto-scheduled +3d / +7d follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition cursor-pointer disabled:opacity-50"
            title="Refresh LinkedIn Sync"
            aria-label="Refresh LinkedIn Sync"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            id="btn-linkedin-import-csv"
            type="button"
            onClick={() => {
              setImportError(null);
              setImportSummary(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] hover:bg-slate-50 dark:hover:bg-white/[0.05] text-xs font-semibold text-slate-800 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Import CSV</span>
          </button>

          <button
            id="btn-linkedin-add-prospect"
            type="button"
            onClick={() => {
              setAddError(null);
              setShowAddModal(true);
            }}
            className="btn-tactile-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Prospect</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4 Real DB-Backed KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Today&apos;s Queue</span>
            <Linkedin className="w-4 h-4 text-sky-500" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {metrics.dailyQueueCompleted}/{metrics.dailyQueueTarget}
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-300"
              style={{ width: `${queueProgressPct}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Connected</span>
            <UserCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {metrics.connected}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.totalProspects} total prospects
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Replied</span>
            <MessageSquare className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {metrics.replied}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.openTasks} open follow-ups
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Calls Booked</span>
            <CalendarCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {metrics.callsBooked}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.overdueFollowUps > 0
              ? `${metrics.overdueFollowUps} overdue follow-up${metrics.overdueFollowUps === 1 ? '' : 's'}`
              : 'No overdue follow-ups'}
          </p>
        </div>
      </div>

      {/* Empty State Onboarding Card (New Tenant with 0 prospects) */}
      {!loading && !hasAnyProspects && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Build your first compliant daily outreach queue
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Import a CSV list from your CRM or Sales Navigator export, or add prospects one by one. Opsly deduplicates every LinkedIn URL per tenant, drafts tailored notes from each signal, and auto-schedules +3d / +7d follow-ups when you log outreach.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setImportSummary(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-semibold text-slate-900 dark:text-white transition cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setShowAddModal(true);
              }}
              className="btn-tactile-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add First Prospect</span>
            </button>
          </div>
        </div>
      )}

      {/* 3 Clean Tabs */}
      {hasAnyProspects && (
        <>
          <div className="flex items-center gap-1 p-1 w-fit rounded-xl bg-slate-100 dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'queue'
                  ? 'bg-white dark:bg-white/[0.09] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Daily Outreach Queue ({queueProspects.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('prospects')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'prospects'
                  ? 'bg-white dark:bg-white/[0.09] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Prospects &amp; Import ({metrics.totalProspects})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'tasks'
                  ? 'bg-white dark:bg-white/[0.09] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Follow-Up Tasks ({metrics.openTasks})
            </button>
          </div>

          {/* TAB 1: Daily Outreach Queue (Default) */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              {queueProspects.length === 0 ? (
                <div className="p-8 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 text-center space-y-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Daily queue cleared
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All prioritized prospects have been worked. Add more prospects or check your Follow-Up Tasks tab.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {queueProspects.map((p) => {
                    const mode = getCurrentMode(p);
                    const noteText = getActiveNote(p);
                    const statusStyle = STATUS_META[p.status] || STATUS_META.new;
                    const isBusy = busyProspectId === p.id;
                    const editKey = `${p.id}:${mode}`;

                    return (
                      <div
                        key={p.id}
                        className="p-5 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 space-y-4"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => loadProspectDetail(p.id)}
                                className="font-display text-base font-semibold text-slate-950 dark:text-white hover:text-cyan-600 dark:hover:text-cyan-300 transition cursor-pointer text-left"
                              >
                                {p.contact_name}
                              </button>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${statusStyle.badgeClass}`}
                              >
                                {statusStyle.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {[p.role, p.company, p.segment].filter(Boolean).join(' · ')}
                              {' · '}
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                                Fit {p.fit_score}/100
                              </span>
                            </p>
                            {p.signal && (
                              <p className="text-xs text-cyan-700 dark:text-cyan-300/90 pt-0.5">
                                Signal: {p.signal}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyAndOpen(p)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                            >
                              {copiedId === p.id ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{copiedId === p.id ? 'Copied & Opening' : 'Copy Note & Open LinkedIn'}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </button>
                          </div>
                        </div>

                        {/* Draft Note Selector & Preview */}
                        <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04]">
                              {(
                                [
                                  { id: 'connection_note', label: 'Connection Note' },
                                  { id: 'dm_note', label: 'DM Draft' },
                                  { id: 'follow_up_note', label: 'Follow-Up' }
                                ] as Array<{ id: NoteMode; label: string }>
                              ).map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() =>
                                    setNoteModeMap((prev) => ({ ...prev, [p.id]: m.id }))
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                                    mode === m.id
                                      ? 'bg-white dark:bg-white/[0.1] text-slate-950 dark:text-white'
                                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                              {noteText.length} chars{mode === 'connection_note' ? ' / 300' : ''}
                            </span>
                          </div>

                          <textarea
                            rows={2}
                            value={noteText}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({ ...prev, [editKey]: e.target.value }))
                            }
                            aria-label={`Draft note for ${p.contact_name}`}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 resize-y"
                          />
                        </div>

                        {/* 1-Click Manual Status Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'connect_sent', 'linkedin', noteText)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-sky-500/40 hover:bg-sky-500/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            <span>Connect Sent</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'connected', 'linkedin')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-indigo-500/40 hover:bg-indigo-500/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>Connected</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'dm_sent', 'linkedin', noteText)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-cyan-500/40 hover:bg-cyan-500/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-cyan-700 dark:hover:text-cyan-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>DM Sent</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'reply', 'linkedin')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-emerald-500/40 hover:bg-emerald-500/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Replied</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'call_booked', 'linkedin')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-emerald-500/50 hover:bg-emerald-500/15 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-200 transition cursor-pointer disabled:opacity-50"
                          >
                            <CalendarCheck className="w-3 h-3" />
                            <span>Call Booked</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleLogActivity(p.id, 'not_interested', 'linkedin')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/10 hover:border-rose-500/40 hover:bg-rose-500/10 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 transition cursor-pointer disabled:opacity-50"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Not Interested</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: All Prospects & Import */}
          {activeTab === 'prospects' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search contact, company, role, or signal..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                >
                  <option value="all">All Statuses</option>
                  {Object.entries(STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                <select
                  value={segmentFilter}
                  onChange={(e) => setSegmentFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                >
                  <option value="all">All Segments</option>
                  {segments.map((seg) => (
                    <option key={seg} value={seg}>
                      {seg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Prospect</th>
                        <th className="py-3 px-4">Company</th>
                        <th className="py-3 px-4">Segment</th>
                        <th className="py-3 px-4">Fit</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-xs">
                      {allProspects.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                            No prospects match your current filters.
                          </td>
                        </tr>
                      ) : (
                        allProspects.map((p) => {
                          const st = STATUS_META[p.status] || STATUS_META.new;
                          return (
                            <tr
                              key={p.id}
                              onClick={() => loadProspectDetail(p.id)}
                              className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition cursor-pointer"
                            >
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-950 dark:text-white">
                                  {p.contact_name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                  {p.role || '—'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                                {p.company}
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                {p.segment}
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                                {p.fit_score}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${st.badgeClass}`}
                                >
                                  {st.label}
                                </span>
                              </td>
                              <td
                                className="py-3 px-4 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-2">
                                  {isSafeLinkedInUrl(p.linkedin_url) && (
                                    <a
                                      href={p.linkedin_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline text-[11px] font-medium"
                                    >
                                      <span>LinkedIn</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => loadProspectDetail(p.id)}
                                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                                  >
                                    Timeline
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Follow-Up Tasks (+3d / +7d) */}
          {activeTab === 'tasks' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1 p-1 w-fit rounded-lg bg-slate-100 dark:bg-[#0D111A] border border-slate-200 dark:border-white/10">
                {(['open', 'completed', 'all'] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setTaskFilter(statusKey)}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold capitalize transition cursor-pointer ${
                      taskFilter === statusKey
                        ? 'bg-white dark:bg-white/[0.1] text-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {statusKey}
                  </button>
                ))}
              </div>

              {tasks.length === 0 ? (
                <div className="p-8 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 text-center space-y-1.5">
                  <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    No {taskFilter === 'all' ? '' : taskFilter} follow-up tasks
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mark a prospect as Connect Sent or DM Sent to automatically generate +3d and +7d follow-ups.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {tasks.map((task) => {
                    const isOverdue =
                      task.status === 'open' && new Date(task.due_at).getTime() < Date.now();
                    return (
                      <div
                        key={task.id}
                        className="p-4 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-950 dark:text-white">
                              {task.prospect?.contact_name || 'Prospect'}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {task.prospect?.company ? `· ${task.prospect.company}` : ''}
                            </span>
                            <span
                              className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                                task.status === 'completed'
                                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                                  : isOverdue
                                    ? 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
                                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.06] border-slate-200 dark:border-white/10'
                              }`}
                            >
                              {task.status === 'completed'
                                ? 'Done'
                                : isOverdue
                                  ? `Overdue · ${formatShortDate(task.due_at)}`
                                  : `Due ${formatShortDate(task.due_at)}`}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {task.kind}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {task.prospect?.linkedin_url && isSafeLinkedInUrl(task.prospect.linkedin_url) && (
                            <a
                              href={task.prospect.linkedin_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-sky-600 dark:text-sky-300 hover:bg-sky-500/10 transition whitespace-nowrap"
                            >
                              <span>Open LinkedIn</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={busyTaskId === task.id}
                            onClick={() =>
                              handleUpdateTask(
                                task.id,
                                task.status === 'completed' ? 'open' : 'completed'
                              )
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              task.status === 'completed'
                                ? 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{task.status === 'completed' ? 'Reopen' : 'Complete'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Activity Timeline Drawer */}
      {selectedProspectId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md h-full bg-white dark:bg-[#0D111A] border-l border-slate-200 dark:border-white/10 flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white truncate">
                  {detailData?.prospect.contact_name || 'Prospect Timeline'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {detailData?.prospect
                    ? `${detailData.prospect.role || '—'} · ${detailData.prospect.company}`
                    : 'Loading details...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedProspectId(null);
                  setDetailData(null);
                }}
                aria-label="Close timeline drawer"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5">
              {detailLoading || !detailData ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">Loading timeline...</p>
              ) : (
                <>
                  <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                          (STATUS_META[detailData.prospect.status] || STATUS_META.new).badgeClass
                        }`}
                      >
                        {(STATUS_META[detailData.prospect.status] || STATUS_META.new).label}
                      </span>
                      <span className="font-mono tabular-nums font-semibold">
                        Fit {detailData.prospect.fit_score}/100
                      </span>
                    </div>
                    {detailData.prospect.signal && (
                      <p className="text-cyan-700 dark:text-cyan-300">
                        Signal: {detailData.prospect.signal}
                      </p>
                    )}
                    {isSafeLinkedInUrl(detailData.prospect.linkedin_url) && (
                      <a
                        href={detailData.prospect.linkedin_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-medium"
                      >
                        <span>Open LinkedIn Profile</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Quick manual note log */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 space-y-2">
                    <textarea
                      rows={2}
                      value={drawerNote}
                      onChange={(e) => setDrawerNote(e.target.value)}
                      placeholder="Optional note (e.g. commented on Q4 hiring post)..."
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLogActivity(detailData.prospect.id, 'comment', 'linkedin', drawerNote)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/10 text-[11px] font-medium hover:bg-white dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        Log Comment
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLogActivity(detailData.prospect.id, 'connect_sent', 'linkedin', drawerNote)}
                        className="px-2.5 py-1 rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px] font-medium cursor-pointer"
                      >
                        Connect Sent
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLogActivity(detailData.prospect.id, 'dm_sent', 'linkedin', drawerNote)}
                        className="px-2.5 py-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 text-[11px] font-medium cursor-pointer"
                      >
                        DM Sent
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLogActivity(detailData.prospect.id, 'call_booked', 'call', drawerNote)}
                        className="px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium cursor-pointer"
                      >
                        Call Booked
                      </button>
                    </div>
                  </div>

                  {/* Activity History */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Activity History ({detailData.activities.length})
                    </h4>
                    {detailData.activities.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No outreach activities logged yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {detailData.activities.map((a) => (
                          <div
                            key={a.id}
                            className="p-2.5 rounded-lg border border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatActivityLabel(a.type)}
                              </span>
                              <span className="text-slate-400 font-mono tabular-nums">
                                {formatShortDate(a.created_at)}
                              </span>
                            </div>
                            {a.note && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                {a.note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {detailData && (
              <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => handleDeleteProspect(detailData.prospect.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Prospect</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Prospect Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Add LinkedIn Prospect
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add prospect modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProspect} className="p-5 space-y-3.5">
              {addError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-200">
                  {addError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Contact Name *</span>
                  <input
                    required
                    value={formState.contact_name}
                    onChange={(e) => setFormState((s) => ({ ...s, contact_name: e.target.value }))}
                    placeholder="Jordan Patel"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Company *</span>
                  <input
                    required
                    value={formState.company}
                    onChange={(e) => setFormState((s) => ({ ...s, company: e.target.value }))}
                    placeholder="Northstar Commerce"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Role / Title</span>
                  <input
                    value={formState.role}
                    onChange={(e) => setFormState((s) => ({ ...s, role: e.target.value }))}
                    placeholder="VP Operations"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Segment</span>
                  <input
                    value={formState.segment}
                    onChange={(e) => setFormState((s) => ({ ...s, segment: e.target.value }))}
                    placeholder="B2B SaaS"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">LinkedIn Profile URL *</span>
                <input
                  required
                  value={formState.linkedin_url}
                  onChange={(e) => setFormState((s) => ({ ...s, linkedin_url: e.target.value }))}
                  placeholder="https://www.linkedin.com/in/username"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Email (optional)</span>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                    placeholder="name@company.com"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Fit Score (0–100)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.fit_score}
                    onChange={(e) => setFormState((s) => ({ ...s, fit_score: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Personalization Signal</span>
                <textarea
                  rows={2}
                  value={formState.signal}
                  onChange={(e) => setFormState((s) => ({ ...s, signal: e.target.value }))}
                  placeholder="e.g. hiring RevOps leads, launched multi-tenant client portal..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addSubmitting}
                  className="btn-tactile-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {addSubmitting ? 'Saving...' : 'Save Prospect'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Import Prospects from CSV
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import CSV modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImportCsv} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Auto-maps headers such as <span className="font-mono">contact_name / full_name</span>,{' '}
                <span className="font-mono">company</span>, <span className="font-mono">role / title</span>,{' '}
                <span className="font-mono">linkedin_url</span>, <span className="font-mono">email</span>,{' '}
                <span className="font-mono">segment</span>, <span className="font-mono">fit_score</span>, and{' '}
                <span className="font-mono">signal</span>. Duplicates are skipped automatically.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose .csv File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV_TEMPLATE)}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium cursor-pointer"
                >
                  Insert header format example
                </button>
              </div>

              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV_TEMPLATE}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] p-3 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />

              {importError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-200">
                  {importError}
                </div>
              )}

              {importSummary && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                  <div className="font-semibold">
                    Import complete: {importSummary.inserted} added &middot;{' '}
                    {importSummary.skippedDuplicates} duplicates skipped &middot;{' '}
                    {importSummary.invalidRows} invalid
                  </div>
                  {importSummary.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-[11px] text-amber-700 dark:text-amber-300">
                      {importSummary.errors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="btn-tactile-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {importing ? 'Importing...' : 'Run Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
