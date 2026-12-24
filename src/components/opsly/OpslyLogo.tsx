import React, { useId } from 'react';

export const OPSLY_LOGO_PATHS = {
  outerTop: 'M15.56 26.01A17.5 17.5 0 0 1 48.44 26.01',
  outerBottom: 'M48.44 37.99A17.5 17.5 0 0 1 15.56 37.99',
  innerRight: 'M38.01 23.09A10.75 10.75 0 0 1 38.01 40.91',
  innerLeft: 'M25.99 40.91A10.75 10.75 0 0 1 25.99 23.09'
} as const;

export type OpslyLogoSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<OpslyLogoSize, { mark: number; textClass: string; gapClass: string }> = {
  sm: { mark: 22, textClass: 'text-[15px]', gapClass: 'gap-2' },
  md: { mark: 28, textClass: 'text-[17px]', gapClass: 'gap-2.5' },
  lg: { mark: 36, textClass: 'text-[22px]', gapClass: 'gap-3' },
  xl: { mark: 68, textClass: 'text-[34px]', gapClass: 'gap-4' }
};

function resolveMarkSize(size: OpslyLogoSize | number): {
  mark: number;
  textClass: string;
  gapClass: string;
} {
  if (typeof size === 'string') {
    return SIZE_MAP[size];
  }
  if (size <= 24) return { mark: size, textClass: 'text-[15px]', gapClass: 'gap-2' };
  if (size <= 32) return { mark: size, textClass: 'text-[17px]', gapClass: 'gap-2.5' };
  if (size <= 48) return { mark: size, textClass: 'text-[22px]', gapClass: 'gap-3' };
  return { mark: size, textClass: 'text-[34px]', gapClass: 'gap-4' };
}

export interface OpslyLogoProps {
  variant?: 'mark' | 'full';
  size?: OpslyLogoSize | number;
  tone?: 'light' | 'auto';
  className?: string;
  wordmarkClassName?: string;
}

export const OpslyLogo: React.FC<OpslyLogoProps> = ({
  variant = 'full',
  size = 'md',
  tone = 'light',
  className = '',
  wordmarkClassName = ''
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `opsly-bg-${uid}`;
  const borderId = `opsly-border-${uid}`;
  const outerId = `opsly-outer-${uid}`;
  const innerId = `opsly-inner-${uid}`;
  const dims = resolveMarkSize(size);

  const svgMark = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={dims.mark}
      height={dims.mark}
      fill="none"
      aria-hidden="true"
      className={variant === 'mark' ? `shrink-0 ${className}` : 'shrink-0'}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#141E33" />
          <stop offset="55%" stopColor="#0B0F17" />
          <stop offset="100%" stopColor="#070A10" />
        </linearGradient>
        <linearGradient id={borderId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
          <stop offset="50%" stopColor="#64748B" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={outerId} x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id={innerId} x1="50" y1="14" x2="14" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="48%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={`url(#${bgId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="1.5"
      />
      <path
        d={OPSLY_LOGO_PATHS.outerTop}
        stroke={`url(#${outerId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path
        d={OPSLY_LOGO_PATHS.outerBottom}
        stroke={`url(#${outerId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path
        d={OPSLY_LOGO_PATHS.innerRight}
        stroke={`url(#${innerId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d={OPSLY_LOGO_PATHS.innerLeft}
        stroke={`url(#${innerId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
    </svg>
  );

  if (variant === 'mark') {
    return svgMark;
  }

  const textColor = tone === 'auto' ? 'text-slate-950 dark:text-white' : 'text-white';

  return (
    <span className={`inline-flex items-center ${dims.gapClass} shrink-0 select-none ${className}`}>
      {svgMark}
      <span
        className={`font-display ${dims.textClass} font-bold tracking-[-0.03em] leading-none whitespace-nowrap ${textColor} ${wordmarkClassName}`}
      >
        Opsly
      </span>
    </span>
  );
};

export const OpslyLogoMark: React.FC<{ size?: OpslyLogoSize | number; className?: string }> = ({
  size = 32,
  className = ''
}) => <OpslyLogo variant="mark" size={size} className={className} />;

export const OpslyWordmark: React.FC<{
  size?: OpslyLogoSize | number;
  compact?: boolean;
  tone?: 'light' | 'auto';
}> = ({ size = 'md', compact = false, tone = 'light' }) => (
  <OpslyLogo variant={compact ? 'mark' : 'full'} size={size} tone={tone} />
);

export function applyOpslyBrowserMeta(title = 'Opsly'): void {
  if (typeof document === 'undefined') return;
  document.title = title;

  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconEl) {
    iconEl.setAttribute('href', '/opsly-icon.svg');
    iconEl.setAttribute('type', 'image/svg+xml');
    iconEl.removeAttribute('sizes');
  } else {
    const link = document.createElement('link');
    link.setAttribute('rel', 'icon');
    link.setAttribute('type', 'image/svg+xml');
    link.setAttribute('href', '/opsly-icon.svg');
    document.head.appendChild(link);
  }

  const shortcutEl = document.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]');
  if (shortcutEl) {
    shortcutEl.setAttribute('href', '/opsly-icon.svg');
  }

  const appTitleEl = document.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-title"]'
  );
  if (appTitleEl) {
    appTitleEl.setAttribute('content', 'Opsly');
  }
}
