import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Search,
  Coins,
  ChevronDown,
  Bell,
  BookOpen,
  LogOut,
  Building2,
  Settings,
  Plus
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvailabilityStatus, SupportedCurrency } from '../types';
import { ThemeToggle } from './ThemeToggle';
import { TenantSwitcher } from './TenantSwitcher';

interface TopHeaderProps {
  onOpenMobileSidebar: () => void;
}

const AVAILABILITY_OPTIONS: AvailabilityStatus[] = [
  'Available',
  'In a Meeting',
  'Busy',
  'Offline'
];

function getAvailabilityDotClass(status?: AvailabilityStatus): string {
  switch (status) {
    case 'Available':
      return 'bg-emerald-500';
    case 'In a Meeting':
      return 'bg-amber-500';
    case 'Busy':
      return 'bg-rose-500';
    default:
      return 'bg-slate-400';
  }
}

export const TopHeader: React.FC<TopHeaderProps> = ({ onOpenMobileSidebar }) => {
  const {
    setActiveTab,
    companyRole,
    currentUser,
    currentTenant,
    updateMyAvailability,
    setIsOnboardingModalOpen,
    logout,
    setIsAuthModalOpen,
    currency,
    setCurrency,
    unreadActivityCount,
    setIsActivityFeedOpen,
    setIsWikiModalOpen,
    setIsCommandPaletteOpen
  } = useApp();

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const isCompanyOwner = companyRole === 'company_admin';
  const myAvailability: AvailabilityStatus = currentUser?.availabilityStatus || 'Available';
  const firstName = currentUser?.name?.trim().split(/\s+/)[0] || 'Account';
  const userInitial = currentUser?.name?.trim()?.[0]?.toUpperCase() || 'A';

  return (
    <header className="sticky top-0 z-30 h-14 px-4 md:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
      {/* Left: Mobile Sidebar Toggle + Workspace Pill (Opsly icon + Company Name) */}
      <div className="flex items-center gap-2.5 shrink-0 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shrink-0"
          aria-label="Open Navigation Sidebar"
        >
          <Menu className="w-4 h-4" />
        </button>

        <TenantSwitcher compact={true} />
      </div>

      {/* Center: Compact, Non-Overlapping Command Search Bar */}
      <div className="hidden sm:flex flex-1 justify-center min-w-0">
        <button
          type="button"
          onClick={() => setIsCommandPaletteOpen(true)}
          className="flex items-center justify-between gap-3 w-full max-w-md h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827]/80 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer text-xs min-w-0"
          title="Quick Command Search (⌘K)"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Search workspace...</span>
          </span>
          <kbd className="inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-[10px] font-mono text-slate-500 dark:text-slate-300 font-semibold shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Notification Bell + Compact User Menu (Status & Theme tucked inside) */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setIsCommandPaletteOpen(true)}
          className="sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shrink-0"
          aria-label="Search workspace"
        >
          <Search className="w-4 h-4" />
        </button>

        {companyRole !== 'employee' && (
          <button
            type="button"
            onClick={() => setIsActivityFeedOpen(true)}
            className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827]/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition cursor-pointer shrink-0"
            title="Notifications & Activity"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadActivityCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-cyan-500 text-[#0B0F17] text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                {unreadActivityCount}
              </span>
            )}
          </button>
        )}

        <div className="relative" ref={profileMenuRef}>
          <button
            id="btn-header-user-menu"
            type="button"
            onClick={() => (currentUser ? setProfileMenuOpen((prev) => !prev) : setIsAuthModalOpen(true))}
            className="flex items-center gap-2 h-8 pl-1.5 pr-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111827]/80 text-slate-900 dark:text-slate-100 hover:border-slate-300 dark:hover:border-white/20 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition"
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            title="Account Menu"
          >
            <span className="relative w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-200 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
              {userInitial}
              {currentUser && (
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-white dark:ring-[#111827] ${getAvailabilityDotClass(myAvailability)}`}
                />
              )}
            </span>
            <span className="hidden md:inline max-w-[96px] truncate">{firstName}</span>
            <ChevronDown
              className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${
                profileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {currentUser && profileMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D111A] shadow-2xl py-1.5 z-50 animate-fadeIn"
            >
              {/* Account Header */}
              <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-white/[0.08] space-y-0.5">
                <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </div>
                <div className="flex items-center gap-1.5 pt-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 truncate">
                  <Building2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {currentTenant?.name || 'Personal Profile'}
                    {currentTenant?.myDesignation ? ` · ${currentTenant.myDesignation}` : ''}
                  </span>
                </div>
              </div>

              {/* Availability Status & Theme Switcher tucked neatly inside */}
              <div className="p-2.5 border-b border-slate-100 dark:border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${getAvailabilityDotClass(myAvailability)}`} />
                    Status
                  </span>
                  <select
                    id="select-my-availability"
                    value={myAvailability}
                    onChange={(e) => updateMyAvailability(e.target.value as AvailabilityStatus)}
                    className="bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-white/10 rounded-md px-2 py-1 text-[11px] font-medium text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:border-cyan-500/50"
                    aria-label="Your Availability Status"
                  >
                    {AVAILABILITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-white dark:bg-[#0D111A]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 px-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    Appearance
                  </span>
                  <ThemeToggle variant="segmented" showLabels={true} className="w-full justify-between" />
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActiveTab('profile');
                    setProfileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer text-left"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{isCompanyOwner ? 'Account & Settings' : 'My Profile & Details'}</span>
                </button>

                {companyRole !== 'employee' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setIsWikiModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer text-left"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Company Knowledge Base</span>
                  </button>
                )}

                {isCompanyOwner && (
                  <>
                    <div className="flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span className="flex items-center gap-2.5">
                        <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Currency</span>
                      </span>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                        className="bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-white/10 rounded px-1.5 py-0.5 text-[11px] font-mono text-slate-900 dark:text-white cursor-pointer"
                        aria-label="Workspace Display Currency"
                      >
                        <option value="USD">USD</option>
                        <option value="GBP">GBP</option>
                        <option value="EUR">EUR</option>
                        <option value="AUD">AUD</option>
                        <option value="AED">AED</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setIsOnboardingModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer text-left"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Register New Company</span>
                    </button>
                  </>
                )}
              </div>

              <div className="p-1.5 border-t border-slate-100 dark:border-white/[0.08]">
                <button
                  id="btn-header-logout"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer text-left"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
