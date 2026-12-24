import React from 'react';
import { renderToString } from 'react-dom/server';
import { ROUTE_SEO, SITE_ORIGIN } from '../data/studioData';
import { OPSLY_SEO } from '../data/opslyData';
import { buildRouteJsonLdObjects } from '../data/seoSchema';
import {
  isKnownPublicRoute,
  normalizePathname,
  StudioWebsite
} from '../components/studio/StudioWebsite';

function escapeAttr(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildSeoHeadBlock(options: {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  siteName?: string;
  imageAlt?: string;
  faviconHref?: string;
  faviconType?: string;
  faviconSizes?: string;
}): string {
  const title = escapeAttr(options.title);
  const description = escapeAttr(options.description);
  const canonical = escapeAttr(options.canonical);
  const robots = escapeAttr(options.robots);
  const siteName = escapeAttr(options.siteName || 'ALM Nexus');
  const imageAlt = escapeAttr(
    options.imageAlt || 'ALM Nexus — AI, Web & Mobile Software Engineering Agency'
  );
  const faviconHref = escapeAttr(options.faviconHref || '/favicon-96x96.png');
  const faviconType = escapeAttr(options.faviconType || 'image/png');
  const sizesAttr = options.faviconSizes ? ` sizes="${escapeAttr(options.faviconSizes)}"` : '';

  return [
    `<title>${title}</title>`,
    `    <meta name="description" content="${description}" />`,
    `    <meta name="robots" content="${robots}" />`,
    `    <link rel="canonical" href="${canonical}" />`,
    `    <meta property="og:site_name" content="${siteName}" />`,
    `    <meta property="og:url" content="${canonical}" />`,
    `    <meta property="og:title" content="${title}" />`,
    `    <meta property="og:description" content="${description}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:image" content="${SITE_ORIGIN}/og-banner.png" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${imageAlt}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${title}" />`,
    `    <meta name="twitter:description" content="${description}" />`,
    `    <meta name="twitter:image" content="${SITE_ORIGIN}/og-banner.png" />`,
    `    <meta name="twitter:image:alt" content="${imageAlt}" />`,
    `    <link rel="icon" type="${faviconType}"${sizesAttr} href="${faviconHref}" />`,
    `    <link rel="shortcut icon" href="${faviconHref}" />`,
    `    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />`
  ].join('\n');
}

export function renderPublicRouteHtml(
  templateHtml: string,
  rawPath: string
): { html: string; statusCode: number } {
  const normalized = normalizePathname(rawPath);
  const isOpsly = normalized === '/opsly';
  const isKnown = isKnownPublicRoute(normalized);
  const statusCode = isKnown ? 200 : 404;

  const seo = isKnown
    ? ROUTE_SEO[normalized]
    : {
        title: 'Page Not Found | ALM Nexus',
        description: 'The requested URL does not exist on almnexus.tech.',
        canonical: `${SITE_ORIGIN}/`
      };

  const headBlock = buildSeoHeadBlock({
    title: seo.title,
    description: seo.description,
    canonical: seo.canonical,
    robots: isKnown ? 'index, follow' : 'noindex, nofollow',
    siteName: isOpsly ? OPSLY_SEO.siteName : 'ALM Nexus',
    imageAlt: isOpsly ? OPSLY_SEO.imageAlt : undefined,
    faviconHref: isOpsly ? OPSLY_SEO.favicon : '/favicon-96x96.png',
    faviconType: isOpsly ? 'image/svg+xml' : 'image/png',
    faviconSizes: isOpsly ? undefined : '96x96'
  });

  const jsonLdBlock = buildRouteJsonLdObjects(normalized, isKnown)
    .map(
      (obj) =>
        `<script type="application/ld+json" data-route-jsonld="true">${JSON.stringify(obj)}</script>`
    )
    .join('\n    ');

  const renderedMarkup = renderToString(
    <StudioWebsite
      currentPath={normalized}
      isDark={true}
      onToggleTheme={() => {}}
      onNavigate={() => {}}
    />
  );

  let html = templateHtml.replace(
    /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/,
    headBlock
  );
  if (isOpsly) {
    html = html.replace(
      /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="apple-mobile-web-app-title" content="${OPSLY_SEO.siteName}" />`
    );
  }
  html = html.replace('<!--SEO_JSON_LD-->', jsonLdBlock);
  html = html.replace('<!--SSR_OUTLET-->', renderedMarkup);

  return { html, statusCode };
}

export function renderNoIndexAppHtml(templateHtml: string, rawPath: string): string {
  const normalized = normalizePathname(rawPath);
  const headBlock = buildSeoHeadBlock({
    title: 'Opsly',
    description: 'Opsly workspace and client operations portal.',
    canonical: `${SITE_ORIGIN}${normalized}`,
    robots: 'noindex, nofollow',
    siteName: OPSLY_SEO.siteName,
    faviconHref: OPSLY_SEO.favicon,
    faviconType: 'image/svg+xml'
  });

  let html = templateHtml.replace(
    /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/,
    headBlock
  );
  html = html.replace('<!--SEO_JSON_LD-->', '');
  html = html.replace('<!--SSR_OUTLET-->', '');
  return html;
}
