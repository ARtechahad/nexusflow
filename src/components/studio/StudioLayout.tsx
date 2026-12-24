import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Code2,
  Facebook,
  Github,
  Instagram,
  Linkedin,
  Menu,
  Moon,
  Sun,
  X
} from 'lucide-react';
import {
  HEADER_NAV_ITEMS,
  SERVICE_SUBNAV_ITEMS,
  SOCIAL_CHANNELS,
  STUDIO_BRAND
} from '../../data/studioData';

export interface StudioNavigationProps {
  onNavigate: (href: string) => void;
}

interface StudioLayoutProps {
  currentPath: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (href: string) => void;
  children: React.ReactNode;
}

export const StudioLink: React.FC<{
  href: string;
  onNavigate: (href: string) => void;
  className?: string;
  children: React.ReactNode;
  'aria-current'?: 'page' | undefined;
  'aria-label'?: string;
}> = ({ href, onNavigate, className = '', children, ...rest }) => {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    if (href.startsWith('/')) {
      e.preventDefault();
      onNavigate(href);
    }
  };

  return (
    <a href={href} onClick={handleClick} className={className} {...rest}>
      {children}
    </a>
  );
};

export const AlmNexusLogo: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
        ALM Nexus
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-[6px] transition-colors shrink-0 ${
        isDark ? 'bg-white px-2 py-1' : 'bg-transparent'
      }`}
    >
      <img
        src={STUDIO_BRAND.logoPath}
        alt="ALM Nexus logo"
        width={112}
        height={28}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-7 w-auto object-contain"
      />
    </span>
  );
};

const renderSocialIcon = (name: string) => {
  switch (name) {
    case 'LinkedIn':
      return <Linkedin className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />;
    case 'GitHub':
      return <Github className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />;
    case 'Instagram':
      return <Instagram className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />;
    case 'Facebook':
      return <Facebook className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />;
    case 'X':
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    default:
      return <Code2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />;
  }
};

export const StudioLayout: React.FC<StudioLayoutProps> = ({
  currentPath,
  isDark,
  onToggleTheme,
  onNavigate,
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [servicesDropdownOpen, setServicesDropdownOpen] = useState(false);
  const servicesMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setServicesDropdownOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (typeof document === 'undefined' || !servicesDropdownOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setServicesDropdownOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (
        servicesMenuRef.current &&
        !servicesMenuRef.current.contains(e.target as Node)
      ) {
        setServicesDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [servicesDropdownOpen]);

  const handleNavClick = (href: string) => {
    setMobileMenuOpen(false);
    setServicesDropdownOpen(false);
    onNavigate(href);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-[6px] focus:bg-[var(--accent)] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/[0.08] bg-[#F8FAFC]/85 dark:bg-[#0B0F17]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <StudioLink
            href="/"
            onNavigate={handleNavClick}
            aria-label="ALM Nexus home"
            className="inline-flex items-center shrink-0"
          >
            <AlmNexusLogo isDark={isDark} />
          </StudioLink>

          {/* Center: Single-line airy links */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-4 xl:gap-6 text-[13px] xl:text-[14px] font-medium"
          >
            {HEADER_NAV_ITEMS.map((item) => {
              if (item.href === '/services') {
                const isServicesActive =
                  currentPath === '/services' || currentPath.startsWith('/services/');
                return (
                  <div
                    key={item.href}
                    ref={servicesMenuRef}
                    onMouseEnter={() => setServicesDropdownOpen(true)}
                    onMouseLeave={() => setServicesDropdownOpen(false)}
                    className="relative flex items-center gap-0.5 shrink-0"
                  >
                    <StudioLink
                      href={item.href}
                      onNavigate={handleNavClick}
                      aria-current={currentPath === '/services' ? 'page' : undefined}
                      className={`whitespace-nowrap shrink-0 transition-colors ${
                        isServicesActive
                          ? 'text-[#0F172A] dark:text-white underline decoration-[var(--accent)] decoration-2 underline-offset-8'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </StudioLink>
                    <button
                      type="button"
                      onClick={() => setServicesDropdownOpen((prev) => !prev)}
                      aria-expanded={servicesDropdownOpen}
                      aria-haspopup="true"
                      aria-label="Toggle Services submenu"
                      className="p-1 rounded-[4px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          servicesDropdownOpen ? 'rotate-180' : ''
                        }`}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </button>

                    {servicesDropdownOpen && (
                      <div className="absolute left-0 top-full pt-2.5 w-80 z-50">
                        <div className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-2xl shadow-2xl space-y-1">
                          <StudioLink
                            href="/services"
                            onNavigate={handleNavClick}
                            className={`block px-3 py-2 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors ${
                              currentPath === '/services'
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-[var(--accent)] dark:text-blue-400'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5'
                            }`}
                          >
                            All Engineering Services →
                          </StudioLink>
                          <div className="border-t border-slate-200 dark:border-white/10 my-1" />
                          {SERVICE_SUBNAV_ITEMS.map((sub) => {
                            const isSubActive = currentPath === sub.href;
                            return (
                              <StudioLink
                                key={sub.href}
                                href={sub.href}
                                onNavigate={handleNavClick}
                                aria-current={isSubActive ? 'page' : undefined}
                                className={`block px-3 py-2 rounded-lg transition-colors ${
                                  isSubActive
                                    ? 'bg-blue-50 dark:bg-blue-950/50 text-[var(--accent)] dark:text-blue-400'
                                    : 'hover:bg-slate-50 dark:hover:bg-white/5 text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                <div className="text-sm font-semibold">{sub.label}</div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  {sub.shortDesc}
                                </div>
                              </StudioLink>
                            );
                          })}
                          <div className="border-t border-slate-200 dark:border-white/10 my-1" />
                          <StudioLink
                            href="/tools/web-data-engine"
                            onNavigate={handleNavClick}
                            aria-current={
                              currentPath === '/tools/web-data-engine' ? 'page' : undefined
                            }
                            className={`block px-3 py-2 rounded-lg transition-colors ${
                              currentPath === '/tools/web-data-engine'
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-[var(--accent)] dark:text-blue-400'
                                : 'hover:bg-slate-50 dark:hover:bg-white/5 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="text-sm font-semibold">
                              Free Web Scraper &amp; Extractor
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Live public email, phone &amp; lead tool
                            </div>
                          </StudioLink>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const isActive =
                item.matchPath !== undefined && currentPath === item.matchPath;
              return (
                <StudioLink
                  key={item.label}
                  href={item.href}
                  onNavigate={handleNavClick}
                  aria-current={isActive ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#0F172A] dark:text-white underline decoration-[var(--accent)] decoration-2 underline-offset-8'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </StudioLink>
              );
            })}
          </nav>

          {/* Right: Theme Switch + High-Contrast Pill CTA + Mobile Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/25 transition-colors cursor-pointer shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <StudioLink
              href="/contact"
              onNavigate={handleNavClick}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-[#0B0F17] transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <span>Get in Touch</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
            </StudioLink>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-slate-200 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0B0F17] px-4 py-4 space-y-1 max-h-[82vh] overflow-y-auto"
          >
            {HEADER_NAV_ITEMS.map((item) => {
              const isActive =
                item.matchPath !== undefined && currentPath === item.matchPath;
              return (
                <React.Fragment key={item.label}>
                  <StudioLink
                    href={item.href}
                    onNavigate={handleNavClick}
                    aria-current={isActive ? 'page' : undefined}
                    className={`block px-3 py-2.5 rounded-lg text-base font-medium ${
                      isActive
                        ? 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-white border border-slate-200 dark:border-white/10'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </StudioLink>
                  {item.href === '/services' && (
                    <div className="pl-4 pb-1 space-y-1">
                      {SERVICE_SUBNAV_ITEMS.map((sub) => (
                        <StudioLink
                          key={sub.href}
                          href={sub.href}
                          onNavigate={handleNavClick}
                          aria-current={currentPath === sub.href ? 'page' : undefined}
                          className={`block px-3 py-1.5 rounded-lg text-sm ${
                            currentPath === sub.href
                              ? 'bg-white dark:bg-[#111827] text-[var(--accent)] dark:text-blue-400 font-medium border border-slate-200 dark:border-white/10'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {sub.label}
                        </StudioLink>
                      ))}
                      <StudioLink
                        href="/tools/web-data-engine"
                        onNavigate={handleNavClick}
                        aria-current={
                          currentPath === '/tools/web-data-engine' ? 'page' : undefined
                        }
                        className={`block px-3 py-1.5 rounded-lg text-sm ${
                          currentPath === '/tools/web-data-engine'
                            ? 'bg-white dark:bg-[#111827] text-[var(--accent)] dark:text-blue-400 font-medium border border-slate-200 dark:border-white/10'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Free Web Scraper Tool
                      </StudioLink>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
            <div className="pt-3">
              <StudioLink
                href="/contact"
                onNavigate={handleNavClick}
                className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-full text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-[#0B0F17]"
              >
                <span>Get in Touch</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </StudioLink>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080B12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="space-y-2 max-w-md">
              <StudioLink
                href="/"
                onNavigate={handleNavClick}
                aria-label="ALM Nexus home"
                className="inline-flex items-center"
              >
                <AlmNexusLogo isDark={isDark} />
              </StudioLink>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {STUDIO_BRAND.oneLineSummary} Production AI, web platforms, mobile apps, and verified data pipelines delivered with full code ownership.
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5 text-sm">
              <a
                href={`mailto:${STUDIO_BRAND.emailPrimary}`}
                className="font-mono font-medium text-slate-900 dark:text-white hover:text-[var(--accent)] dark:hover:text-blue-400 transition-colors"
              >
                {STUDIO_BRAND.emailPrimary}
              </a>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {STUDIO_BRAND.locationRemote}
              </span>
            </div>
          </div>

          {/* Structured 5-Column Footer */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8 text-sm">
            {/* Column 1: Services */}
            <div className="space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Services
              </div>
              <ul className="space-y-2.5 text-slate-600 dark:text-slate-400">
                <li>
                  <StudioLink
                    href="/services/ai-automation"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    AI Agents &amp; Automation
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services/web-development"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Web &amp; SaaS Platforms
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services/app-development"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Mobile Apps
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services/data-intelligence"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Data &amp; Lead Pipelines
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services/cybersecurity"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Cybersecurity &amp; Audits
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services#games"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Game Development
                  </StudioLink>
                </li>
              </ul>
            </div>

            {/* Column 2: Products & Tools */}
            <div className="space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Products &amp; Tools
              </div>
              <ul className="space-y-2.5 text-slate-600 dark:text-slate-400">
                <li>
                  <a
                    href="/opsly"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Opsly Workspace OS
                  </a>
                </li>
                <li>
                  <StudioLink
                    href="/tools/web-data-engine"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Free Web Scraper Tool
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/#tech-stack"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Tech Stack
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/services"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    All Blueprints
                  </StudioLink>
                </li>
              </ul>
            </div>

            {/* Column 3: Company */}
            <div className="space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Company
              </div>
              <ul className="space-y-2.5 text-slate-600 dark:text-slate-400">
                <li>
                  <StudioLink
                    href="/about"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    About
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/work"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Case Studies
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/#insights"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Insights
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/#pricing"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Pricing
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/contact"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Start a Project
                  </StudioLink>
                </li>
              </ul>
            </div>

            {/* Column 4: Legal */}
            <div className="space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Legal
              </div>
              <ul className="space-y-2.5 text-slate-600 dark:text-slate-400">
                <li>
                  <StudioLink
                    href="/privacy"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Privacy Policy
                  </StudioLink>
                </li>
                <li>
                  <StudioLink
                    href="/terms"
                    onNavigate={handleNavClick}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Terms of Service
                  </StudioLink>
                </li>
              </ul>
            </div>

            {/* Column 5: Socials */}
            <div className="space-y-3 col-span-2 sm:col-span-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Socials
              </div>
              <ul className="space-y-2.5 text-slate-600 dark:text-slate-400">
                {SOCIAL_CHANNELS.map((channel) => (
                  <li key={channel.name}>
                    <a
                      href={channel.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      {renderSocialIcon(channel.name)}
                      <span>{channel.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <p>&copy; {new Date().getFullYear()} {STUDIO_BRAND.name}. All rights reserved.</p>
            <p className="font-mono">{STUDIO_BRAND.domain}</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
