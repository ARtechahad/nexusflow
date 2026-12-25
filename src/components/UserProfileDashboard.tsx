import React, { useState, useEffect } from 'react';
import {
  Building2,
  ArrowRight,
  ShieldCheck,
  Users,
  Layers,
  Mail,
  Kanban,
  Send,
  Coins,
  Plus,
  Briefcase,
  MessageSquare,
  User,
  Phone,
  FileText,
  Lock,
  CheckCircle2,
  LogOut,
  Linkedin,
  AlertTriangle,
  Database,
  LayoutGrid,
  SlidersHorizontal,
  Shield,
  Radar
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasModuleAccess, isEmailOutreachVisible } from '../utils/departmentAccess';

type SettingsTab = 'profile' | 'workspaces' | 'modules';

type OptionalModuleKey =
  | 'enableEmailOutreach'
  | 'enableClientInbox'
  | 'enableFinancials'
  | 'enableDealsPipeline'
  | 'enableLinkedInSync'
  | 'enableWebDataEngine';

interface OptionalModuleConfig {
  key: OptionalModuleKey;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultEnabled: boolean;
}

const OPTIONAL_MODULES: OptionalModuleConfig[] = [
  {
    key: 'enableEmailOutreach',
    title: 'Email Outreach',
    desc: 'Connect SMTP or Resend mailboxes and launch verified campaigns.',
    icon: Send,
    defaultEnabled: false
  },
  {
    key: 'enableClientInbox',
    title: 'Unified Client Inbox',
    desc: 'Centralize incoming client replies across connected mailboxes.',
    icon: Mail,
    defaultEnabled: false
  },
  {
    key: 'enableFinancials',
    title: 'Financials & Commission Ledgers',
    desc: 'Track commission splits, payout schedules, and revenue totals.',
    icon: Coins,
    defaultEnabled: false
  },
  {
    key: 'enableDealsPipeline',
    title: 'Deals & SOP Pipeline',
    desc: 'Run executive deal stages, SOP gates, client portal, and webhooks.',
    icon: Kanban,
    defaultEnabled: false
  },
  {
    key: 'enableLinkedInSync',
    title: 'LinkedIn Sync',
    desc: 'Human-in-the-loop prospect queue, CSV import, and outreach logging.',
    icon: Linkedin,
    defaultEnabled: true
  },
  {
    key: 'enableWebDataEngine',
    title: 'Web Data Engine',
    desc: 'Extract public contacts & directory leads and send straight to LinkedIn Sync.',
    icon: Radar,
    defaultEnabled: true
  }
];

function getInitials(name?: string | null): string {
  const parts = (name || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UserProfileDashboard: React.FC = () => {
  const {
    currentUser,
    companyRole,
    tenants,
    currentTenant,
    departments,
    selectedDepartmentId,
    pendingInvites,
    switchTenant,
    acceptInvite,
    updateMyProfile,
    updateCompanySettings,
    setActiveTab,
    setIsOnboardingModalOpen,
    unreadInboxCount,
    logout,
    showToast
  } = useApp();

  const isAdmin = companyRole === 'company_admin';
  const isDeptHead = companyRole === 'department_head';

  const activeDept =
    departments.find((d) => d.id === selectedDepartmentId) ||
    (departments.length === 1 ? departments[0] : null);
  const canOps = hasModuleAccess(companyRole, 'operations', activeDept, departments);
  const canChat = hasModuleAccess(companyRole, 'chat', activeDept, departments);
  const canEmailHub = hasModuleAccess(companyRole, 'email_hub', activeDept, departments);
  const canClientInbox = hasModuleAccess(companyRole, 'client_inbox', activeDept, departments);
  const canFinancials = hasModuleAccess(companyRole, 'financials', activeDept, departments);

  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTab>('profile');
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(!isAdmin);

  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [title, setTitle] = useState(currentUser?.title || currentTenant?.myDesignation || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatusMsg, setProfileStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingSettingsKey, setSavingSettingsKey] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.name || '');
      setPhone(currentUser.phone || '');
      setTitle(currentUser.title || currentTenant?.myDesignation || '');
      setBio(currentUser.bio || '');
    }
  }, [currentUser, currentTenant?.myDesignation]);

  const roleLabel =
    companyRole === 'company_admin'
      ? 'Company Owner'
      : companyRole === 'department_head'
      ? 'Department Head'
      : companyRole === 'employee'
      ? 'Employee'
      : 'Verified Member';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatusMsg(null);
    if (fullName.trim().length < 2) {
      setProfileStatusMsg({ type: 'error', text: 'Full Name must be at least 2 characters.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setProfileStatusMsg({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }

    setSavingProfile(true);
    const res = await updateMyProfile({
      fullName: fullName.trim(),
      phone: phone.trim(),
      title: title.trim(),
      bio: bio.trim(),
      currentPassword: newPassword ? currentPassword : undefined,
      newPassword: newPassword || undefined
    });
    setSavingProfile(false);

    if (res.success) {
      setCurrentPassword('');
      setNewPassword('');
      setProfileStatusMsg({ type: 'success', text: res.message || 'Personal profile saved.' });
    } else {
      setProfileStatusMsg({ type: 'error', text: res.message || 'Could not update profile.' });
    }
  };

  const outreachVisible = isEmailOutreachVisible(
    companyRole,
    currentTenant?.settings,
    activeDept,
    departments
  );

  const isOptionalModuleEnabled = (opt: OptionalModuleConfig): boolean => {
    const val = currentTenant?.settings?.[opt.key];
    if (typeof val === 'boolean') return val;
    return opt.defaultEnabled;
  };

  const handleToggleCompanySetting = async (opt: OptionalModuleConfig) => {
    if (!currentTenant?.id) return;
    const currentValue = isOptionalModuleEnabled(opt);
    const nextValue = !currentValue;
    setSavingSettingsKey(opt.key);
    const res = await updateCompanySettings(currentTenant.id, { [opt.key]: nextValue });
    setSavingSettingsKey(null);
    if (res.success) {
      showToast(
        `${opt.title} ${nextValue ? 'enabled' : 'disabled'} for ${currentTenant.name}.`,
        'success'
      );
    } else {
      showToast(res.message || `Could not update ${opt.title}.`, 'error');
    }
  };

  const handleEnterWorkspace = async (tenant: typeof currentTenant) => {
    if (tenant) {
      await switchTenant(tenant.id);
    }
  };

  const linkedInEnabled =
    currentTenant?.settings?.enableLinkedInSync !== false;
  const webDataEngineEnabled =
    currentTenant?.settings?.enableWebDataEngine !== false;

  const coreModules = isAdmin
    ? [
        {
          id: 'overview',
          title: 'Company Overview',
          desc: 'Workspace KPIs & setup checklist',
          icon: Building2
        },
        {
          id: 'departments',
          title: 'Departments & Team',
          desc: 'RBAC structure & member invites',
          icon: Users
        },
        {
          id: 'departmental',
          title: 'Operations & Tasks',
          desc: 'Cross-team task execution',
          icon: Layers
        },
        ...(outreachVisible
          ? [
              {
                id: 'outreach_suite',
                title: 'Email Outreach',
                desc: 'Mailboxes & live campaigns',
                icon: Send
              }
            ]
          : []),
        ...(linkedInEnabled
          ? [
              {
                id: 'linkedin_sync',
                title: 'LinkedIn Sync',
                desc: 'Manual queue & outreach logs',
                icon: Linkedin
              }
            ]
          : []),
        ...(webDataEngineEnabled
          ? [
              {
                id: 'web_data_engine',
                title: 'Web Data Engine',
                desc: 'Live crawl & lead bridge',
                icon: Radar
              }
            ]
          : [])
      ]
    : [
        ...(canOps
          ? [
              {
                id: 'departmental',
                title: isDeptHead ? 'Department Operations' : 'My Department',
                desc: isDeptHead ? 'Roster, employees & tasks' : 'Assigned tasks & roster',
                icon: Users
              }
            ]
          : []),
        ...(canChat
          ? [
              {
                id: 'chat',
                title: 'Department Chat',
                desc: 'Internal room & updates',
                icon: MessageSquare
              }
            ]
          : []),
        ...(canEmailHub
          ? [
              {
                id: 'outreach_suite',
                title: 'Email Outreach',
                desc: 'Mailboxes & campaigns',
                icon: Send
              }
            ]
          : []),
        ...(canClientInbox
          ? [
              {
                id: 'inbox',
                title: 'Client Inbox',
                desc: `${unreadInboxCount} unread ${unreadInboxCount === 1 ? 'thread' : 'threads'}`,
                icon: Mail
              }
            ]
          : []),
        ...(canFinancials
          ? [
              {
                id: 'commissions',
                title: 'Financials & Ledgers',
                desc: 'Commissions & revenue',
                icon: Coins
              }
            ]
          : [])
      ];

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'profile', label: 'Profile & Security', icon: Shield },
    { id: 'workspaces', label: 'Workspaces', icon: LayoutGrid, badge: tenants.length },
    { id: 'modules', label: 'Modules', icon: SlidersHorizontal }
  ];

  const activeModulesCount = isAdmin
    ? OPTIONAL_MODULES.filter((opt) => isOptionalModuleEnabled(opt)).length
    : coreModules.length;

  return (
    <div className="max-w-6xl mx-auto py-2 space-y-6 animate-fadeIn">
      {/* Page Title + Segmented Tab Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Account &amp; Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage your session security, isolated company workspaces, and active modules.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Account and Settings sections"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 self-start md:self-auto"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSettingsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSettingsTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-gradient-to-r dark:from-[#38BDF8]/15 dark:to-[#6366F1]/15 text-slate-950 dark:text-white shadow-xs border border-slate-200/80 dark:border-cyan-400/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-cyan-600 dark:text-cyan-300' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        : 'bg-slate-200/80 dark:bg-white/5 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending Invitations Banner (visible across tabs if user has invites) */}
      {pendingInvites.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-cyan-500/30 p-4 sm:p-5 space-y-3">
          <h2 className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>Pending Company Invitations ({pendingInvites.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                    {inv.companyName} &middot; {inv.departmentName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {inv.role === 'department_head' ? 'Department Head' : 'Employee'} ({inv.designation})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => acceptInvite(inv.token)}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap hover:opacity-95 transition"
                >
                  Accept &amp; Join
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: PROFILE & SECURITY */}
      {activeSettingsTab === 'profile' && (
        <div className="space-y-5">
          {/* Compact Identity Card */}
          <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#6366F1] text-white flex items-center justify-center font-semibold text-lg shrink-0 overflow-hidden shadow-lg shadow-cyan-500/15">
                  {currentUser?.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{getInitials(currentUser?.name)}</span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-950 dark:text-white truncate">
                      {currentUser?.name || 'Workspace Member'}
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-md whitespace-nowrap">
                      <CheckCircle2 className="w-3 h-3" />
                      Email OTP Verified
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 truncate">
                    {currentUser?.email || 'No email configured'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {roleLabel}
                    {currentTenant?.myDesignation && !isAdmin ? ` · ${currentTenant.myDesignation}` : ''}
                    {activeDept ? ` · ${activeDept.name}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowProfileEditor((prev) => !prev)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-xs font-medium text-slate-800 dark:text-slate-200 transition cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-center"
              >
                {showProfileEditor ? 'Hide Profile Form' : 'Edit Profile & Password'}
              </button>
            </div>
          </div>

          {/* Security & Session Details (3-column dark glass metadata tiles) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
              Security &amp; Session Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-white dark:bg-[#0D111A]/90 backdrop-blur-sm border border-slate-200 dark:border-white/10 p-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  {isAdmin ? (
                    <Database className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                  ) : (
                    <Building2 className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isAdmin ? 'Tenant Boundary' : 'Assigned Company'}
                  </div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white mt-0.5 truncate">
                    {isAdmin ? 'Strictly Isolated' : currentTenant?.name || 'Assigned'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#0D111A]/90 backdrop-blur-sm border border-slate-200 dark:border-white/10 p-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Account Status
                  </div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white mt-0.5 truncate">
                    Verified
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#0D111A]/90 backdrop-blur-sm border border-slate-200 dark:border-white/10 p-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Role
                  </div>
                  <div className="text-sm font-semibold text-slate-950 dark:text-white mt-0.5 truncate">
                    {roleLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Personal Profile & Password Editor */}
          {showProfileEditor && (
            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 sm:p-6 space-y-5"
            >
              <div className="border-b border-slate-100 dark:border-white/10 pb-3.5">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                  <span>Personal Profile &amp; Credentials</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Update your display name, contact information, or account password.
                </p>
              </div>

              {profileStatusMsg && (
                <div
                  className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                    profileStatusMsg.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{profileStatusMsg.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 234-5678"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Job Title
                  </label>
                  <div className="relative">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Founder, Sales Lead, Operations Manager"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Short Bio
                  </label>
                  <div className="relative">
                    <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Share your role focus or working hours with your team..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition resize-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Current Password (if changing)
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    New Password (Optional)
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-cyan-500/60 focus:ring-2 focus:ring-cyan-500/15 transition"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Workspace Preferences & Danger Zone */}
          <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Session &amp; Sign Out</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                End your active authenticated session on this browser. Your workspace data stays isolated and saved.
              </p>
            </div>

            {!confirmingLogout ? (
              <button
                type="button"
                onClick={() => setConfirmingLogout(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-center"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-300 mr-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Sign out?
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmingLogout(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingLogout(false);
                    logout();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition"
                >
                  Confirm Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WORKSPACES */}
      {activeSettingsTab === 'workspaces' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                <span>Your Companies &amp; Workspaces</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAdmin
                  ? 'Each company runs inside its own isolated tenant boundary with dedicated departments and data.'
                  : 'Workspaces your account is currently assigned to.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tenants.map((t) => {
              const isCurrent = currentTenant?.id === t.id;
              const tenantRoleLabel =
                t.myRole === 'company_admin'
                  ? 'Owner'
                  : t.myRole === 'department_head'
                  ? 'Dept Head'
                  : 'Employee';
              return (
                <div
                  key={t.id}
                  className={`rounded-xl border p-5 transition flex flex-col justify-between bg-white dark:bg-[#0D111A] ${
                    isCurrent
                      ? 'border-cyan-500/50 ring-1 ring-cyan-500/20 shadow-lg shadow-cyan-500/5'
                      : 'border-slate-200 dark:border-white/10 hover:border-cyan-500/30'
                  }`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center font-semibold text-xs shrink-0 ${
                            isCurrent
                              ? 'bg-gradient-to-br from-[#38BDF8] to-[#6366F1] text-white'
                              : 'bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {t.name ? t.name.slice(0, 2).toUpperCase() : 'CO'}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm text-slate-950 dark:text-white truncate">
                            {t.name}
                          </h3>
                          <span className="text-[11px] text-cyan-600 dark:text-cyan-300 font-medium truncate block">
                            {tenantRoleLabel}
                            {t.myDesignation ? ` · ${t.myDesignation}` : ''}
                          </span>
                        </div>
                      </div>

                      {isCurrent && (
                        <span className="text-[10px] font-mono font-semibold tracking-wider text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded-md shrink-0">
                          ACTIVE
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 min-h-[2rem]">
                      {t.businessInfo?.description ||
                        'Isolated multi-tenant operations and department workspace.'}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Briefcase className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        <span className="truncate">
                          {t.industry || t.businessInfo?.industry || 'B2B Operations'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono tabular-nums justify-end">
                        <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          {t.activeMembersCount || 1}{' '}
                          {t.activeMembersCount === 1 ? 'Member' : 'Members'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {t.departmentsCount ?? 0}{' '}
                      {(t.departmentsCount ?? 0) === 1 ? 'Dept' : 'Depts'}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleEnterWorkspace(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap hover:opacity-95 transition"
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsOnboardingModalOpen(true)}
                className="group rounded-xl border border-dashed border-slate-300 dark:border-white/20 hover:border-cyan-500/60 bg-slate-50/70 dark:bg-[#0B0F17]/60 hover:bg-cyan-500/[0.04] p-5 min-h-[208px] flex flex-col items-center justify-center text-center gap-3 transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 group-hover:border-cyan-500/40 group-hover:bg-cyan-500/10 flex items-center justify-center transition">
                  <Plus className="w-5 h-5 text-slate-500 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition">
                    + Add Company
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[220px]">
                    Launch an isolated workspace with Website Auto-Fill or manual setup.
                  </p>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MODULES */}
      {activeSettingsTab === 'modules' && (
        <div className="space-y-6">
          {isAdmin && currentTenant && (
            <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-white/10 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                    <span>Optional Modules</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enable or hide optional tools in the sidebar for{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {currentTenant.name}
                    </span>
                    . Changes save immediately.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-1 rounded-md self-start sm:self-center shrink-0">
                  {activeModulesCount} / {OPTIONAL_MODULES.length} Enabled
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {OPTIONAL_MODULES.map((opt) => {
                  const Icon = opt.icon;
                  const enabled = isOptionalModuleEnabled(opt);
                  const isBusy = savingSettingsKey === opt.key;
                  return (
                    <div
                      key={opt.key}
                      className={`flex items-start justify-between gap-4 p-4 rounded-xl border transition ${
                        enabled
                          ? 'border-cyan-500/35 bg-cyan-500/[0.04] dark:bg-cyan-500/[0.06]'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B0F17]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                            enabled
                              ? 'bg-gradient-to-br from-[#38BDF8]/20 to-[#6366F1]/20 border-cyan-500/30 text-cyan-600 dark:text-cyan-300'
                              : 'bg-white dark:bg-[#0D111A] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                            {opt.title}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {opt.desc}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle ${opt.title}`}
                        disabled={isBusy}
                        onClick={() => handleToggleCompanySetting(opt)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                          enabled
                            ? 'bg-gradient-to-r from-[#38BDF8] to-[#6366F1] border-cyan-400/40'
                            : 'bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Read-only Authorized Core Modules summary strip */}
          <div className="rounded-xl bg-white dark:bg-[#0D111A] border border-slate-200 dark:border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                  <span>Authorized Core Modules</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Read-only summary of modules currently available to your role in{' '}
                  {currentTenant?.name || 'this workspace'}.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              {coreModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveTab(mod.id as any)}
                    className="group p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B0F17] hover:border-cyan-500/40 text-left transition cursor-pointer flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-950 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 truncate transition">
                        {mod.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {mod.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
