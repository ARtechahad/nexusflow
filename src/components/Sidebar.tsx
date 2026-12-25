import React, { useEffect, useRef } from 'react';
import {
  Kanban,
  Inbox,
  Send,
  Linkedin,
  BarChart3,
  Coins,
  MessageSquare,
  FolderLock,
  Globe,
  ExternalLink,
  Plus,
  LogOut,
  LogIn,
  CheckCircle2,
  Layers,
  LayoutDashboard,
  Building2,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CompanyRole } from '../types';
import { OpslyLogo } from './opsly/OpslyLogo';
import {
  getDepartmentAllowedModules,
  hasModuleAccess,
  isEmailOutreachVisible
} from '../utils/departmentAccess';

interface SidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
  dynamicCount?: number;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, setMobileOpen }) => {
  const {
    activeTab,
    setActiveTab,
    companyRole,
    currentUser,
    currentTenant,
    departments,
    selectedDepartmentId,
    unreadInboxCount,
    logout,
    setIsAuthModalOpen,
    setIsNewLeadModalOpen,
    sidebarCollapsed,
    setSidebarCollapsed
  } = useApp();

  const backdropRef = useRef<HTMLDivElement | null>(null);

  // Lock background page scroll while mobile sidebar drawer is open
  useEffect(() => {
    if (!mobileOpen || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [mobileOpen]);

  // Prevent touch/wheel scroll events on backdrop from passing through to background page
  useEffect(() => {
    if (!mobileOpen) return;
    const el = backdropRef.current;
    if (!el) return;

    const blockScroll = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('wheel', blockScroll, { passive: false });
    el.addEventListener('touchmove', blockScroll, { passive: false });

    return () => {
      el.removeEventListener('wheel', blockScroll);
      el.removeEventListener('touchmove', blockScroll);
    };
  }, [mobileOpen]);

  const effectiveCompanyRole: CompanyRole = companyRole || 'employee';
  const isOwner = effectiveCompanyRole === 'company_admin';
  const activeDept = departments.find((d) => d.id === selectedDepartmentId) || departments[0] || null;
  const settings = currentTenant?.settings;

  const companyRoleLabels: Record<CompanyRole, string> = {
    company_admin: 'Company Owner',
    department_head: 'Department Head',
    employee: 'Team Employee'
  };

  const outreachVisible = isEmailOutreachVisible(
    effectiveCompanyRole,
    settings,
    activeDept,
    departments
  );

  const clientInboxVisible = isOwner
    ? Boolean(settings?.enableClientInbox) ||
      departments.some((d) => getDepartmentAllowedModules(d).includes('client_inbox'))
    : hasModuleAccess(effectiveCompanyRole, 'client_inbox', activeDept, departments);

  const financialsVisible = isOwner
    ? Boolean(settings?.enableFinancials) ||
      departments.some((d) => getDepartmentAllowedModules(d).includes('financials'))
    : hasModuleAccess(effectiveCompanyRole, 'financials', activeDept, departments);

  const dealsPipelineVisible = isOwner && Boolean(settings?.enableDealsPipeline);

  const navGroups: NavGroup[] = [
    {
      label: isOwner ? 'Workspace' : 'Department Workspace',
      items: [
        {
          id: 'overview',
          label: 'Company Overview',
          icon: LayoutDashboard,
          visible: isOwner
        },
        {
          id: 'departments',
          label: 'Departments & Team',
          icon: Building2,
          visible: isOwner
        },
        {
          id: 'departmental',
          label: isOwner ? 'Operations & Tasks' : 'Department Operations',
          icon: Layers,
          visible: isOwner || hasModuleAccess(effectiveCompanyRole, 'operations', activeDept, departments)
        },
        {
          id: 'chat',
          label: 'Department Chat',
          icon: MessageSquare,
          visible: isOwner || hasModuleAccess(effectiveCompanyRole, 'chat', activeDept, departments)
        }
      ]
    },
    {
      label: 'Optional Modules',
      items: [
        {
          id: 'outreach_suite',
          label: 'Email Outreach',
          icon: Send,
          visible: outreachVisible
        },
        {
          id: 'linkedin_sync',
          label: 'LinkedIn Sync',
          icon: Linkedin,
          visible: isOwner
            ? settings?.enableLinkedInSync !== false
            : settings?.enableLinkedInSync !== false &&
              hasModuleAccess(effectiveCompanyRole, 'email_hub', activeDept, departments)
        },
        {
          id: 'web_data_engine',
          label: 'Web Data Engine',
          icon: Radar,
          visible: isOwner
            ? settings?.enableWebDataEngine !== false
            : settings?.enableWebDataEngine !== false &&
              hasModuleAccess(effectiveCompanyRole, 'email_hub', activeDept, departments)
        },
        {
          id: 'inbox',
          label: 'Unified Client Inbox',
          icon: Inbox,
          dynamicCount: unreadInboxCount > 0 ? unreadInboxCount : undefined,
          visible: clientInboxVisible
        },
        {
          id: 'commissions',
          label: 'Commission Ledger',
          icon: Coins,
          visible: financialsVisible
        },
        {
          id: 'analytics',
          label: 'Revenue Analytics',
          icon: BarChart3,
          visible: financialsVisible
        },
        {
          id: 'pipeline',
          label: 'Executive Dashboard',
          icon: Kanban,
          visible: dealsPipelineVisible
        },
        {
          id: 'sop',
          label: 'SOP Stage Gates',
          icon: CheckCircle2,
          visible: dealsPipelineVisible
        },
        {
          id: 'vault',
          label: 'Secure File Vault',
          icon: FolderLock,
          visible: dealsPipelineVisible
        },
        {
          id: 'portal',
          label: 'Client Portal',
          icon: ExternalLink,
          visible: dealsPipelineVisible
        },
        {
          id: 'integrations',
          label: 'Webhooks & API',
          icon: Globe,
          visible: dealsPipelineVisible
        }
      ]
    },
    {
      label: 'My Account',
      items: [
        {
          id: 'profile',
          label: isOwner ? 'Account & Settings' : 'My Profile',
          icon: User,
          visible: true
        }
      ]
    }
  ];

  const handleNavClick = (id: string) => {
    setActiveTab(id as any);
    setMobileOpen(false);
  };

  const isCollapsedDesktop = sidebarCollapsed && !mobileOpen;

  return (
    <>
      {mobileOpen && (
        <div
          ref={backdropRef}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs touch-none overscroll-none lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="app-left-sidebar"
        className={`fixed top-0 left-0 bottom-0 h-dvh max-h-dvh z-50 flex flex-col overflow-hidden overscroll-contain transition-all duration-200 ease-in-out border-r
          ${mobileOpen ? 'translate-x-0 w-60' : '-translate-x-full lg:translate-x-0'}
          ${sidebarCollapsed ? 'lg:w-16' : 'lg:w-60'}
          bg-white dark:bg-[#0D111A] border-slate-200 dark:border-white/10 shadow-lg lg:shadow-none`}
      >
        {/* Top: Opsly Logo & Company Identity */}
        <div className="shrink-0 border-b border-slate-200 dark:border-white/10">
          <div className={`h-14 px-3.5 flex items-center ${isCollapsedDesktop ? 'justify-center' : 'justify-between'}`}>
            {!isCollapsedDesktop && (
              <div
                className="flex items-center gap-2.5 cursor-pointer min-w-0"
                onClick={() => handleNavClick(isOwner ? 'overview' : 'departmental')}
              >
                <OpslyLogo variant="mark" size={30} />
                <div className="min-w-0">
                  <span className="font-bold text-sm tracking-tight text-slate-950 dark:text-white truncate block leading-tight">
                    {currentTenant?.name || 'Opsly'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    {activeDept?.name || 'Operations Workspace'}
                  </span>
                </div>
              </div>
            )}

            {isCollapsedDesktop && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="btn-tactile-primary w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer"
                title="Expand Navigation Sidebar"
                aria-label="Expand Navigation Sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            {!isCollapsedDesktop && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  title="Collapse Sidebar"
                  aria-label="Collapse Sidebar"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Close Sidebar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Optional Quick Action (only shown when Deals Pipeline optional module is turned on) */}
        {dealsPipelineVisible && (
          <div
            className={`shrink-0 relative z-10 px-2.5 pt-3 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-white dark:bg-[#0D111A] ${
              isCollapsedDesktop ? 'flex flex-col items-center' : ''
            }`}
          >
            <button
              id="btn-sidebar-new-lead"
              type="button"
              onClick={() => setIsNewLeadModalOpen(true)}
              className={`btn-tactile-primary ${
                isCollapsedDesktop ? 'w-10 h-10 p-0 justify-center' : 'w-full py-2 px-3 justify-center gap-1.5'
              } flex items-center rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap`}
              title="New Client Deal"
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!isCollapsedDesktop && <span>New Client Deal</span>}
            </button>
          </div>
        )}

        {/* Progressive Role & Department-Filtered Navigation */}
        <nav className="px-2.5 pt-2.5 pb-4 min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-3">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => item.visible);
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.label} className="space-y-0.5">
                {!isCollapsedDesktop && (
                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    {group.label}
                  </div>
                )}
                {isCollapsedDesktop && (
                  <div className="mx-2 my-1 border-t border-slate-200 dark:border-slate-800" />
                )}

                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      id={`sidebar-nav-${item.id}`}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      title={item.label}
                      className={`w-full flex items-center ${
                        isCollapsedDesktop ? 'justify-center px-0 py-2' : 'justify-between px-2.5 py-1.5'
                      } rounded-lg text-[13px] transition-colors cursor-pointer relative ${
                        isActive
                          ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-200 font-semibold border border-cyan-500/25'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.04] font-medium border border-transparent'
                      }`}
                    >
                      <div className={`flex items-center ${isCollapsedDesktop ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-cyan-600 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-500'
                          }`}
                        />
                        {!isCollapsedDesktop && <span className="truncate">{item.label}</span>}
                      </div>

                      {!isCollapsedDesktop && item.dynamicCount !== undefined && (
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-cyan-600 dark:text-cyan-300 shrink-0">
                          {item.dynamicCount}
                        </span>
                      )}

                      {isCollapsedDesktop && item.dynamicCount !== undefined && (
                        <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-cyan-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Slim User Footer with Log Out */}
        <div className="shrink-0 p-2.5 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B0F17]/60">
          {currentUser ? (
            <div className={`flex items-center ${isCollapsedDesktop ? 'justify-center' : 'justify-between gap-2'}`}>
              {!isCollapsedDesktop && (
                <button
                  type="button"
                  onClick={() => handleNavClick('profile')}
                  className="flex items-center gap-2 min-w-0 flex-1 p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.05] transition text-left cursor-pointer"
                  title="Open Account & Settings"
                >
                  <div className="w-7 h-7 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-200 flex items-center justify-center font-mono font-bold text-xs shrink-0">
                    {currentUser.name ? currentUser.name[0].toUpperCase() : 'U'}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block truncate">
                      {currentUser.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                      {isOwner
                        ? 'Company Owner'
                        : currentTenant?.myDesignation || companyRoleLabels[effectiveCompanyRole]}
                    </span>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                title={`Log Out (${currentUser.name})`}
                aria-label="Log Out"
                className={`${
                  isCollapsedDesktop ? 'w-9 h-9 justify-center' : 'p-2'
                } inline-flex items-center rounded-lg border border-transparent text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer shrink-0`}
              >
                <LogOut className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              title="Sign In"
              className="btn-tactile-primary w-full flex items-center justify-center gap-2 py-1.5 px-2.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              {!isCollapsedDesktop && <span>Sign In</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

