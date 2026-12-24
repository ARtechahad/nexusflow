import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Clock,
  Code2,
  Copy,
  Database,
  Headphones,
  Layers,
  ListTodo,
  Palette,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildAuthHeaders } from '../lib/api';
import { Department, DepartmentModuleKey } from '../types';
import {
  DEPARTMENT_MODULE_DEFINITIONS,
  DEFAULT_DEPARTMENT_MODULES,
  getDepartmentAllowedModules
} from '../utils/departmentAccess';

interface OverviewMemberSummary {
  userId: string;
  name: string;
  email: string;
  role: string;
  designation: string;
  departmentIds: string[];
  availabilityStatus: string;
}

interface OverviewActivityItem {
  id: string;
  type: string;
  title: string;
  description: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

interface OverviewResponse {
  success: boolean;
  company: {
    id: string;
    name: string;
    industry: string;
    companySize: string;
    settings?: {
      enableEmailOutreach?: boolean;
      enableClientInbox?: boolean;
      enableFinancials?: boolean;
      enableDealsPipeline?: boolean;
    };
    createdAt: string;
  };
  counts: {
    departments: number;
    members: number;
    availableMembers: number;
    pendingInvites: number;
    tasksTotal: number;
    tasksOpen: number;
    tasksTodo: number;
    tasksInProgress: number;
    tasksCompleted: number;
    tasksCompletedThisWeek: number;
    emailAccounts: number;
    campaignsSent: number;
    emailsDelivered: number;
  };
  onboardingSteps: {
    hasDepartments: boolean;
    hasTeamMembers: boolean;
    hasTasks: boolean;
  };
  emailOutreachEnabled: boolean;
  departments: (Department & { tasksOpen?: number })[];
  members?: OverviewMemberSummary[];
  recentActivity?: OverviewActivityItem[];
}

function formatRelativeTime(isoString?: string): string {
  if (!isoString) return 'Just now';
  const diffMs = Date.now() - new Date(isoString).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
}

function getDepartmentIcon(name: string): React.ElementType {
  const lower = name.toLowerCase();
  if (/eng|dev|tech|software|platform|infra/.test(lower)) return Code2;
  if (/sales|growth|outbound|rev|biz/.test(lower)) return TrendingUp;
  if (/design|brand|creative|ux|ui/.test(lower)) return Palette;
  if (/data|analytics|intel|bi/.test(lower)) return Database;
  if (/support|success|help|service/.test(lower)) return Headphones;
  if (/sec|compliance|legal|audit/.test(lower)) return Shield;
  if (/ops|operation|exec|admin/.test(lower)) return Layers;
  return Building2;
}

export const CompanyOverviewView: React.FC = () => {
  const {
    authToken,
    currentUser,
    currentTenant,
    departments: contextDepartments,
    setActiveTab,
    setSelectedDepartmentId,
    createDepartment,
    refreshDepartments,
    showToast
  } = useApp();

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [dismissedChecklist, setDismissedChecklist] = useState<boolean>(false);

  // Quick Task bar
  const [showQuickTaskForm, setShowQuickTaskForm] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskDeptId, setQuickTaskDeptId] = useState('');
  const [quickTaskAssigneeId, setQuickTaskAssigneeId] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [creatingTask, setCreatingTask] = useState(false);
  const taskInputRef = useRef<HTMLInputElement>(null);

  // Add Department Modal
  const [isAddDeptOpen, setIsAddDeptOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptDesc, setNewDeptDesc] = useState('');
  const [newDeptModules, setNewDeptModules] = useState<DepartmentModuleKey[]>(DEFAULT_DEPARTMENT_MODULES);
  const [creatingDept, setCreatingDept] = useState(false);

  // Invite Team Member Modal
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDeptId, setInviteDeptId] = useState('');
  const [inviteRole, setInviteRole] = useState<'department_head' | 'employee'>('employee');
  const [inviteDesignation, setInviteDesignation] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentTenant?.id) return;
    try {
      const saved =
        localStorage.getItem(`opsly_dismiss_setup_${currentTenant.id}`) ||
        localStorage.getItem(`clientops_skip_setup_${currentTenant.id}`);
      setDismissedChecklist(saved === 'true');
    } catch {
      setDismissedChecklist(false);
    }
  }, [currentTenant?.id]);

  const handleDismissChecklist = (dismiss: boolean) => {
    setDismissedChecklist(dismiss);
    if (!currentTenant?.id) return;
    try {
      if (dismiss) {
        localStorage.setItem(`opsly_dismiss_setup_${currentTenant.id}`, 'true');
      } else {
        localStorage.removeItem(`opsly_dismiss_setup_${currentTenant.id}`);
        localStorage.removeItem(`clientops_skip_setup_${currentTenant.id}`);
      }
    } catch {
      // Ignore storage failures
    }
  };

  const loadOverview = useCallback(async () => {
    if (!authToken || !currentTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(currentTenant.id)}/overview`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Tenant-Id': currentTenant.id
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success) {
          setOverview(data);
        }
      }
    } catch (err) {
      console.warn('Could not load company overview', err);
    } finally {
      setLoading(false);
    }
  }, [authToken, currentTenant?.id]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, contextDepartments.length]);

  const deptList = overview?.departments || contextDepartments;
  const membersList = overview?.members || [];
  const recentActivity = overview?.recentActivity || [];

  useEffect(() => {
    if (!quickTaskDeptId && deptList.length > 0) {
      setQuickTaskDeptId(deptList[0].id);
    }
    if (!inviteDeptId && deptList.length > 0) {
      setInviteDeptId(deptList[0].id);
    }
  }, [deptList, quickTaskDeptId, inviteDeptId]);

  useEffect(() => {
    if (!quickTaskAssigneeId && currentUser?.id) {
      setQuickTaskAssigneeId(currentUser.id);
    }
  }, [currentUser?.id, quickTaskAssigneeId]);

  useEffect(() => {
    if (showQuickTaskForm && typeof window !== 'undefined') {
      window.setTimeout(() => taskInputRef.current?.focus(), 40);
    }
  }, [showQuickTaskForm]);

  const counts = overview?.counts || {
    departments: contextDepartments.length,
    members: currentTenant?.activeMembersCount || 1,
    availableMembers: 1,
    pendingInvites: 0,
    tasksTotal: 0,
    tasksOpen: 0,
    tasksTodo: 0,
    tasksInProgress: 0,
    tasksCompleted: 0,
    tasksCompletedThisWeek: 0,
    emailAccounts: 0,
    campaignsSent: 0,
    emailsDelivered: 0
  };

  const steps = overview?.onboardingSteps || {
    hasDepartments: contextDepartments.length > 0,
    hasTeamMembers: (currentTenant?.activeMembersCount || 1) > 1,
    hasTasks: counts.tasksTotal > 0
  };

  const completedStepsCount = [
    steps.hasDepartments,
    steps.hasTeamMembers,
    steps.hasTasks
  ].filter(Boolean).length;

  const showSetupStrip = completedStepsCount < 3 && !dismissedChecklist;
  const industryLabel =
    overview?.company?.industry ||
    currentTenant?.businessInfo?.industry ||
    'Operations Workspace';

  const openInviteModal = (preferredDeptId?: string) => {
    setInviteDeptId(preferredDeptId || deptList[0]?.id || '');
    setInviteEmail('');
    setInviteDesignation('');
    setInviteRole('employee');
    setGeneratedInviteUrl(null);
    setInviteError(null);
    setIsInviteOpen(true);
  };

  const handleOpenNewTask = () => {
    if (deptList.length === 0) {
      setIsAddDeptOpen(true);
      return;
    }
    setShowQuickTaskForm(true);
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setCreatingDept(true);
    const res = await createDepartment(newDeptName.trim(), newDeptDesc.trim(), newDeptModules);
    setCreatingDept(false);
    if (res.success) {
      setNewDeptName('');
      setNewDeptDesc('');
      setNewDeptModules(DEFAULT_DEPARTMENT_MODULES);
      setIsAddDeptOpen(false);
      await refreshDepartments();
      await loadOverview();
    } else {
      showToast(res.message || 'Could not create department.', 'error');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTenant?.id || !inviteEmail.trim() || !inviteDeptId) return;
    setSendingInvite(true);
    setInviteError(null);
    setGeneratedInviteUrl(null);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(currentTenant.id)}/invites`, {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: inviteEmail.trim(),
          departmentId: inviteDeptId,
          role: inviteRole,
          designation: inviteDesignation.trim() || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Invitation created.', 'success');
        setGeneratedInviteUrl(data.invite?.inviteUrl || null);
        setInviteEmail('');
        setInviteDesignation('');
        await loadOverview();
      } else {
        setInviteError(data.message || data.error || 'Failed to send invitation.');
      }
    } catch {
      setInviteError('Network error sending invitation.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleQuickCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDeptId = quickTaskDeptId || deptList[0]?.id;
    if (!currentTenant?.id || !targetDeptId || !quickTaskTitle.trim()) return;

    setCreatingTask(true);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(currentTenant.id)}/departments/${encodeURIComponent(
          targetDeptId
        )}/tasks`,
        {
          method: 'POST',
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: quickTaskTitle.trim(),
            priority: quickTaskPriority,
            assigneeUserId: quickTaskAssigneeId || currentUser?.id
          })
        }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        setQuickTaskTitle('');
        setShowQuickTaskForm(false);
        showToast('Task created and assigned.', 'success');
        await refreshDepartments();
        await loadOverview();
      } else {
        showToast(data.error || data.message || 'Could not create task.', 'error');
      }
    } catch {
      showToast('Network error creating task.', 'error');
    } finally {
      setCreatingTask(false);
    }
  };

  const copyInviteLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Invite link copied to clipboard.', 'success');
    } catch {
      showToast('Select and copy the invite link manually.', 'info');
    }
  };

  const setupPills = [
    {
      key: 'depts',
      label: steps.hasDepartments ? 'Departments Ready' : 'Add Departments',
      done: steps.hasDepartments,
      active: !steps.hasDepartments,
      onClick: () => setIsAddDeptOpen(true)
    },
    {
      key: 'team',
      label: 'Invite Your Team',
      done: steps.hasTeamMembers,
      active: steps.hasDepartments && !steps.hasTeamMembers,
      onClick: () => openInviteModal()
    },
    {
      key: 'task',
      label: 'Create First Task',
      done: steps.hasTasks,
      active: steps.hasDepartments && steps.hasTeamMembers && !steps.hasTasks,
      onClick: () => handleOpenNewTask()
    }
  ];

  const scopedAssignees = membersList.filter(
    (m) => !quickTaskDeptId || m.departmentIds.includes(quickTaskDeptId)
  );
  const assigneeOptions =
    scopedAssignees.length > 0
      ? scopedAssignees
      : currentUser
      ? [{ userId: currentUser.id, name: currentUser.name, designation: 'Owner' }]
      : [];

  return (
    <div className="max-w-7xl mx-auto pb-12 space-y-6">
      {/* 1. Slim Dismissible Setup Strip */}
      {showSetupStrip && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap pr-1">
              Setup {completedStepsCount}/3
            </span>

            {setupPills.map((pill, idx) => (
              <React.Fragment key={pill.key}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 text-xs">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  onClick={pill.onClick}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer whitespace-nowrap ${
                    pill.done
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                      : pill.active
                      ? 'bg-cyan-500/12 border-cyan-500/35 text-cyan-800 dark:text-cyan-200'
                      : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {pill.done ? (
                    <Check className="w-3 h-3 shrink-0" />
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        pill.active ? 'bg-cyan-400' : 'border border-slate-400 dark:border-slate-500'
                      }`}
                    />
                  )}
                  <span>{pill.label}</span>
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-strip-invite-team"
              type="button"
              onClick={() => (steps.hasDepartments ? openInviteModal() : setIsAddDeptOpen(true))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] hover:bg-slate-800 dark:hover:bg-cyan-100 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{steps.hasDepartments ? 'Invite Team' : 'Add Department'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDismissChecklist(true)}
              aria-label="Dismiss setup checklist"
              title="Dismiss"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Dismiss</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Company Overview
          </h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
            {industryLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            title="Refresh workspace data"
            aria-label="Refresh workspace data"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827]/70 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            id="btn-overview-add-dept"
            type="button"
            onClick={() => setIsAddDeptOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827]/80 hover:border-slate-300 dark:hover:border-white/20 text-slate-800 dark:text-slate-100 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Add Department</span>
          </button>

          <button
            id="btn-overview-new-task"
            type="button"
            onClick={handleOpenNewTask}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] hover:bg-slate-800 dark:hover:bg-cyan-100 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* 3. Four Real KPI Cards (strictly DB-backed) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Departments
            </span>
            <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {counts.departments}
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Role-scoped teams
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Team Members
            </span>
            <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {counts.members}
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {counts.pendingInvites > 0
              ? `${counts.pendingInvites} pending invites`
              : `${counts.availableMembers} available`}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Open Tasks
            </span>
            <ListTodo className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          </div>
          <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {counts.tasksOpen}
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {counts.tasksCompleted} completed
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Workspace Status
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="font-display text-lg font-bold text-emerald-700 dark:text-emerald-300 leading-8">
            Isolated · Active
          </div>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {currentTenant?.name || 'Tenant scoped'}
          </p>
        </div>
      </section>

      {/* Inline Quick Task Creation Bar (toggled by + New Task) */}
      {showQuickTaskForm && (
        <form
          onSubmit={handleQuickCreateTask}
          className="p-4 rounded-xl bg-white dark:bg-[#111827]/90 border border-cyan-500/35 space-y-3 animate-fadeIn"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
              Create Task
            </h2>
            <button
              type="button"
              onClick={() => setShowQuickTaskForm(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Close new task bar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              ref={taskInputRef}
              id="input-quick-task-title"
              type="text"
              required
              value={quickTaskTitle}
              onChange={(e) => setQuickTaskTitle(e.target.value)}
              placeholder="What needs to get done?"
              disabled={creatingTask}
              className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/60"
            />

            <select
              value={quickTaskDeptId}
              onChange={(e) => setQuickTaskDeptId(e.target.value)}
              aria-label="Task Department"
              className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs font-medium text-slate-900 dark:text-white cursor-pointer"
            >
              {deptList.map((d) => (
                <option key={d.id} value={d.id} className="bg-white dark:bg-[#0D111A]">
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={quickTaskAssigneeId}
              onChange={(e) => setQuickTaskAssigneeId(e.target.value)}
              aria-label="Task Assignee"
              className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs font-medium text-slate-900 dark:text-white cursor-pointer"
            >
              {assigneeOptions.map((m) => (
                <option key={m.userId} value={m.userId} className="bg-white dark:bg-[#0D111A]">
                  {m.name}
                </option>
              ))}
            </select>

            <button
              id="btn-quick-add-task"
              type="submit"
              disabled={creatingTask || !quickTaskTitle.trim()}
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] hover:bg-slate-800 dark:hover:bg-cyan-100 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {creatingTask ? 'Adding...' : 'Add Task'}
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Priority:</span>
            {(['low', 'medium', 'high'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setQuickTaskPriority(lvl)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize cursor-pointer transition ${
                  quickTaskPriority === lvl
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </form>
      )}

      {/* 4. Departments Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Departments
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a department to manage tasks, members, and module permissions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('departments')}
            className="text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Manage All</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {deptList.map((dept) => {
            const Icon = getDepartmentIcon(dept.name);
            const allowedMods = getDepartmentAllowedModules(dept);
            const modLabels = DEPARTMENT_MODULE_DEFINITIONS
              .filter((m) => allowedMods.includes(m.key))
              .map((m) => m.label);
            const openTasks =
              dept.tasksOpen ?? Math.max(0, (dept.tasksTotal ?? 0) - (dept.tasksCompleted ?? 0));

            return (
              <div
                key={dept.id}
                onClick={() => {
                  setSelectedDepartmentId(dept.id);
                  setActiveTab('departmental');
                }}
                className="group p-5 rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 hover:border-cyan-500/40 transition-all cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openInviteModal(dept.id)}
                        title={`Invite member to ${dept.name}`}
                        aria-label={`Invite member to ${dept.name}`}
                        className="p-1.5 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-white/10 text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 transition cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDepartmentId(dept.id);
                          setActiveTab('departments');
                        }}
                        title={`Configure ${dept.name}`}
                        aria-label={`Configure ${dept.name}`}
                        className="p-1.5 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-white/10 text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white group-hover:text-cyan-700 dark:group-hover:text-cyan-200 transition-colors truncate">
                      {dept.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {modLabels.slice(0, 3).join(' · ') || 'No modules enabled'}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>
                    {dept.memberCount ?? 0} {(dept.memberCount ?? 0) === 1 ? 'member' : 'members'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-slate-900 dark:text-slate-200 font-semibold">
                      {openTasks} open
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all" />
                  </span>
                </div>
              </div>
            );
          })}

          {/* Compact Empty-State Guidance Card when 0 departments, 0 tasks, or solo owner */}
          {(deptList.length === 0 || counts.tasksTotal === 0 || counts.members <= 1) && (
            <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/60 dark:bg-white/[0.02] flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {deptList.length === 0
                    ? 'Create your first department'
                    : counts.members <= 1
                    ? 'Bring your team onboard'
                    : 'Kick off your first task'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {deptList.length === 0
                    ? 'Add a scoped team workspace to organize tasks and permissions.'
                    : counts.members <= 1
                    ? 'Invite department heads or teammates so work stays clearly assigned.'
                    : 'Add an actionable task and assign it inside any active department.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {deptList.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setIsAddDeptOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Department</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openInviteModal()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-800 dark:text-cyan-200 text-xs font-semibold cursor-pointer transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Invite Team</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenNewTask}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer hover:border-slate-300 dark:hover:border-white/20 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Task</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Compact Recent Activity Strip */}
      <section className="rounded-xl bg-white dark:bg-[#111827]/70 border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Recent Activity
          </h2>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {recentActivity.length} events
          </span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="px-5 py-6 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Team invites, department updates, and task activity will appear here in real time.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {recentActivity.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-slate-900 dark:text-white">
                    {item.title}
                  </span>
                  {item.description && (
                    <span className="text-slate-500 dark:text-slate-400 ml-2 truncate hidden sm:inline">
                      {item.description}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {formatRelativeTime(item.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal: Quick Add Department */}
      {isAddDeptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setIsAddDeptOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white tracking-tight">
                Add Department
              </h3>
              <button
                type="button"
                onClick={() => setIsAddDeptOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close Add Department Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddDepartment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="e.g. Engineering, Sales, Product Design"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newDeptDesc}
                  onChange={(e) => setNewDeptDesc(e.target.value)}
                  placeholder="Scope of work for this team"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Department Module Permissions
                </label>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {DEPARTMENT_MODULE_DEFINITIONS.map((mod) => {
                    const checked = newDeptModules.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827]/70 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewDeptModules((prev) =>
                              prev.includes(mod.key)
                                ? prev.filter((k) => k !== mod.key)
                                : [...prev, mod.key]
                            )
                          }
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-cyan-500"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                            {mod.label}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            {mod.description}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddDeptOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingDept}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {creatingDept ? 'Creating...' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Invite Team Member */}
      {isInviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setIsInviteOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white tracking-tight">
                Invite Team Member
              </h3>
              <button
                type="button"
                onClick={() => setIsInviteOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close Invite Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="space-y-3.5">
              {inviteError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{inviteError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Work Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    if (inviteError) setInviteError(null);
                  }}
                  placeholder="colleague@company.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Department
                  </label>
                  <select
                    value={inviteDeptId}
                    onChange={(e) => setInviteDeptId(e.target.value)}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white"
                  >
                    {deptList.map((d) => (
                      <option key={d.id} value={d.id} className="bg-white dark:bg-[#0D111A]">
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'department_head' | 'employee')}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white"
                  >
                    <option value="employee" className="bg-white dark:bg-[#0D111A]">
                      Team Member
                    </option>
                    <option value="department_head" className="bg-white dark:bg-[#0D111A]">
                      Department Head
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Job Title (Optional)
                </label>
                <input
                  type="text"
                  value={inviteDesignation}
                  onChange={(e) => setInviteDesignation(e.target.value)}
                  placeholder="e.g. Operations Lead, Account Executive"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-xs text-slate-950 dark:text-white focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              {generatedInviteUrl && (
                <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/10 space-y-1.5">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 block">
                    Invite Link Ready
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedInviteUrl}
                      className="flex-1 px-2 py-1 text-[11px] font-mono rounded border border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => copyInviteLink(generatedInviteUrl)}
                      className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={sendingInvite}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {sendingInvite ? 'Sending...' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
