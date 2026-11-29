import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Cloud,
  Cpu,
  Database,
  Gamepad2,
  GitBranch,
  Globe,
  Layers,
  Mail,
  Phone,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles
} from 'lucide-react';
import {
  AgencyServiceIconKey,
  HERO_PILLAR_CARDS,
  HOMEPAGE_INSIGHTS,
  HOMEPAGE_PRICING_MODELS,
  HOMEPAGE_PROCESS_STEPS,
  HOMEPAGE_STATS,
  HOMEPAGE_TECH_STACK,
  HomepageStatItem,
  STUDIO_BRAND,
  WHAT_WE_BUILD_SERVICES
} from '../../data/studioData';
import { HeroVideoBackdrop } from './HeroVideoBackdrop';
import { NexusFlowPreviewWindow } from './NexusFlowPreviewWindow';
import { StudioLink, StudioNavigationProps } from './StudioLayout';

interface HomePageProps extends StudioNavigationProps {
  isDark: boolean;
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
}

const SERVICE_ICONS: Record<AgencyServiceIconKey, React.ElementType> = {
  bot: Bot,
  globe: Globe,
  cloud: Cloud,
  layers: Layers,
  database: Database,
  shield: ShieldCheck,
  rocket: Rocket,
  smartphone: Smartphone,
  gamepad: Gamepad2
};

const AnimatedStatValue: React.FC<{
  stat: HomepageStatItem;
  active: boolean;
}> = ({ stat, active }) => {
  const [current, setCurrent] = useState<number>(stat.targetNumber);
  const hasAnimatedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!active || hasAnimatedRef.current || typeof window === 'undefined') return;
    hasAnimatedRef.current = true;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setCurrent(stat.targetNumber);
      return;
    }

    const durationMs = 1100;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(stat.targetNumber * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setCurrent(stat.targetNumber);
      }
    };

    setCurrent(0);
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, stat.targetNumber]);

  const formattedPrimary = stat.decimals
    ? current.toFixed(stat.decimals)
    : Math.round(current).toString();

  const text =
    stat.separator && stat.secondaryNumber !== undefined
      ? `${formattedPrimary}${stat.separator}${stat.secondaryNumber}`
      : `${stat.prefix || ''}${formattedPrimary}${stat.suffix || ''}`;

  return <span className="tabular-nums">{text}</span>;
};

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onOpenAuth
}) => {
  const [activeCardIdx, setActiveCardIdx] = useState<number>(0);
  const [heroAutoPaused, setHeroAutoPaused] = useState<boolean>(false);

  const statsSectionRef = useRef<HTMLElement | null>(null);
  const [statsVisible, setStatsVisible] = useState<boolean>(false);

  const processSectionRef = useRef<HTMLElement | null>(null);
  const [processVisible, setProcessVisible] = useState<boolean>(false);

  // Auto-advance hero pillar cards every 5s until user hovers or clicks
  useEffect(() => {
    if (heroAutoPaused || typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const interval = window.setInterval(() => {
      setActiveCardIdx((prev) => (prev + 1) % HERO_PILLAR_CARDS.length);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [heroAutoPaused]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setStatsVisible(true);
      setProcessVisible(true);
      return;
    }

    const statsObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStatsVisible(true);
          statsObserver.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    const processObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setProcessVisible(true);
          processObserver.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    if (statsSectionRef.current) statsObserver.observe(statsSectionRef.current);
    if (processSectionRef.current) processObserver.observe(processSectionRef.current);

    return () => {
      statsObserver.disconnect();
      processObserver.disconnect();
    };
  }, []);

  const handleLaunchApp = () => {
    if (onOpenAuth) {
      onOpenAuth('signup');
    } else {
      onNavigate('/signup');
    }
  };

  const activePillar = HERO_PILLAR_CARDS[activeCardIdx] || HERO_PILLAR_CARDS[0];

  return (
    <MotionConfig reducedMotion="user">
      {/* 2. CENTERED INTERACTIVE HERO WITH EXPANDING PILL CARDS */}
      <section className="relative min-h-[88vh] flex flex-col justify-between items-center text-center overflow-hidden bg-[#0B0F17] text-white border-b border-white/[0.08]">
        <HeroVideoBackdrop />

        {/* Subtle centered radial aura behind the geometric emblem */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 w-[520px] h-[300px] rounded-full bg-blue-600/18 blur-[110px]"
        />

        {/* Upper centered focal composition */}
        <div className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-14 md:pt-20 pb-8 flex-1 flex flex-col items-center justify-center space-y-6">
          {/* Glowing Geometric Emblem */}
          <div className="relative inline-flex items-center justify-center w-14 h-14 rounded-2xl border border-blue-400/25 bg-[#111827]/80 backdrop-blur-xl shadow-[0_0_40px_rgba(37,99,235,0.28)]">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-500/20 via-transparent to-indigo-500/20"
            />
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="relative text-blue-400"
            >
              <path
                d="M14 2.5L24.5 8.5V19.5L14 25.5L3.5 19.5V8.5L14 2.5Z"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M14 8.2L19.4 11.3V17.4L14 20.5L8.6 17.4V11.3L14 8.2Z"
                fill="rgba(59, 130, 246, 0.2)"
                stroke="#93C5FD"
                strokeWidth="1.25"
              />
              <circle cx="14" cy="14" r="2.1" fill="#EFF6FF" />
            </svg>
          </div>

          {/* Small Tagline Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/10 bg-white/[0.04] backdrop-blur-md text-xs font-medium text-slate-300">
            <span aria-hidden="true" className="text-blue-400">•</span>
            <span>Engineering Behind Intelligent Systems</span>
          </div>

          {/* 2-line Display Headline synced cleanly with active bottom card */}
          <h1 className="font-display text-5xl sm:text-6xl md:text-7xl font-semibold tracking-tight leading-[1.06] text-white text-balance">
            <span className="block">ALM Nexus for</span>
            <span className="relative inline-flex justify-center min-h-[1.15em] text-blue-400">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={activePillar.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-block"
                >
                  {activePillar.headlineWord}
                </motion.span>
              </AnimatePresence>
            </span>
          </h1>

          {/* Concise 2-line subtext in muted slate */}
          <p className="text-base sm:text-lg leading-relaxed text-[#94A3B8] max-w-2xl mx-auto">
            Production AI systems, multi-tenant web and mobile platforms, and verified data pipelines—engineered for scale with full repository ownership.
          </p>

          {/* Prominent Rounded Pill CTA + Subtle Secondary Link */}
          <div className="flex flex-wrap items-center justify-center gap-5 pt-2">
            <StudioLink
              href="/contact"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-white hover:bg-slate-100 text-[#0B0F17] transition-all shadow-[0_0_30px_rgba(255,255,255,0.16)] whitespace-nowrap"
            >
              <span>Start a Project</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </StudioLink>

            <StudioLink
              href="/products"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap underline-offset-4 hover:underline"
            >
              <span>Explore NexusFlow</span>
              <ArrowUpRight className="w-4 h-4 text-blue-400" strokeWidth={1.75} aria-hidden="true" />
            </StudioLink>
          </div>
        </div>

        {/* Interactive Bottom Strip: 4 Expanding Pill Cards */}
        <div
          id="solutions"
          onMouseEnter={() => setHeroAutoPaused(true)}
          onMouseLeave={() => setHeroAutoPaused(false)}
          className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 pb-10 pt-2 scroll-mt-20"
        >
          <div className="flex flex-wrap sm:flex-nowrap items-stretch justify-center gap-2.5 sm:gap-3">
            {HERO_PILLAR_CARDS.map((card, idx) => {
              const IconComp = SERVICE_ICONS[card.icon] || Cpu;
              const isExpanded = idx === activeCardIdx;

              return (
                <motion.div
                  key={card.id}
                  layout
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className={`relative overflow-hidden rounded-xl border text-left select-none transition-colors ${
                    isExpanded
                      ? 'w-full sm:w-72 md:w-80 p-4 border-blue-400/45 bg-[#111827]/85 backdrop-blur-xl shadow-[0_0_32px_rgba(37,99,235,0.18)]'
                      : 'w-12 md:w-14 min-h-[76px] border-white/10 bg-[#111827]/55 hover:bg-[#111827]/80 hover:border-white/25 backdrop-blur-md'
                  }`}
                >
                  {isExpanded && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-blue-500/20 blur-2xl"
                    />
                  )}

                  {isExpanded ? (
                    <div className="relative z-10 flex flex-col justify-between h-full gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg border border-blue-400/30 bg-blue-500/15 flex items-center justify-center text-blue-300 shrink-0">
                            <IconComp className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                          </span>
                          <span className="text-sm font-semibold text-white whitespace-nowrap">
                            {card.cardTitle}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-blue-400/80 tabular-nums">
                          0{idx + 1}
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <p className="text-xs leading-relaxed text-slate-300">
                          {card.subtitle}
                        </p>
                        <StudioLink
                          href={card.href}
                          onNavigate={onNavigate}
                          aria-label={`Open ${card.cardTitle}`}
                          className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/15 bg-white/5 hover:bg-white hover:text-[#0B0F17] text-white transition-colors shrink-0"
                        >
                          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        </StudioLink>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setHeroAutoPaused(true);
                        setActiveCardIdx(idx);
                      }}
                      aria-expanded={false}
                      aria-label={`Select ${card.cardTitle}`}
                      className="w-full h-full min-h-[76px] p-2.5 flex flex-col items-center justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 rounded-xl"
                    >
                      <span className="w-7 h-7 rounded-lg border border-white/10 bg-white/[0.04] flex items-center justify-center text-slate-300 shrink-0">
                        <IconComp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                        0{idx + 1}
                      </span>
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. STATS STRIP: 4 count-up metrics separated by razor-thin hairline dividers */}
      <section
        ref={statsSectionRef}
        aria-label="Engineering delivery metrics"
        className="border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121C]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-white/[0.08]">
            {HOMEPAGE_STATS.map((stat) => (
              <div key={stat.id} className="py-8 sm:px-6 first:sm:pl-0 last:sm:pr-0 space-y-1.5">
                <div className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
                  <AnimatedStatValue stat={stat} active={statsVisible} />
                </div>
                <div className="text-sm font-medium text-[var(--accent)] dark:text-blue-400">
                  {stat.label}
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {stat.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* "WHAT WE BUILD" SERVICES GRID: Clean 3-column 9-card grid */}
      <section className="relative py-20 md:py-24 border-b border-slate-200 dark:border-white/[0.08] overflow-hidden bg-[#F8FAFC] dark:bg-[#0B0F17]">
        <div
          aria-hidden="true"
          className="hidden dark:block pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[780px] h-[300px] rounded-full bg-blue-600/10 blur-[120px]"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                Engineering Capabilities
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-slate-900 dark:text-white text-balance">
                What We Build
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-400">
                Inspect architectures, compare stacks, and configure your blueprint across nine specialized disciplines.
              </p>
            </div>

            <StudioLink
              href="/services"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-slate-900 dark:text-white transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <span>All Service Blueprints</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </StudioLink>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {WHAT_WE_BUILD_SERVICES.map((service) => {
              const IconComp = SERVICE_ICONS[service.icon] || Cpu;
              return (
                <StudioLink
                  key={service.id}
                  href={service.href}
                  onNavigate={onNavigate}
                  className="group relative p-6 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827]/65 backdrop-blur-md hover:border-[var(--accent)] dark:hover:border-blue-400/40 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-6 shadow-xs dark:shadow-none"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F17] flex items-center justify-center text-[var(--accent)] dark:text-blue-400">
                        <IconComp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <ArrowRight
                        className="w-4 h-4 text-slate-400 group-hover:text-[var(--accent)] dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {service.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {service.description}
                      </p>
                    </div>

                    <ul className="space-y-2 pt-3 border-t border-slate-200/80 dark:border-white/[0.07] text-[13px] text-slate-600 dark:text-slate-300">
                      {service.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2">
                          <Check
                            className="w-3.5 h-3.5 text-[var(--accent)] dark:text-blue-400 shrink-0 mt-1"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="text-xs font-mono font-medium text-[var(--accent)] dark:text-blue-400 group-hover:underline underline-offset-4">
                    Explore Service →
                  </div>
                </StudioLink>
              );
            })}
          </div>
        </div>
      </section>

      {/* TECH STACK MATRIX (supports navbar Tech Stack anchor cleanly) */}
      <section
        id="tech-stack"
        className="scroll-mt-20 py-16 md:py-20 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121C]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
              Production Stack
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Core technologies deployed in production
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOMEPAGE_TECH_STACK.map((group) => (
              <div
                key={group.category}
                className="p-5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#111827]/70 backdrop-blur-md space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {group.category}
                </h3>
                <ul className="flex flex-wrap gap-x-2.5 gap-y-1.5 text-xs font-mono text-slate-600 dark:text-slate-300">
                  {group.items.map((tech, idx) => (
                    <li key={tech} className="inline-flex items-center gap-2.5">
                      <span>{tech}</span>
                      {idx < group.items.length - 1 && (
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          /
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NEXUSFLOW FLAGSHIP SHOWCASE & FREE WEB SCRAPER TOOL CALLOUT */}
      <section className="py-20 md:py-24 border-b border-slate-200 dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#0B0F17]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {/* Interactive NexusFlow Flagship Showcase */}
          <div className="p-6 sm:p-10 rounded-2xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#111827]/75 backdrop-blur-xl space-y-8 shadow-xs dark:shadow-none">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-[68ch] space-y-3">
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                  Flagship product
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-[1.2] text-slate-900 dark:text-white">
                  NexusFlow: multi-tenant operations platform for agencies and B2B teams
                </h2>
                <p className="text-base leading-[1.6] text-slate-600 dark:text-slate-300">
                  NexusFlow gives agencies one workspace for client portals, deal pipelines, and outbound email, with role-based access per department. It is built and run by ALM Nexus.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <StudioLink
                  href="/products"
                  onNavigate={onNavigate}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-[var(--accent)] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap"
                >
                  <span>Explore NexusFlow</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </StudioLink>

                <button
                  type="button"
                  onClick={handleLaunchApp}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B0F17] hover:bg-slate-50 dark:hover:bg-white/[0.06] text-slate-900 dark:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Launch App</span>
                </button>
              </div>
            </div>

            <NexusFlowPreviewWindow />
          </div>

          {/* Live Free Utility Spotlight: /tools/web-data-engine */}
          <div className="p-6 sm:p-8 rounded-2xl border border-blue-200 dark:border-blue-500/25 bg-blue-50/50 dark:bg-[#111827]/75 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                <Sparkles className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Free Live Engineering Tool</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
                AI Web Scraper &amp; B2B Lead Extractor
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Inspect any public website, crawl directory profiles using hybrid HTTP and headless Chromium rendering, and export emails, phones, WhatsApp links, and socials to CSV, JSON, or PDF.
              </p>
            </div>

            <StudioLink
              href="/tools/web-data-engine"
              onNavigate={onNavigate}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-[#0B0F17] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Free Web Scraper</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </StudioLink>
          </div>
        </div>
      </section>

      {/* 4-STEP ENGINEERING PROCESS TIMELINE */}
      <section
        ref={processSectionRef}
        className="py-20 md:py-24 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121C]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                Delivery Process
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
                How we go from spec to launch
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
              <GitBranch className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>100% Git repository &amp; IP ownership handoff</span>
            </div>
          </div>

          <div className="relative">
            {/* Horizontal connecting progress line on desktop scroll */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-6 left-[10%] right-[10%] h-[2px] bg-slate-200 dark:bg-white/[0.08] overflow-hidden"
            >
              <div
                className={`h-full w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400 origin-left transition-transform duration-1000 ease-out ${
                  processVisible ? 'scale-x-100' : 'scale-x-0'
                }`}
              />
            </div>

            <div className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {HOMEPAGE_PROCESS_STEPS.map((step, index) => (
                <article
                  key={step.number}
                  style={{
                    transitionDelay: processVisible ? `${index * 90}ms` : '0ms'
                  }}
                  className="p-6 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/75 dark:bg-[#111827]/85 backdrop-blur-md space-y-4 transition-transform duration-500"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-blue-500/30 bg-blue-50 dark:bg-[#0B0F17] font-mono text-sm font-bold text-[var(--accent)] dark:text-blue-400 tabular-nums">
                      {step.number}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Phase {index + 1}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {step.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] text-xs font-mono text-slate-700 dark:text-slate-200">
                    {step.deliverable}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* INSIGHTS & ENGAGEMENT PRICING SECTIONS */}
      <section
        id="insights"
        className="scroll-mt-20 py-20 border-b border-slate-200 dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#0B0F17]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                  Insights &amp; Architecture
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Applied engineering notes
                </h2>
              </div>
              <StudioLink
                href="/work"
                onNavigate={onNavigate}
                className="text-sm font-medium text-[var(--accent)] dark:text-blue-400 hover:underline underline-offset-4 whitespace-nowrap"
              >
                View all case studies →
              </StudioLink>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOMEPAGE_INSIGHTS.map((insight) => (
                <StudioLink
                  key={insight.title}
                  href={insight.href}
                  onNavigate={onNavigate}
                  className="group p-6 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827]/70 backdrop-blur-md hover:border-[var(--accent)] dark:hover:border-blue-400/40 transition-colors flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {insight.category}
                    </span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      {insight.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {insight.summary}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[var(--accent)] dark:text-blue-400">
                    <span>{insight.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </StudioLink>
              ))}
            </div>
          </div>

          <div
            id="pricing"
            className="scroll-mt-24 pt-12 border-t border-slate-200 dark:border-white/[0.08] space-y-8"
          >
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--accent)] dark:text-blue-400">
                Pricing &amp; Engagements
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Transparent engagement models
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOMEPAGE_PRICING_MODELS.map((tier) => (
                <div
                  key={tier.id}
                  className={`p-6 rounded-xl border backdrop-blur-md flex flex-col justify-between gap-6 ${
                    tier.featured
                      ? 'border-[var(--accent)]/60 bg-blue-50/40 dark:bg-[#111827]/90 ring-1 ring-blue-500/20'
                      : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827]/70'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs font-mono text-[var(--accent)] dark:text-blue-400">
                        {tier.cadence}
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {tier.name}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {tier.summary}
                      </p>
                    </div>

                    <ul className="space-y-2 pt-3 border-t border-slate-200/80 dark:border-white/[0.07] text-[13px] text-slate-600 dark:text-slate-300">
                      {tier.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" strokeWidth={2.25} aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <StudioLink
                    href="/contact"
                    onNavigate={onNavigate}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium transition-colors ${
                      tier.featured
                        ? 'bg-[var(--accent)] hover:bg-[#1D4ED8] text-white'
                        : 'border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-900 dark:text-white'
                    }`}
                  >
                    <span>Request Scope &amp; Estimate</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </StudioLink>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* MINIMAL FINAL CTA SECTION */}
      <section className="relative py-20 md:py-24 overflow-hidden bg-white dark:bg-[#0B0F17]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden p-8 sm:p-12 lg:p-14 rounded-2xl border border-slate-200 dark:border-white/[0.09] bg-slate-900 dark:bg-[#111827]/80 text-white backdrop-blur-xl">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-0 w-[420px] h-[420px] rounded-full bg-blue-600/20 blur-[110px]"
            />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-xl space-y-3">
                <p className="text-xs font-mono uppercase tracking-wider text-blue-400">
                  Response within 24 hours
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-white text-balance">
                  Ready to engineer your next system?
                </h2>
                <p className="text-base text-slate-300">
                  Share your architecture brief or product goals and receive concrete engineering notes from our technical lead.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3.5 shrink-0">
                <div className="flex flex-wrap items-center gap-3">
                  <StudioLink
                    href="/contact"
                    onNavigate={onNavigate}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-white hover:bg-slate-100 text-[#0B0F17] transition-colors whitespace-nowrap"
                  >
                    <span>Get Free Consultation</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  </StudioLink>

                  <a
                    href={STUDIO_BRAND.phoneHref}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-white transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 text-blue-400" strokeWidth={1.75} aria-hidden="true" />
                    <span>Call Us</span>
                  </a>
                </div>

                <a
                  href={`mailto:${STUDIO_BRAND.emailPrimary}`}
                  className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 hover:text-white transition-colors pt-0.5"
                >
                  <Mail className="w-3.5 h-3.5 text-blue-400" strokeWidth={1.75} aria-hidden="true" />
                  <span>{STUDIO_BRAND.emailPrimary}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
};
