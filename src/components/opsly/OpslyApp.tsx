import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  Layers,
  Linkedin,
  Lock,
  Mail,
  Menu,
  Play,
  Pause,
  Plus,
  RotateCw,
  Search,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X
} from 'lucide-react';
import {
  INITIAL_OPSLY_DEALS,
  INITIAL_OPSLY_EMAILS,
  INITIAL_OPSLY_LINKEDIN_PROSPECTS,
  INITIAL_OPSLY_RBAC,
  INITIAL_OPSLY_SEQUENCE_STEPS,
  INITIAL_OPSLY_VAULT_KEYS,
  INITIAL_OPSLY_WORKSPACES,
  OPSLY_BENEFITS,
  OPSLY_DEAL_STAGES,
  OPSLY_DEPTS,
  OPSLY_FAQS,
  OPSLY_HOW_IT_WORKS,
  OPSLY_PERM_ACTIONS,
  OpslyDeal,
  OpslyDealStage,
  OpslyDeliverableStatus,
  OpslyDeptName,
  OpslyEmailMessage,
  OpslyLinkedInSampleProspect,
  OpslyLinkedInSampleStatus,
  OpslyModuleId,
  OpslyPermAction,
  OpslyPriority,
  OpslySequenceStep,
  OpslyTenantWorkspace,
  OpslyVaultKey
} from '../../data/opslyData';
import { OpslyIntroOverlay } from './OpslyIntroOverlay';
import { OpslyLogo } from './OpslyLogo';

interface OpslyAppProps {
  onNavigate: (href: string) => void;
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
}

interface SidebarModuleDef {
  id: OpslyModuleId;
  label: string;
  shortDesc: string;
  hint: string;
  icon: React.ElementType;
}

const OPSLY_MODULES: SidebarModuleDef[] = [
  {
    id: 'portals',
    label: 'Client Portals',
    shortDesc: 'Isolated orgs & deliverables',
    hint: 'Click any deliverable status badge to cycle Scheduled → In Review → Delivered, or add a new deliverable to watch the client activity feed update live.',
    icon: Users
  },
  {
    id: 'email',
    label: 'Connected Email Hub',
    shortDesc: 'Unified replies & transport',
    hint: 'Filter threads by folder, switch between Resend API and Custom SMTP transports, and send a simulated reply inside the right-hand reader.',
    icon: Mail
  },
  {
    id: 'rbac',
    label: 'Department RBAC',
    shortDesc: 'Scoped access matrix',
    hint: 'Toggle Read, Write, Approve, and Manage permissions for each department to simulate least-privilege tenant scoping.',
    icon: Shield
  },
  {
    id: 'pipeline',
    label: 'Deal Pipeline',
    shortDesc: 'Discovery to Closed Won',
    hint: 'Use the arrow buttons on any deal card to advance or move opportunities across stages. Column totals and top KPIs recalculate immediately.',
    icon: FolderKanban
  },
  {
    id: 'sequences',
    label: 'Outbound Sequences',
    shortDesc: 'Multi-step cadence & DNS',
    hint: 'Pause or resume individual cadence steps and append a new step to model your multi-touch outbound workflow.',
    icon: Workflow
  },
  {
    id: 'linkedin',
    label: 'LinkedIn Sync',
    shortDesc: 'Compliant human-in-the-loop',
    hint: 'Sample preview only: copy a tailored draft note, log a manual LinkedIn status, and watch auto +3d/+7d follow-ups schedule cleanly.',
    icon: Linkedin
  },
  {
    id: 'vault',
    label: 'API Key Vault',
    shortDesc: 'Tenant BYOK credentials',
    hint: 'Reveal, copy, or rotate masked provider credentials scoped to the active tenant, or register a new BYOK provider key.',
    icon: KeyRound
  }
];

const NAV_LINKS = [
  { label: 'What is Opsly', href: '#what-is-opsly' },
  { label: 'Why Opsly', href: '#why-opsly' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Live Demo', href: '#live-demo' },
  { label: 'Architecture', href: '#architecture' },
  { label: 'FAQ', href: '#faq' }
] as const;

const REPLACED_STACK_ITEMS = [
  { label: 'Client Portals', icon: Users },
  { label: 'Email Outreach', icon: Mail },
  { label: 'CRM Pipeline', icon: FolderKanban },
  { label: 'Role Permissions', icon: Shield },
  { label: 'API Vault', icon: KeyRound }
] as const;

const BENEFIT_ICONS: Record<string, React.ElementType> = {
  isolation: Database,
  deliverability: Mail,
  'no-sprawl': Layers,
  byok: KeyRound
};

const ARCHITECTURE_PILLARS = [
  {
    id: 'tenant',
    icon: Database,
    label: '01 · Isolation Layer',
    title: 'Isolated Tenant Boundary',
    summary:
      'Every company and client org runs inside a strictly partitioned workspace boundary so records, threads, and assets never bleed across tenants.',
    specs: [
      'PostgreSQL schema-scoped workspace context per session',
      'Tenant-bound deliverable artifacts & client activity ledgers',
      'Zero cross-tenant query fallbacks inside shared infrastructure'
    ]
  },
  {
    id: 'mail',
    icon: Server,
    label: '02 · Transport Layer',
    title: 'Mail & SMTP Engine',
    summary:
      'Direct verified sending over Resend API or dedicated TLS/STARTTLS SMTP mailboxes with continuous domain authentication monitoring.',
    specs: [
      'Pre-flight SPF, 2048-bit DKIM, and DMARC policy verification',
      'Unified inbox threading across replies, reviews, and outbound',
      'Throttled multi-step cadence queuing with pause/resume controls'
    ]
  },
  {
    id: 'security',
    icon: ShieldCheck,
    label: '03 · Credential Layer',
    title: 'Security & BYOK Vault',
    summary:
      'Department-level RBAC governs every read, write, approve, and manage action while tenant-scoped BYOK keys isolate third-party integrations.',
    specs: [
      'Granular Read / Write / Approve / Manage matrix per department',
      'Bring-your-own OpenAI, Resend, Apollo, and Stripe provider keys',
      'Masked previews, environment tags, and instant rotation tracking'
    ]
  }
] as const;

const STATUS_CYCLE: Record<OpslyDeliverableStatus, OpslyDeliverableStatus> = {
  Scheduled: 'In Review',
  'In Review': 'Delivered',
  Delivered: 'Scheduled'
};

const STATUS_STYLE: Record<OpslyDeliverableStatus, string> = {
  Delivered: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25',
  'In Review': 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25',
  Scheduled: 'bg-slate-500/15 text-slate-300 border-slate-500/30 hover:bg-slate-500/25'
};

const PRIORITY_STYLE: Record<OpslyPriority, string> = {
  High: 'text-rose-300 bg-rose-500/10 border-rose-500/25',
  Medium: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25',
  Low: 'text-slate-400 bg-white/[0.04] border-white/10'
};

const formatCurrency = (amount: number): string =>
  `$${amount.toLocaleString('en-US')}`;

export const OpslyApp: React.FC<OpslyAppProps> = ({ onNavigate, onOpenAuth }) => {
  // Cinematic splash overlay plays only on client mount; full DOM always renders underneath for SSR/SEO
  const [showIntro, setShowIntro] = useState<boolean>(false);
  const introPlayedRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || introPlayedRef.current) return;
    introPlayedRef.current = true;
    const prefersReduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      setShowIntro(true);
    }
  }, []);

  const handleDismissIntro = useCallback(() => {
    setShowIntro(false);
  }, []);

  const handleAuth = useCallback(
    (mode: 'signin' | 'signup') => {
      if (onOpenAuth) {
        onOpenAuth(mode);
        return;
      }
      onNavigate(mode === 'signin' ? '/login' : '/signup');
    },
    [onNavigate, onOpenAuth]
  );

  const handleBackToAgency = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      onNavigate('/');
    },
    [onNavigate]
  );

  const scrollToSection = useCallback((href: string) => {
    if (typeof document === 'undefined') return;
    const id = href.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Chrome UI state
  const [bannerVisible, setBannerVisible] = useState<boolean>(true);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [sandboxSidebarOpen, setSandboxSidebarOpen] = useState<boolean>(false);
  const [activeModule, setActiveModule] = useState<OpslyModuleId>('portals');
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);

  // Module: LinkedIn Sync Sandbox Preview state (local sample data only)
  const [sandboxLinkedIn, setSandboxLinkedIn] = useState<OpslyLinkedInSampleProspect[]>(
    INITIAL_OPSLY_LINKEDIN_PROSPECTS
  );
  const [copiedLiId, setCopiedLiId] = useState<string | null>(null);

  // Toast feedback inside sandbox
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (typeof window === 'undefined') return;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const handleSandboxLinkedInStatus = useCallback(
    (id: string, nextStatus: OpslyLinkedInSampleStatus) => {
      setSandboxLinkedIn((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: nextStatus,
                nextFollowUp:
                  nextStatus === 'Connect Sent'
                    ? 'Auto-scheduled: +3d & +7d follow-ups'
                    : nextStatus === 'Connected'
                      ? 'Ready for DM draft'
                      : nextStatus === 'Replied' || nextStatus === 'Call Booked'
                        ? 'Handed off to Deals / Email'
                        : undefined
              }
            : item
        )
      );
      showToast(`Sandbox preview updated: ${nextStatus}`);
    },
    [showToast]
  );

  const handleSandboxCopyLinkedIn = useCallback(
    async (item: OpslyLinkedInSampleProspect) => {
      try {
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(item.note);
        }
        setCopiedLiId(item.id);
        setTimeout(() => setCopiedLiId((prev) => (prev === item.id ? null : prev)), 2000);
      } catch {
        // Fallback toast only
      }
      showToast(`Copied sample note for ${item.name}`);
    },
    [showToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Module 1: Client Portals state
  const [workspaces, setWorkspaces] = useState<OpslyTenantWorkspace[]>(
    INITIAL_OPSLY_WORKSPACES
  );
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    INITIAL_OPSLY_WORKSPACES[0].id
  );
  const [showAddDeliverable, setShowAddDeliverable] = useState<boolean>(false);
  const [newDelName, setNewDelName] = useState<string>('');
  const [newDelOwner, setNewDelOwner] = useState<OpslyDeptName>('Engineering');
  const [newDelArtifact, setNewDelArtifact] = useState<string>('');
  const [newDelPriority, setNewDelPriority] = useState<OpslyPriority>('Medium');
  const [newDelDue, setNewDelDue] = useState<string>('Jan 12');

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0],
    [workspaces, activeWorkspaceId]
  );

  const deliveredCount = useMemo(
    () =>
      activeWorkspace.deliverables.filter((d) => d.status === 'Delivered').length,
    [activeWorkspace]
  );
  const completionPct = activeWorkspace.deliverables.length
    ? Math.round((deliveredCount / activeWorkspace.deliverables.length) * 100)
    : 0;

  const handleCycleDeliverableStatus = useCallback(
    (delId: string) => {
      let nextLabel = '';
      let targetName = '';
      setWorkspaces((prev) =>
        prev.map((ws) => {
          if (ws.id !== activeWorkspace.id) return ws;
          const nextDeliverables = ws.deliverables.map((d) => {
            if (d.id !== delId) return d;
            const nextStatus = STATUS_CYCLE[d.status];
            nextLabel = nextStatus;
            targetName = d.name;
            return { ...d, status: nextStatus };
          });
          const event = {
            id: `act-${Date.now()}`,
            actor: 'Sandbox Operator',
            action: `moved to ${nextLabel}:`,
            target: targetName,
            time: 'Just now'
          };
          return {
            ...ws,
            deliverables: nextDeliverables,
            activity: [event, ...ws.activity].slice(0, 8)
          };
        })
      );
      if (targetName) {
        showToast(`${targetName} → ${nextLabel}`);
      }
    },
    [activeWorkspace.id, showToast]
  );

  const handleAddDeliverable = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = newDelName.trim();
      if (!trimmed) return;
      const newItem = {
        id: `del-${Date.now()}`,
        name: trimmed,
        owner: newDelOwner,
        artifact: newDelArtifact.trim() || 'Spec draft',
        artifactUrl: '#live-demo',
        priority: newDelPriority,
        due: newDelDue.trim() || 'Jan 15',
        status: 'Scheduled' as OpslyDeliverableStatus
      };
      setWorkspaces((prev) =>
        prev.map((ws) => {
          if (ws.id !== activeWorkspace.id) return ws;
          const event = {
            id: `act-${Date.now()}`,
            actor: newDelOwner,
            action: 'added deliverable:',
            target: trimmed,
            time: 'Just now'
          };
          return {
            ...ws,
            deliverables: [newItem, ...ws.deliverables],
            activity: [event, ...ws.activity].slice(0, 8)
          };
        })
      );
      setNewDelName('');
      setNewDelArtifact('');
      setShowAddDeliverable(false);
      showToast(`Added "${trimmed}" to ${activeWorkspace.name}`);
    },
    [activeWorkspace.id, activeWorkspace.name, newDelArtifact, newDelDue, newDelName, newDelOwner, newDelPriority, showToast]
  );

  // Module 2: Connected Email Hub state
  const [emails, setEmails] = useState<OpslyEmailMessage[]>(INITIAL_OPSLY_EMAILS);
  const [emailFolder, setEmailFolder] = useState<'All' | 'Replies' | 'Needs Review' | 'Sent'>('All');
  const [emailSearch, setEmailSearch] = useState<string>('');
  const [selectedEmailId, setSelectedEmailId] = useState<string>(INITIAL_OPSLY_EMAILS[0].id);
  const [mailTransport, setMailTransport] = useState<'Resend API' | 'Custom SMTP'>('Resend API');
  const [replyDraft, setReplyDraft] = useState<string>('');

  const filteredEmails = useMemo(() => {
    const q = emailSearch.trim().toLowerCase();
    return emails.filter((msg) => {
      if (emailFolder !== 'All' && msg.folder !== emailFolder) return false;
      if (!q) return true;
      return (
        msg.sender.toLowerCase().includes(q) ||
        msg.company.toLowerCase().includes(q) ||
        msg.subject.toLowerCase().includes(q) ||
        msg.snippet.toLowerCase().includes(q)
      );
    });
  }, [emails, emailFolder, emailSearch]);

  const selectedEmail = useMemo(
    () =>
      filteredEmails.find((m) => m.id === selectedEmailId) ??
      emails.find((m) => m.id === selectedEmailId) ??
      filteredEmails[0] ??
      emails[0],
    [emails, filteredEmails, selectedEmailId]
  );

  const handleSelectEmail = useCallback((id: string) => {
    setSelectedEmailId(id);
    setEmails((prev) =>
      prev.map((m) => (m.id === id ? { ...m, unread: false } : m))
    );
  }, []);

  const handleSendReply = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = replyDraft.trim();
      if (!text || !selectedEmail) return;
      const replyEntry = {
        id: `rep-${Date.now()}`,
        author: `You (via ${mailTransport})`,
        text,
        time: 'Just now'
      };
      setEmails((prev) =>
        prev.map((m) =>
          m.id === selectedEmail.id
            ? { ...m, unread: false, replies: [...m.replies, replyEntry] }
            : m
        )
      );
      setReplyDraft('');
      showToast(`Simulated reply queued via ${mailTransport}`);
    },
    [mailTransport, replyDraft, selectedEmail, showToast]
  );

  // Module 3: Department RBAC state
  const [rbac, setRbac] = useState<Record<OpslyDeptName, Record<OpslyPermAction, boolean>>>(
    INITIAL_OPSLY_RBAC
  );

  const handleTogglePerm = useCallback(
    (dept: OpslyDeptName, action: OpslyPermAction) => {
      setRbac((prev) => {
        const nextVal = !prev[dept][action];
        showToast(`${dept} · ${action} ${nextVal ? 'granted' : 'revoked'}`);
        return {
          ...prev,
          [dept]: {
            ...prev[dept],
            [action]: nextVal
          }
        };
      });
    },
    [showToast]
  );

  // Module 4: Deal Pipeline state
  const [deals, setDeals] = useState<OpslyDeal[]>(INITIAL_OPSLY_DEALS);
  const [showAddDeal, setShowAddDeal] = useState<boolean>(false);
  const [newDealTitle, setNewDealTitle] = useState<string>('');
  const [newDealClient, setNewDealClient] = useState<string>('');
  const [newDealTrack, setNewDealTrack] = useState<string>('Web & SaaS');
  const [newDealValue, setNewDealValue] = useState<string>('12000');
  const [newDealStage, setNewDealStage] = useState<OpslyDealStage>('Discovery');

  const openPipelineValue = useMemo(
    () =>
      deals
        .filter((d) => d.stage !== 'Closed Won')
        .reduce((sum, d) => sum + d.value, 0),
    [deals]
  );

  const handleMoveDeal = useCallback(
    (dealId: string, dir: -1 | 1) => {
      setDeals((prev) =>
        prev.map((d) => {
          if (d.id !== dealId) return d;
          const idx = OPSLY_DEAL_STAGES.indexOf(d.stage);
          const nextIdx = idx + dir;
          if (nextIdx < 0 || nextIdx >= OPSLY_DEAL_STAGES.length) return d;
          const nextStage = OPSLY_DEAL_STAGES[nextIdx];
          showToast(`Moved "${d.title}" to ${nextStage}`);
          return { ...d, stage: nextStage };
        })
      );
    },
    [showToast]
  );

  const handleAddDeal = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const title = newDealTitle.trim();
      const client = newDealClient.trim();
      const numericVal = Math.max(0, Number(newDealValue) || 0);
      if (!title || !client) return;
      const deal: OpslyDeal = {
        id: `deal-${Date.now()}`,
        title,
        client,
        track: newDealTrack,
        value: numericVal,
        stage: newDealStage
      };
      setDeals((prev) => [deal, ...prev]);
      setNewDealTitle('');
      setNewDealClient('');
      setNewDealValue('12000');
      setShowAddDeal(false);
      showToast(`Added "${title}" (${formatCurrency(numericVal)})`);
    },
    [newDealClient, newDealStage, newDealTitle, newDealTrack, newDealValue, showToast]
  );

  // Module 5: Outbound Sequences state
  const [sequenceSteps, setSequenceSteps] = useState<OpslySequenceStep[]>(
    INITIAL_OPSLY_SEQUENCE_STEPS
  );
  const [showAddStep, setShowAddStep] = useState<boolean>(false);
  const [newStepTitle, setNewStepTitle] = useState<string>('');
  const [newStepDelay, setNewStepDelay] = useState<string>('+4 business days');
  const [newStepChannel, setNewStepChannel] = useState<'Resend API' | 'Custom SMTP' | 'Webhook'>('Resend API');
  const [newStepSubject, setNewStepSubject] = useState<string>('');

  const handleToggleStep = useCallback(
    (id: string) => {
      setSequenceSteps((prev) =>
        prev.map((step) => {
          if (step.id !== id) return step;
          const next = !step.enabled;
          showToast(`Step ${step.order} (${step.title}) ${next ? 'resumed' : 'paused'}`);
          return { ...step, enabled: next };
        })
      );
    },
    [showToast]
  );

  const handleAddSequenceStep = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const title = newStepTitle.trim();
      if (!title) return;
      const step: OpslySequenceStep = {
        id: `seq-${Date.now()}`,
        order: sequenceSteps.length + 1,
        title,
        delay: newStepDelay.trim() || '+3 business days',
        channel: newStepChannel,
        subject: newStepSubject.trim() || `Follow-up note for {{company}}`,
        openRate: '—',
        replyRate: '—',
        enabled: true
      };
      setSequenceSteps((prev) => [...prev, step]);
      setNewStepTitle('');
      setNewStepSubject('');
      setShowAddStep(false);
      showToast(`Appended Step ${step.order}: ${title}`);
    },
    [newStepChannel, newStepDelay, newStepSubject, newStepTitle, sequenceSteps.length, showToast]
  );

  // Module 6: API Key Vault state
  const [vaultKeys, setVaultKeys] = useState<OpslyVaultKey[]>(INITIAL_OPSLY_VAULT_KEYS);
  const [revealedKeyIds, setRevealedKeyIds] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [showAddVaultKey, setShowAddVaultKey] = useState<boolean>(false);
  const [newKeyProvider, setNewKeyProvider] = useState<string>('');
  const [newKeyScope, setNewKeyScope] = useState<string>('');
  const [newKeyEnv, setNewKeyEnv] = useState<'Production' | 'Sandbox'>('Production');

  const activeVaultCount = useMemo(
    () => vaultKeys.filter((k) => k.status === 'Active').length,
    [vaultKeys]
  );

  const handleToggleReveal = useCallback((id: string) => {
    setRevealedKeyIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleCopyKey = useCallback(
    async (keyItem: OpslyVaultKey) => {
      const sampleVal = `${keyItem.provider.toLowerCase()}_sandbox_${keyItem.id.slice(-4)}_demo`;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(sampleVal);
        }
      } catch {
        // Ignore clipboard errors in restricted frames
      }
      setCopiedKeyId(keyItem.id);
      showToast(`Copied sandbox preview key for ${keyItem.provider}`);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setCopiedKeyId(null), 1800);
      }
    },
    [showToast]
  );

  const handleRotateKey = useCallback(
    (id: string) => {
      setVaultKeys((prev) =>
        prev.map((k) => {
          if (k.id !== id) return k;
          const suffix = Math.random().toString(36).slice(2, 6);
          showToast(`Rotated ${k.provider} sandbox key`);
          return {
            ...k,
            maskedValue: `${k.provider.slice(0, 2).toLowerCase()}_••••••••••••••_${suffix}`,
            lastRotated: 'Just now',
            lastUsed: 'Just now',
            status: 'Active'
          };
        })
      );
    },
    [showToast]
  );

  const handleAddVaultKey = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const provider = newKeyProvider.trim();
      if (!provider) return;
      const prefix = provider.slice(0, 2).toLowerCase();
      const entry: OpslyVaultKey = {
        id: `key-${Date.now()}`,
        provider,
        scope: newKeyScope.trim() || 'Tenant Integration Credential',
        environment: newKeyEnv,
        maskedValue: `${prefix}_••••••••••••••••••••_${newKeyEnv === 'Production' ? 'live' : 'dev'}`,
        lastUsed: 'Never',
        lastRotated: 'Just now',
        status: 'Active'
      };
      setVaultKeys((prev) => [entry, ...prev]);
      setNewKeyProvider('');
      setNewKeyScope('');
      setShowAddVaultKey(false);
      showToast(`Registered BYOK provider: ${provider}`);
    },
    [newKeyEnv, newKeyProvider, newKeyScope, showToast]
  );

  const activeModuleMeta = useMemo(
    () => OPSLY_MODULES.find((m) => m.id === activeModule) ?? OPSLY_MODULES[0],
    [activeModule]
  );

  const unreadCount = useMemo(
    () => emails.filter((m) => m.unread).length,
    [emails]
  );

  return (
    <div className="min-h-screen w-full bg-[#0B0F17] text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
      {/* 1. Dismissible Sandbox Disclosure Banner */}
      {bannerVisible && (
        <div className="relative z-40 w-full bg-cyan-500/10 border-b border-cyan-500/20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-cyan-100/95 min-w-0">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
              <span className="leading-snug">
                <strong className="font-semibold text-white">
                  Interactive Product Sandbox
                </strong>
                {' · '}
                Exploring sample workspace data. All edits stay local in your browser.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleAuth('signin')}
                className="text-slate-200 hover:text-white font-medium transition-colors whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleAuth('signup')}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-semibold transition-colors whitespace-nowrap"
              >
                <span>Create Free Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBannerVisible(false)}
                aria-label="Dismiss sandbox banner"
                className="p-1 text-slate-400 hover:text-white transition-colors rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Sticky Header */}
      <header className="sticky top-0 z-30 w-full bg-[#0B0F17]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#what-is-opsly"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#what-is-opsly');
            }}
            className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
            aria-label="Opsly Home"
          >
            <OpslyLogo variant="full" size="md" />
          </a>

          <nav
            aria-label="Opsly Navigation"
            className="hidden lg:flex items-center gap-6"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.href);
                }}
                className="text-sm text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleAuth('signin')}
              className="px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleAuth('signup')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#0B0F17] hover:bg-cyan-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span>Launch Live App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((open) => !open)}
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            className="lg:hidden p-2 rounded-lg border border-white/10 text-slate-200 hover:text-white hover:bg-white/5 transition-colors"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-white/[0.08] bg-[#0D111A]">
            <div className="px-4 py-4 space-y-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileNavOpen(false);
                    scrollToSection(item.href);
                  }}
                  className="block px-3 py-2.5 rounded-lg text-sm text-slate-200 hover:bg-white/5 hover:text-white transition-colors"
                >
                  {item.label}
                </a>
              ))}
              <div className="pt-3 mt-3 border-t border-white/[0.08] flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    handleAuth('signin');
                  }}
                  className="w-full px-4 py-2.5 rounded-lg border border-white/10 text-sm font-medium text-slate-100 hover:bg-white/5 transition-colors"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    handleAuth('signup');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white text-[#0B0F17] text-sm font-semibold hover:bg-cyan-100 transition-colors"
                >
                  <span>Launch Live App</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* 2. Hero Section: What is Opsly & Why It Matters */}
        <section
          id="what-is-opsly"
          className="relative overflow-hidden border-b border-white/[0.06]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(6,182,212,0.16),rgba(59,130,246,0.06)_45%,transparent_75%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_15%,#000_40%,transparent_100%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-16 sm:pt-20 sm:pb-20 text-center">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3 rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 blur-xl"
                />
                <div className="relative">
                  <OpslyLogo variant="mark" size="lg" />
                </div>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-cyan-200 mb-7">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              <span>Standalone Multi-Tenant Company Operations OS</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08] max-w-4xl mx-auto">
              Stop juggling 6 SaaS tools. Run your entire company inside Opsly.
            </h1>

            <p className="mt-6 text-base sm:text-lg text-slate-300/90 leading-relaxed max-w-2xl mx-auto">
              An isolated operating system uniting Client Portals, Connected Email,
              Department RBAC, Deal Pipelines, Outbound Sequences, and BYOK API Vaults
              inside one calm, fast workspace built for agencies and B2B teams.
            </p>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => handleAuth('signup')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0B0F17] hover:bg-cyan-100 text-sm font-semibold transition-colors shadow-[0_0_24px_rgba(34,211,238,0.18)]"
              >
                <span>Create Free Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#live-demo"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('#live-demo');
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/12 text-sm font-semibold text-white transition-colors"
              >
                <span>Explore Interactive Sandbox</span>
                <ArrowDown className="w-4 h-4 text-cyan-300" />
              </a>
            </div>

            {/* Replaced Stack Comparison Strip */}
            <div className="mt-14 pt-8 border-t border-white/[0.08]">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-5">
                Replaces fragmented stacks
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 max-w-4xl mx-auto">
                {REPLACED_STACK_ITEMS.map(({ label, icon: Icon }) => (
                  <div
                    key={label}
                    className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0D111A]/80 border border-white/[0.08] text-xs font-medium text-slate-300"
                  >
                    <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="whitespace-nowrap">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Benefits Section */}
        <section
          id="why-opsly"
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
        >
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-cyan-400 mb-3">
              Why Opsly
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Why Agencies &amp; B2B Teams Switch to Opsly
            </h2>
            <p className="mt-3 text-slate-400 text-base leading-relaxed">
              Every module is engineered around strict client separation, owned email
              infrastructure, and transparent permission boundaries.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {OPSLY_BENEFITS.map((benefit) => {
              const Icon = BENEFIT_ICONS[benefit.id] ?? Shield;
              return (
                <div
                  key={benefit.id}
                  className="group p-6 sm:p-7 rounded-2xl bg-[#0D111A]/75 backdrop-blur-sm border border-white/[0.08] hover:border-cyan-500/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-300 mb-5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white mb-2">
                    {benefit.title}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {benefit.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. How It Works Timeline */}
        <section
          id="how-it-works"
          className="relative border-y border-white/[0.06] bg-[#090D14]/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
            <div className="max-w-2xl mb-14">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-cyan-400 mb-3">
                How It Works
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                From blank tenant to full operations in four steps
              </h2>
            </div>

            <div className="relative">
              {/* Horizontal connecting glow line on desktop */}
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-7 left-10 right-10 h-px bg-gradient-to-r from-cyan-500/15 via-cyan-400/50 to-blue-500/15"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {OPSLY_HOW_IT_WORKS.map((item) => (
                  <div
                    key={item.step}
                    className="relative p-6 rounded-2xl bg-[#0D111A] border border-white/[0.08]"
                  >
                    <div className="inline-flex items-center justify-center w-12 h-8 rounded-lg bg-[#0B0F17] border border-cyan-500/30 font-mono text-xs font-semibold text-cyan-300 tabular-nums mb-5">
                      {item.step}
                    </div>
                    <h3 className="font-display text-base font-semibold text-white mb-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Deep Interactive Sandbox */}
        <section
          id="live-demo"
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-cyan-400 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Interactive Workspace Sandbox</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Try the Opsly OS before creating your tenant
              </h2>
              <p className="mt-3 text-slate-400 text-sm sm:text-base leading-relaxed">
                Switch between two isolated client workspaces, edit deliverables, send
                simulated email replies, update RBAC rules, move pipeline deals, manage
                sequences, and rotate vault keys—all locally in your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAuth('signup')}
              className="self-start lg:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>Create Real Workspace</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* Framed Desktop Application Window */}
          <div className="relative bg-[#0D111A] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
            {/* Window Top Title Bar */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#090D14] border-b border-white/[0.08]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSandboxSidebarOpen((prev) => !prev)}
                  aria-label="Toggle workspace navigation"
                  aria-expanded={sandboxSidebarOpen}
                  className="lg:hidden p-1.5 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:bg-white/5"
                >
                  {sandboxSidebarOpen ? (
                    <X className="w-4 h-4" />
                  ) : (
                    <Menu className="w-4 h-4" />
                  )}
                </button>
                <div className="hidden sm:flex items-center gap-1.5 shrink-0" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                  <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                  <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                </div>
                <OpslyLogo variant="mark" size="sm" />
                <span className="text-xs font-mono text-slate-400 truncate">
                  opsly.app / tenant / {activeWorkspace.domain}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/20 text-[11px] font-medium text-cyan-200">
                  <Lock className="w-3 h-3" />
                  <span>Local Sandbox Mode</span>
                </span>
                {toastMsg && (
                  <span
                    role="status"
                    aria-live="polite"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-medium text-emerald-200"
                  >
                    <Check className="w-3 h-3" />
                    <span className="max-w-[200px] truncate">{toastMsg}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex min-h-[640px] relative">
              {/* Collapsible Left Sidebar (Closed by default on mobile) */}
              <aside
                className={`${
                  sandboxSidebarOpen ? 'flex' : 'hidden'
                } lg:flex flex-col w-64 shrink-0 border-r border-white/[0.08] bg-[#0A0E16] absolute lg:static inset-y-0 left-0 z-20`}
              >
                {/* Tenant Switcher */}
                <div className="p-3.5 border-b border-white/[0.08]">
                  <label
                    htmlFor="opsly-tenant-select"
                    className="block text-[10px] font-mono uppercase tracking-[0.16em] text-slate-500 mb-1.5"
                  >
                    Active Tenant
                  </label>
                  <div className="relative">
                    <select
                      id="opsly-tenant-select"
                      value={activeWorkspaceId}
                      onChange={(e) => {
                        setActiveWorkspaceId(e.target.value);
                        const next = workspaces.find((w) => w.id === e.target.value);
                        if (next) showToast(`Switched tenant to ${next.name}`);
                      }}
                      className="w-full appearance-none rounded-lg bg-[#111722] border border-white/10 px-3 py-2 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
                    >
                      {workspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          {ws.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400 leading-snug">
                    {activeWorkspace.isolation}
                  </p>
                </div>

                {/* Module Nav */}
                <nav aria-label="Sandbox modules" className="flex-1 p-2.5 space-y-1 overflow-y-auto">
                  {OPSLY_MODULES.map((mod) => {
                    const Icon = mod.icon;
                    const isActive = activeModule === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(mod.id);
                          setSandboxSidebarOpen(false);
                        }}
                        className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          isActive
                            ? 'bg-cyan-500/12 border border-cyan-500/30 text-white'
                            : 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isActive ? 'text-cyan-300' : 'text-slate-500'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">
                              {mod.label}
                            </span>
                            {mod.id === 'email' && unreadCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-[10px] font-mono text-cyan-200 tabular-nums">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">
                            {mod.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </nav>

                {/* Subtle Back to ALM Nexus Link */}
                <div className="p-3 border-t border-white/[0.08] space-y-2">
                  <button
                    type="button"
                    onClick={() => handleAuth('signup')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white text-[#0B0F17] hover:bg-cyan-100 text-xs font-semibold transition-colors"
                  >
                    <span>Launch Live App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href="/"
                    onClick={handleBackToAgency}
                    className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Back to ALM Nexus</span>
                  </a>
                </div>
              </aside>

              {/* Main Workspace Panel */}
              <div className="flex-1 min-w-0 flex flex-col">
                {/* Live KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/[0.08] divide-y lg:divide-y-0 divide-x divide-white/[0.08] bg-[#0B0F17]/60">
                  <div className="p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Active Portals
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                      {workspaces.length}
                      <span className="ml-2 text-xs font-normal text-emerald-300">
                        {completionPct}% done
                      </span>
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Open Pipeline Value
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                      {formatCurrency(openPipelineValue)}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Email Deliverability
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-emerald-300 tabular-nums">
                      99.2%
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        DNS verified
                      </span>
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Active Vault Keys
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                      {activeVaultCount}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        / {vaultKeys.length} BYOK
                      </span>
                    </p>
                  </div>
                </div>

                {/* Module Header + 1-line Guidance Hint */}
                <div className="px-5 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-semibold text-white">
                        {activeModuleMeta.label}
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500">
                        · {activeWorkspace.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      {activeModuleMeta.hint}
                    </p>
                  </div>
                </div>

                {/* Dynamic Module Content */}
                <div className="flex-1 p-5 overflow-x-auto">
                  {/* MODULE 1: CLIENT PORTALS */}
                  {activeModule === 'portals' && (
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
                      <div className="xl:col-span-2 space-y-4">
                        {/* Completion Progress Bar */}
                        <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08]">
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-medium text-slate-200">
                              Deliverable Completion ({deliveredCount} of{' '}
                              {activeWorkspace.deliverables.length})
                            </span>
                            <span className="font-mono text-cyan-300 tabular-nums">
                              {completionPct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
                              style={{ width: `${completionPct}%` }}
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span>{activeWorkspace.membersCount} portal members scoped</span>
                            <button
                              type="button"
                              onClick={() => setShowAddDeliverable((s) => !s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 font-semibold transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Deliverable</span>
                            </button>
                          </div>
                        </div>

                        {showAddDeliverable && (
                          <form
                            onSubmit={handleAddDeliverable}
                            className="p-4 rounded-xl bg-[#111722] border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3"
                          >
                            <input
                              type="text"
                              required
                              placeholder="Deliverable name (e.g., API Rate Limiter)"
                              value={newDelName}
                              onChange={(e) => setNewDelName(e.target.value)}
                              className="sm:col-span-2 rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                            />
                            <select
                              value={newDelOwner}
                              onChange={(e) => setNewDelOwner(e.target.value as OpslyDeptName)}
                              className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                            >
                              {OPSLY_DEPTS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <select
                              value={newDelPriority}
                              onChange={(e) => setNewDelPriority(e.target.value as OpslyPriority)}
                              className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                            >
                              <option value="High">High Priority</option>
                              <option value="Medium">Medium Priority</option>
                              <option value="Low">Low Priority</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Artifact label (e.g., PR #204 · Ready)"
                              value={newDelArtifact}
                              onChange={(e) => setNewDelArtifact(e.target.value)}
                              className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                            />
                            <input
                              type="text"
                              placeholder="Due date (e.g., Jan 12)"
                              value={newDelDue}
                              onChange={(e) => setNewDelDue(e.target.value)}
                              className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                            />
                            <div className="sm:col-span-2 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowAddDeliverable(false)}
                                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-3.5 py-1.5 rounded-lg bg-cyan-400 text-[#0B0F17] text-xs font-semibold hover:bg-cyan-300"
                              >
                                Save Deliverable
                              </button>
                            </div>
                          </form>
                        )}

                        {/* Deliverables List */}
                        <div className="space-y-2.5">
                          {activeWorkspace.deliverables.map((del) => (
                            <div
                              key={del.id}
                              className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] hover:border-white/15 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-white">
                                    {del.name}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded border text-[10px] font-medium ${PRIORITY_STYLE[del.priority]}`}
                                  >
                                    {del.priority}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                                  <span className="px-2 py-0.5 rounded bg-white/[0.05] text-slate-300">
                                    {del.owner}
                                  </span>
                                  <a
                                    href={del.artifactUrl}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      showToast(`Artifact preview: ${del.artifact}`);
                                    }}
                                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                                  >
                                    <span>{del.artifact}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                    <Clock className="w-3 h-3 text-slate-500" />
                                    {del.due}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleCycleDeliverableStatus(del.id)}
                                title="Click to cycle status"
                                className={`self-start sm:self-center shrink-0 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${STATUS_STYLE[del.status]}`}
                              >
                                {del.status}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Right-hand Recent Client Activity Timeline */}
                      <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] flex flex-col">
                        <div className="flex items-center gap-2 text-xs font-semibold text-white mb-4">
                          <Activity className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Client Activity Timeline</span>
                        </div>
                        <ol className="space-y-4">
                          {activeWorkspace.activity.map((event, idx) => (
                            <li key={event.id} className="relative pl-5">
                              {idx < activeWorkspace.activity.length - 1 && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-[5px] top-3 bottom-[-16px] w-px bg-white/[0.08]"
                                />
                              )}
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full bg-[#0D111A] border border-cyan-400/70"
                              />
                              <p className="text-xs text-slate-300 leading-relaxed">
                                <strong className="font-semibold text-white">
                                  {event.actor}
                                </strong>{' '}
                                {event.action}{' '}
                                <span className="text-cyan-200">{event.target}</span>
                              </p>
                              <span className="text-[11px] font-mono text-slate-500">
                                {event.time}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}

                  {/* MODULE 2: CONNECTED EMAIL HUB */}
                  {activeModule === 'email' && (
                    <div className="space-y-4">
                      {/* Transport Bar & DNS Checks */}
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090D14] border border-white/[0.08]">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <span className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/25 text-emerald-300">
                            SPF ✓
                          </span>
                          <span className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/25 text-emerald-300">
                            DKIM ✓
                          </span>
                          <span className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/25 text-emerald-300">
                            DMARC ✓
                          </span>
                          <span className="text-slate-400 ml-1">
                            {activeWorkspace.domain}
                          </span>
                        </div>
                        <div className="inline-flex rounded-lg bg-[#111722] border border-white/10 p-0.5 text-xs">
                          {(['Resend API', 'Custom SMTP'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => {
                                setMailTransport(mode);
                                showToast(`Active transport switched to ${mode}`);
                              }}
                              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                                mailTransport === mode
                                  ? 'bg-cyan-500/20 text-cyan-200'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 2-Pane Email Client */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-white/[0.08] overflow-hidden bg-[#090D14]">
                        {/* Left Inbox List */}
                        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col">
                          <div className="p-3 space-y-2.5 border-b border-white/[0.08]">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={emailSearch}
                                onChange={(e) => setEmailSearch(e.target.value)}
                                placeholder="Search threads, sender, company…"
                                className="w-full rounded-lg bg-[#111722] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                              />
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {(['All', 'Replies', 'Needs Review', 'Sent'] as const).map(
                                (folder) => (
                                  <button
                                    key={folder}
                                    type="button"
                                    onClick={() => setEmailFolder(folder)}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                      emailFolder === folder
                                        ? 'bg-white/10 text-white'
                                        : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    {folder}
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          <div className="divide-y divide-white/[0.06] max-h-[380px] overflow-y-auto">
                            {filteredEmails.length === 0 ? (
                              <p className="p-5 text-xs text-slate-500 text-center">
                                No threads match your filter.
                              </p>
                            ) : (
                              filteredEmails.map((msg) => {
                                const isSelected = selectedEmail?.id === msg.id;
                                return (
                                  <button
                                    key={msg.id}
                                    type="button"
                                    onClick={() => handleSelectEmail(msg.id)}
                                    className={`w-full text-left p-3.5 transition-colors ${
                                      isSelected
                                        ? 'bg-cyan-500/10'
                                        : 'hover:bg-white/[0.03]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                                        {msg.unread && (
                                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                                        )}
                                        <span className="truncate">{msg.sender}</span>
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                        {msg.time}
                                      </span>
                                    </div>
                                    <p className="text-xs font-medium text-slate-200 truncate">
                                      {msg.subject}
                                    </p>
                                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                      {msg.snippet}
                                    </p>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Right Thread Reader + Reply */}
                        <div className="lg:col-span-7 flex flex-col justify-between p-4 sm:p-5">
                          {selectedEmail && (
                            <>
                              <div className="space-y-4">
                                <div className="border-b border-white/[0.08] pb-3">
                                  <h4 className="font-display text-sm sm:text-base font-semibold text-white">
                                    {selectedEmail.subject}
                                  </h4>
                                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                                    <span>
                                      <strong className="text-slate-200">
                                        {selectedEmail.sender}
                                      </strong>{' '}
                                      &lt;{selectedEmail.senderEmail}&gt;
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-white/[0.05] text-[10px] text-slate-300">
                                      {selectedEmail.folder}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                                  {selectedEmail.body}
                                </div>

                                {selectedEmail.replies.length > 0 && (
                                  <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
                                    {selectedEmail.replies.map((rep) => (
                                      <div
                                        key={rep.id}
                                        className="p-3 rounded-lg bg-cyan-500/8 border border-cyan-500/20"
                                      >
                                        <div className="flex items-center justify-between text-[11px] mb-1">
                                          <span className="font-semibold text-cyan-200">
                                            {rep.author}
                                          </span>
                                          <span className="font-mono text-slate-500">
                                            {rep.time}
                                          </span>
                                        </div>
                                        <p className="text-xs text-slate-200 leading-relaxed">
                                          {rep.text}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <form
                                onSubmit={handleSendReply}
                                className="mt-5 pt-3 border-t border-white/[0.08] space-y-2.5"
                              >
                                <textarea
                                  rows={2}
                                  value={replyDraft}
                                  onChange={(e) => setReplyDraft(e.target.value)}
                                  placeholder={`Write a simulated reply via ${mailTransport}…`}
                                  className="w-full rounded-lg bg-[#111722] border border-white/10 p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-500">
                                    Simulated locally · no external email sent
                                  </span>
                                  <button
                                    type="submit"
                                    disabled={!replyDraft.trim()}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 disabled:hover:bg-cyan-400 text-[#0B0F17] text-xs font-semibold transition-colors"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>Send Reply</span>
                                  </button>
                                </div>
                              </form>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* MODULE 3: DEPARTMENT RBAC */}
                  {activeModule === 'rbac' && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#090D14] overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/[0.08] bg-[#0B0F17]/80">
                            <th className="py-3.5 px-4 text-xs font-mono uppercase tracking-wider text-slate-400">
                              Department
                            </th>
                            {OPSLY_PERM_ACTIONS.map((action) => (
                              <th
                                key={action}
                                className="py-3.5 px-4 text-center text-xs font-mono uppercase tracking-wider text-slate-400"
                              >
                                {action}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {OPSLY_DEPTS.map((dept) => (
                            <tr
                              key={dept}
                              className="hover:bg-white/[0.02] transition-colors"
                            >
                              <td className="py-4 px-4">
                                <div className="text-sm font-semibold text-white">
                                  {dept}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Scoped to {activeWorkspace.name}
                                </div>
                              </td>
                              {OPSLY_PERM_ACTIONS.map((action) => {
                                const enabled = rbac[dept][action];
                                return (
                                  <td key={action} className="py-4 px-4 text-center">
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={enabled}
                                      aria-label={`${dept} ${action} permission`}
                                      onClick={() => handleTogglePerm(dept, action)}
                                      className={`inline-flex items-center justify-center gap-1.5 w-24 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                        enabled
                                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                                          : 'bg-white/[0.03] border-white/10 text-slate-500 hover:text-slate-300 hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      {enabled ? (
                                        <>
                                          <Check className="w-3.5 h-3.5" />
                                          <span>Allowed</span>
                                        </>
                                      ) : (
                                        <span>Restricted</span>
                                      )}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* MODULE 4: DEAL PIPELINE */}
                  {activeModule === 'pipeline' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-400">
                          {deals.length} active opportunities · Closed Won:{' '}
                          <span className="font-mono text-emerald-300 tabular-nums">
                            {formatCurrency(
                              deals
                                .filter((d) => d.stage === 'Closed Won')
                                .reduce((s, d) => s + d.value, 0)
                            )}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAddDeal((s) => !s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Deal</span>
                        </button>
                      </div>

                      {showAddDeal && (
                        <form
                          onSubmit={handleAddDeal}
                          className="p-4 rounded-xl bg-[#111722] border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Deal title"
                            value={newDealTitle}
                            onChange={(e) => setNewDealTitle(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="text"
                            required
                            placeholder="Client company"
                            value={newDealClient}
                            onChange={(e) => setNewDealClient(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="number"
                            min={0}
                            step={100}
                            placeholder="Value USD"
                            value={newDealValue}
                            onChange={(e) => setNewDealValue(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <select
                            value={newDealStage}
                            onChange={(e) => setNewDealStage(e.target.value as OpslyDealStage)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                          >
                            {OPSLY_DEAL_STAGES.map((stage) => (
                              <option key={stage} value={stage}>
                                {stage}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={newDealTrack}
                              onChange={(e) => setNewDealTrack(e.target.value)}
                              aria-label="Service track"
                              placeholder="Track"
                              className="w-full min-w-0 rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                            />
                            <button
                              type="submit"
                              className="shrink-0 px-3.5 py-2 rounded-lg bg-cyan-400 text-[#0B0F17] text-xs font-semibold hover:bg-cyan-300"
                            >
                              Add
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                        {OPSLY_DEAL_STAGES.map((stage, stageIdx) => {
                          const columnDeals = deals.filter((d) => d.stage === stage);
                          const columnTotal = columnDeals.reduce((sum, d) => sum + d.value, 0);
                          return (
                            <div
                              key={stage}
                              className="flex flex-col rounded-xl bg-[#090D14] border border-white/[0.08] p-3"
                            >
                              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/[0.06]">
                                <span className="text-xs font-semibold text-white">
                                  {stage}
                                </span>
                                <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
                                  {formatCurrency(columnTotal)}
                                </span>
                              </div>
                              <div className="space-y-2.5 flex-1">
                                {columnDeals.length === 0 ? (
                                  <p className="text-[11px] text-slate-500 py-4 text-center">
                                    No deals in stage
                                  </p>
                                ) : (
                                  columnDeals.map((deal) => (
                                    <div
                                      key={deal.id}
                                      className="p-3 rounded-lg bg-[#111722] border border-white/[0.08] space-y-2"
                                    >
                                      <div>
                                        <p className="text-xs font-semibold text-white leading-snug">
                                          {deal.title}
                                        </p>
                                        <p className="text-[11px] text-slate-400 mt-0.5">
                                          {deal.client}
                                        </p>
                                      </div>
                                      <div className="flex items-center justify-between text-[11px]">
                                        <span className="px-2 py-0.5 rounded bg-white/[0.05] text-slate-300">
                                          {deal.track}
                                        </span>
                                        <span className="font-mono font-semibold text-white tabular-nums">
                                          {formatCurrency(deal.value)}
                                        </span>
                                      </div>
                                      <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-white/[0.06]">
                                        <button
                                          type="button"
                                          disabled={stageIdx === 0}
                                          onClick={() => handleMoveDeal(deal.id, -1)}
                                          aria-label={`Move ${deal.title} left`}
                                          className="p-1 rounded border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-25"
                                        >
                                          <ArrowLeft className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={stageIdx === OPSLY_DEAL_STAGES.length - 1}
                                          onClick={() => handleMoveDeal(deal.id, 1)}
                                          aria-label={`Move ${deal.title} right`}
                                          className="p-1 rounded border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-25"
                                        >
                                          <ArrowRight className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* MODULE 5: OUTBOUND SEQUENCES */}
                  {activeModule === 'sequences' && (
                    <div className="space-y-4 max-w-3xl">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          {sequenceSteps.filter((s) => s.enabled).length} of{' '}
                          {sequenceSteps.length} steps active · Sender:{' '}
                          <span className="font-mono text-slate-300">
                            outreach@{activeWorkspace.domain}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddStep((s) => !s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Step</span>
                        </button>
                      </div>

                      {showAddStep && (
                        <form
                          onSubmit={handleAddSequenceStep}
                          className="p-4 rounded-xl bg-[#111722] border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Step title (e.g., Break-Up Note)"
                            value={newStepTitle}
                            onChange={(e) => setNewStepTitle(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="text"
                            placeholder="Delay (e.g., +4 business days)"
                            value={newStepDelay}
                            onChange={(e) => setNewStepDelay(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="text"
                            placeholder="Subject template"
                            value={newStepSubject}
                            onChange={(e) => setNewStepSubject(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <select
                            value={newStepChannel}
                            onChange={(e) =>
                              setNewStepChannel(
                                e.target.value as 'Resend API' | 'Custom SMTP' | 'Webhook'
                              )
                            }
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                          >
                            <option value="Resend API">Resend API</option>
                            <option value="Custom SMTP">Custom SMTP</option>
                            <option value="Webhook">Webhook</option>
                          </select>
                          <div className="sm:col-span-2 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAddStep(false)}
                              className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 rounded-lg bg-cyan-400 text-[#0B0F17] text-xs font-semibold hover:bg-cyan-300"
                            >
                              Append Step
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="space-y-0">
                        {sequenceSteps.map((step, idx) => (
                          <div key={step.id} className="relative pl-10 pb-4 last:pb-0">
                            {idx < sequenceSteps.length - 1 && (
                              <span
                                aria-hidden="true"
                                className="absolute left-[13px] top-7 bottom-0 w-px bg-gradient-to-b from-cyan-400/50 to-white/10"
                              />
                            )}
                            <span
                              aria-hidden="true"
                              className={`absolute left-0 top-1.5 w-7 h-7 rounded-full border flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums ${
                                step.enabled
                                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                                  : 'bg-[#090D14] border-white/15 text-slate-500'
                              }`}
                            >
                              {step.order}
                            </span>

                            <div className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-white">
                                    Step {step.order}: {step.title}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white/[0.05] text-[10px] font-mono text-slate-300">
                                    {step.delay}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-[10px] text-blue-200">
                                    {step.channel}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400 truncate">
                                  {step.subject}
                                </p>
                                <div className="flex items-center gap-4 pt-1 text-[11px] font-mono tabular-nums">
                                  <span className="text-slate-400">
                                    Open Rate:{' '}
                                    <strong className="text-emerald-300">
                                      {step.openRate}
                                    </strong>
                                  </span>
                                  <span className="text-slate-400">
                                    Reply Rate:{' '}
                                    <strong className="text-cyan-300">
                                      {step.replyRate}
                                    </strong>
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleStep(step.id)}
                                className={`self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                  step.enabled
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                                    : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                {step.enabled ? (
                                  <>
                                    <Play className="w-3 h-3" />
                                    <span>Active</span>
                                  </>
                                ) : (
                                  <>
                                    <Pause className="w-3 h-3" />
                                    <span>Paused</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* MODULE 6: API KEY VAULT */}
                  {activeModule === 'vault' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          Tenant-scoped credentials for{' '}
                          <strong className="text-slate-200">{activeWorkspace.name}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddVaultKey((s) => !s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Register Provider</span>
                        </button>
                      </div>

                      {showAddVaultKey && (
                        <form
                          onSubmit={handleAddVaultKey}
                          className="p-4 rounded-xl bg-[#111722] border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-4 gap-3"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Provider (e.g., Anthropic)"
                            value={newKeyProvider}
                            onChange={(e) => setNewKeyProvider(e.target.value)}
                            className="rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="text"
                            placeholder="Scope description"
                            value={newKeyScope}
                            onChange={(e) => setNewKeyScope(e.target.value)}
                            className="sm:col-span-2 rounded-lg bg-[#090D14] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <div className="flex items-center gap-2">
                            <select
                              value={newKeyEnv}
                              onChange={(e) =>
                                setNewKeyEnv(e.target.value as 'Production' | 'Sandbox')
                              }
                              className="w-full rounded-lg bg-[#090D14] border border-white/10 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                            >
                              <option value="Production">Production</option>
                              <option value="Sandbox">Sandbox</option>
                            </select>
                            <button
                              type="submit"
                              className="shrink-0 px-3 py-2 rounded-lg bg-cyan-400 text-[#0B0F17] text-xs font-semibold hover:bg-cyan-300"
                            >
                              Add
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {vaultKeys.map((keyItem) => {
                          const revealed = Boolean(revealedKeyIds[keyItem.id]);
                          const displayVal = revealed
                            ? `${keyItem.provider.toLowerCase()}_sandbox_${keyItem.id.slice(-4)}_demo`
                            : keyItem.maskedValue;
                          return (
                            <div
                              key={keyItem.id}
                              className="p-4 rounded-xl bg-[#090D14] border border-white/[0.08] space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-display text-sm font-semibold text-white">
                                      {keyItem.provider}
                                    </h4>
                                    <span
                                      className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                                        keyItem.environment === 'Production'
                                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                                          : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                                      }`}
                                    >
                                      {keyItem.environment}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    {keyItem.scope}
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                    keyItem.status === 'Active'
                                      ? 'bg-cyan-500/10 text-cyan-300'
                                      : 'bg-rose-500/15 text-rose-300'
                                  }`}
                                >
                                  {keyItem.status}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#111722] border border-white/[0.08] font-mono text-xs text-slate-300">
                                <span className="truncate">{displayVal}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleReveal(keyItem.id)}
                                    aria-label={revealed ? 'Mask key' : 'Reveal key'}
                                    className="p-1 text-slate-400 hover:text-white rounded"
                                  >
                                    {revealed ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyKey(keyItem)}
                                    aria-label={`Copy ${keyItem.provider} key`}
                                    className="p-1 text-slate-400 hover:text-white rounded"
                                  >
                                    {copiedKeyId === keyItem.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRotateKey(keyItem.id)}
                                    aria-label={`Rotate ${keyItem.provider} key`}
                                    className="p-1 text-slate-400 hover:text-cyan-300 rounded"
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                                <span>Last used: {keyItem.lastUsed}</span>
                                <span>Rotated: {keyItem.lastRotated}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* MODULE 7: LINKEDIN SYNC (SANDBOX PREVIEW) */}
                  {activeModule === 'linkedin' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-semibold text-emerald-300">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>100% Compliant &middot; Human-in-the-Loop</span>
                          </span>
                          <span className="text-[11px] text-cyan-200/90 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-md">
                            Sandbox sample data · edits stay local
                          </span>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          Queue {sandboxLinkedIn.filter((p) => p.status !== 'New').length}/12
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl bg-[#111722] border border-white/[0.08]">
                          <div className="text-[11px] text-slate-400">Connected</div>
                          <div className="font-display text-xl font-bold text-white tabular-nums mt-0.5">
                            {sandboxLinkedIn.filter((p) => ['Connected', 'Replied', 'Call Booked'].includes(p.status)).length}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#111722] border border-white/[0.08]">
                          <div className="text-[11px] text-slate-400">Replied</div>
                          <div className="font-display text-xl font-bold text-white tabular-nums mt-0.5">
                            {sandboxLinkedIn.filter((p) => ['Replied', 'Call Booked'].includes(p.status)).length}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#111722] border border-white/[0.08]">
                          <div className="text-[11px] text-slate-400">Calls Booked</div>
                          <div className="font-display text-xl font-bold text-white tabular-nums mt-0.5">
                            {sandboxLinkedIn.filter((p) => p.status === 'Call Booked').length}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {sandboxLinkedIn.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl bg-[#111722] border border-white/[0.08] space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-sm text-white">{item.name}</span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-cyan-200">
                                    {item.status}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400">
                                  {item.role} &middot; {item.company} &middot; {item.segment} &middot;{' '}
                                  <span className="font-mono tabular-nums text-slate-200">
                                    Fit {item.fitScore}/100
                                  </span>
                                </p>
                                <p className="text-xs text-cyan-300/90">Signal: {item.signal}</p>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleSandboxCopyLinkedIn(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-xs font-semibold text-white transition shrink-0 whitespace-nowrap"
                              >
                                {copiedLiId === item.id ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedLiId === item.id ? 'Copied Note' : 'Copy Sample Note'}</span>
                              </button>
                            </div>

                            <div className="text-xs text-slate-300 bg-[#0B0F17] border border-white/[0.06] rounded-lg px-3 py-2 leading-relaxed">
                              {item.note}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(['Connect Sent', 'Connected', 'Replied', 'Call Booked'] as OpslyLinkedInSampleStatus[]).map(
                                  (st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => handleSandboxLinkedInStatus(item.id, st)}
                                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition ${
                                        item.status === st
                                          ? 'bg-cyan-500/15 border-cyan-500/35 text-cyan-200'
                                          : 'border-white/10 text-slate-300 hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  )
                                )}
                              </div>
                              {item.nextFollowUp && (
                                <span className="text-[11px] font-mono text-emerald-300/90">
                                  {item.nextFollowUp}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Deep Architecture Section */}
        <section
          id="architecture"
          className="border-t border-white/[0.06] bg-[#090D14]/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-cyan-400 mb-3">
                Architecture
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Engineered for isolation, deliverability, and key control
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {ARCHITECTURE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.id}
                    className="p-6 rounded-2xl bg-[#0D111A] border border-white/[0.08] flex flex-col"
                  >
                    <div className="flex items-center justify-between gap-2 mb-5">
                      <span className="text-[11px] font-mono text-cyan-300">
                        {pillar.label}
                      </span>
                      <Icon className="w-4 h-4 text-slate-400" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white mb-2">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed mb-5">
                      {pillar.summary}
                    </p>
                    <ul className="mt-auto space-y-2.5 pt-4 border-t border-white/[0.06]">
                      {pillar.specs.map((spec) => (
                        <li
                          key={spec}
                          className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                          <span>{spec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Visible FAQ Section (matches FAQPage JSON-LD) */}
        <section
          id="faq"
          className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
        >
          <div className="text-center mb-12">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-cyan-400 mb-3">
              FAQ
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Frequently asked questions
            </h2>
          </div>

          <div className="space-y-3">
            {OPSLY_FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.question}
                  className="rounded-xl bg-[#0D111A] border border-white/[0.08] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="font-display text-sm sm:text-base font-semibold text-white">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-cyan-300' : ''
                      }`}
                    />
                  </button>
                  <div
                    className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                      isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="px-5 pb-5 text-sm text-slate-400 leading-relaxed">
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA Band */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
          <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 bg-[#0D111A] px-6 py-14 sm:px-12 sm:py-16 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_50%_0%,rgba(6,182,212,0.16),transparent_70%)]"
            />
            <div className="relative max-w-2xl mx-auto">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Ready to launch your real workspace?
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-300/90 leading-relaxed">
                Move beyond local sandbox data. Provision an isolated Opsly workspace,
                connect your sending domains, and invite your departments inside the live
                platform.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleAuth('signup')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0B0F17] hover:bg-cyan-100 text-sm font-semibold transition-colors"
                >
                  <span>Create Free Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleAuth('signin')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-sm font-semibold text-white transition-colors"
                >
                  <span>Sign In to Live App</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Standalone Footer */}
      <footer className="border-t border-white/[0.08] bg-[#090D14]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OpslyLogo variant="full" size="sm" />
            <span className="text-xs text-slate-500">
              Multi-Tenant Company Operations OS
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400">
            <a
              href="#what-is-opsly"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#what-is-opsly');
              }}
              className="hover:text-white transition-colors"
            >
              Overview
            </a>
            <a
              href="#live-demo"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#live-demo');
              }}
              className="hover:text-white transition-colors"
            >
              Sandbox
            </a>
            <a
              href="#architecture"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#architecture');
              }}
              className="hover:text-white transition-colors"
            >
              Architecture
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#faq');
              }}
              className="hover:text-white transition-colors"
            >
              FAQ
            </a>
            <a
              href="/"
              onClick={handleBackToAgency}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Back to ALM Nexus</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Non-blocking Client Splash Overlay */}
      <OpslyIntroOverlay visible={showIntro} onComplete={handleDismissIntro} />
    </div>
  );
};
