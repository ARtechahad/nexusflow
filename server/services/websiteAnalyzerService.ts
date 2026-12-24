import dns from 'node:dns/promises';
import net from 'node:net';

export interface AnalyzedWebsiteData {
  url: string;
  companyName: string;
  description: string;
  logoUrl: string;
  industry: string;
  contactEmail: string;
  socialLinks: string[];
  suggestedDepartments: string[];
  detectedFields: string[];
  missingFields: string[];
}

export type AnalyzeWebsiteResult =
  | { ok: true; data: AnalyzedWebsiteData }
  | { ok: false; error: string };

const MAX_HTML_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 ULA
  if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (ip.startsWith('ff')) return true; // multicast
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isBlockedIpv4(mapped);
    }
    return true;
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) return isBlockedIpv6(ip);
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata.goog' ||
    lower === 'metadata'
  ) {
    return true;
  }
  if (net.isIP(lower)) {
    return isBlockedIp(lower);
  }
  return false;
}

function parseAndNormalizeUrl(rawInput: string): URL | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname || !parsed.hostname.includes('.') && !net.isIP(parsed.hostname)) {
    return null;
  }
  return parsed;
}

async function assertSafePublicUrl(url: URL): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https websites are allowed.');
  }
  if (isBlockedHostname(url.hostname)) {
    throw new Error('That address cannot be analyzed.');
  }
  const bareHost = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(bareHost)) {
    if (isBlockedIp(bareHost)) {
      throw new Error('That address cannot be analyzed.');
    }
    return;
  }
  const records = await dns.lookup(bareHost, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve that website domain.');
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('That address cannot be analyzed.');
    }
  }
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return (await response.text()).slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          const allowed = value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes)));
          if (allowed.byteLength > 0) chunks.push(allowed);
          break;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function fetchSafeHtml(initialUrl: URL): Promise<{ html: string; finalUrl: URL }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = initialUrl;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafePublicUrl(currentUrl);

      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error('Website returned an incomplete redirect.');
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          throw new Error('Website returned an invalid redirect.');
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        throw new Error(`Website responded with status ${res.status}.`);
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('text/plain')
      ) {
        throw new Error('That URL does not point to an HTML web page.');
      }

      const html = await readLimitedText(res, MAX_HTML_BYTES);
      return { html, finalUrl: currentUrl };
    }

    throw new Error('Website redirected too many times.');
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('The website took too long to respond.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeHtmlEntities(raw: string): string {
  return (raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 1114111 ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 1114111 ? String.fromCodePoint(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tagStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tagStr)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    if (!(key in attrs)) {
      attrs[key] = decodeHtmlEntities(val);
    }
  }
  return attrs;
}

function extractMetaMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const metaRegex = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = parseAttributes(match[0]);
    const key = (attrs.property || attrs.name || attrs['http-equiv'] || '').toLowerCase();
    const content = attrs.content;
    if (key && content && !map.has(key)) {
      map.set(key, content);
    }
  }
  return map;
}

function resolveSafeHttpUrl(raw: string | undefined, baseUrl: URL): string {
  if (!raw) return '';
  const cleaned = raw.trim();
  if (!cleaned || /^javascript:|^data:|^vbscript:/i.test(cleaned)) return '';
  try {
    const resolved = new URL(cleaned, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return '';
    return resolved.toString();
  } catch {
    return '';
  }
}

function extractIconUrl(html: string, baseUrl: URL): string {
  const candidates: { score: number; url: string }[] = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    const attrs = parseAttributes(match[0]);
    const rel = (attrs.rel || '').toLowerCase();
    const href = attrs.href;
    if (!href) continue;
    const resolved = resolveSafeHttpUrl(href, baseUrl);
    if (!resolved) continue;

    if (rel.includes('apple-touch-icon')) {
      candidates.push({ score: 100, url: resolved });
    } else if (rel === 'icon' || rel.includes('icon')) {
      const type = (attrs.type || '').toLowerCase();
      const sizes = attrs.sizes || '';
      let score = 60;
      if (type.includes('svg') || resolved.toLowerCase().endsWith('.svg')) score = 95;
      else if (type.includes('png') || resolved.toLowerCase().endsWith('.png')) score = 85;
      if (/\b(96|128|144|180|192|256|512)x/i.test(sizes)) score += 10;
      if (resolved.toLowerCase().endsWith('.ico')) score = 40;
      candidates.push({ score, url: resolved });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url || '';
}

function extractJsonLdNodes(html: string): Record<string, any>[] {
  const nodes: Record<string, any>[] = [];
  const scriptRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const stack: any[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (stack.length > 0) {
        const current = stack.pop();
        if (!current || typeof current !== 'object') continue;
        nodes.push(current);
        if (Array.isArray(current['@graph'])) {
          stack.push(...current['@graph']);
        }
      }
    } catch {
      // Skip malformed JSON-LD block
    }
  }
  return nodes;
}

function cleanTitleBrand(rawTitle: string): string {
  const cleaned = decodeHtmlEntities(rawTitle);
  if (!cleaned) return '';
  const parts = cleaned.split(/\s*(?:—|–|\||:| - )\s*/);
  const first = parts[0]?.trim() || cleaned;
  return first.length >= 2 && first.length <= 60 ? first : cleaned.slice(0, 60).trim();
}

function domainToReadableName(hostname: string): string {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const primary = host.split('.')[0] || host;
  return primary
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function extractVisibleText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).slice(0, 12000);
}

function extractContactEmail(html: string, jsonLdNodes: Record<string, any>[]): string {
  const isUsable = (email: string) => {
    const lower = email.toLowerCase();
    return (
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower) &&
      !lower.includes('example.com') &&
      !lower.includes('sentry.io') &&
      !lower.includes('wixpress.com') &&
      !lower.startsWith('noreply@') &&
      !lower.startsWith('no-reply@')
    );
  };

  for (const node of jsonLdNodes) {
    if (typeof node.email === 'string') {
      const cleaned = node.email.replace(/^mailto:/i, '').trim();
      if (isUsable(cleaned)) return cleaned;
    }
  }

  const mailtoRegex = /href\s*=\s*["']mailto:([^"'?#]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = mailtoRegex.exec(html)) !== null) {
    const candidate = decodeHtmlEntities(match[1]).trim();
    if (isUsable(candidate)) return candidate;
  }

  return '';
}

function extractSocialLinks(
  html: string,
  jsonLdNodes: Record<string, any>[],
  baseUrl: URL
): string[] {
  const allowedDomains = [
    'linkedin.com',
    'x.com',
    'twitter.com',
    'github.com',
    'instagram.com',
    'youtube.com',
    'facebook.com'
  ];
  const found = new Set<string>();

  const maybeAdd = (raw: string) => {
    const resolved = resolveSafeHttpUrl(raw, baseUrl);
    if (!resolved) return;
    try {
      const u = new URL(resolved);
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (allowedDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
        found.add(u.toString());
      }
    } catch {
      // Ignore invalid URL
    }
  };

  for (const node of jsonLdNodes) {
    const sameAs = node.sameAs;
    if (typeof sameAs === 'string') maybeAdd(sameAs);
    if (Array.isArray(sameAs)) {
      sameAs.forEach((s) => {
        if (typeof s === 'string') maybeAdd(s);
      });
    }
  }

  const hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    if (found.size >= 8) break;
    maybeAdd(match[1]);
  }

  return Array.from(found).slice(0, 8);
}

function classifyIndustry(corpus: string): string {
  const text = corpus.toLowerCase();
  const buckets: { industry: string; keywords: string[]; weight?: number }[] = [
    {
      industry: 'Digital Agency & Consulting',
      keywords: [
        'software agency',
        'engineering agency',
        'digital agency',
        'consulting',
        'consultancy',
        'client work',
        'web design agency',
        'marketing agency',
        'seo agency',
        'branding agency',
        'full-service agency',
        'development agency'
      ],
      weight: 2
    },
    {
      industry: 'Software & Technology',
      keywords: [
        'software',
        'saas',
        'api',
        'platform',
        'mobile app',
        'web app',
        'ai ',
        'artificial intelligence',
        'automation',
        'cloud',
        'developer',
        'engineering',
        'ios',
        'android',
        'react',
        'next.js',
        'cybersecurity'
      ]
    },
    {
      industry: 'Logistics & Supply Chain',
      keywords: ['logistics', 'freight', 'supply chain', 'shipping', 'warehousing', 'fleet', 'dispatch', 'cargo']
    },
    {
      industry: 'Financial Services',
      keywords: ['fintech', 'financial', 'banking', 'payments', 'accounting', 'wealth', 'insurance', 'payroll', 'tax ']
    },
    {
      industry: 'E-Commerce & Retail',
      keywords: ['e-commerce', 'ecommerce', 'shopify', 'retail', 'online store', 'checkout', 'merchandise', 'dtc']
    },
    {
      industry: 'Healthcare & Biotech',
      keywords: ['healthcare', 'health care', 'biotech', 'medical', 'clinical', 'patient', 'telehealth', 'pharma', 'hospital']
    }
  ];

  let bestIndustry = '';
  let bestScore = 0;
  for (const bucket of buckets) {
    let score = 0;
    const multiplier = bucket.weight ?? 1;
    for (const kw of bucket.keywords) {
      if (text.includes(kw)) {
        score += multiplier;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndustry = bucket.industry;
    }
  }

  return bestScore >= 2 ? bestIndustry : '';
}

function suggestDepartmentsFromText(corpus: string): string[] {
  const text = corpus.toLowerCase();
  const suggested: string[] = [];
  const add = (dept: string) => {
    if (!suggested.includes(dept)) suggested.push(dept);
  };

  const hasTech =
    /\b(software|api|app|mobile|web|saas|ai|automation|cloud|platform|engineering|nextjs|react|flutter)\b/.test(
      text
    );
  const hasSales = /\b(sales|crm|lead|leads|outbound|pipeline|b2b|prospect|outreach|revenue)\b/.test(
    text
  );
  const hasDesign = /\b(design|ui|ux|brand|branding|creative|figma|prototype|product design)\b/.test(
    text
  );
  const hasSupport = /\b(support|helpdesk|customer success|onboarding|sla|ticket|client portal)\b/.test(
    text
  );
  const hasData = /\b(data pipeline|lead data|dataset|analytics|scraping|data intelligence|enrichment)\b/.test(
    text
  );
  const hasSecurity = /\b(cybersecurity|security audit|pentest|soc 2|compliance|infosec|zero trust)\b/.test(
    text
  );

  if (hasTech) {
    add('Engineering');
    add('Operations');
  }
  if (hasSales) {
    add('Sales');
  }
  if (hasData) {
    add('Data Ops');
  }
  if (hasDesign) {
    add('Design');
  }
  if (hasSupport) {
    add('Support');
  }
  if (hasSecurity) {
    add('Security');
  }

  return suggested.slice(0, 5);
}

export async function analyzeWebsiteUrl(rawUrl: string): Promise<AnalyzeWebsiteResult> {
  const parsed = parseAndNormalizeUrl(rawUrl);
  if (!parsed) {
    return {
      ok: false,
      error: 'Please enter a valid public website URL (e.g., https://yourcompany.com).'
    };
  }

  let html = '';
  let finalUrl = parsed;
  try {
    const result = await fetchSafeHtml(parsed);
    html = result.html;
    finalUrl = result.finalUrl;
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "Couldn't reach that site automatically."
    };
  }

  const meta = extractMetaMap(html);
  const jsonLdNodes = extractJsonLdNodes(html);

  const orgNode = jsonLdNodes.find((n) => {
    const t = Array.isArray(n['@type']) ? n['@type'].join(' ') : String(n['@type'] || '');
    return /organization|corporation|company|localbusiness/i.test(t);
  });
  const siteNode = jsonLdNodes.find((n) => {
    const t = Array.isArray(n['@type']) ? n['@type'].join(' ') : String(n['@type'] || '');
    return /website|softwareapplication/i.test(t);
  });

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';

  const extractedName =
    (typeof orgNode?.name === 'string' && orgNode.name.trim()) ||
    meta.get('og:site_name') ||
    (typeof siteNode?.name === 'string' && siteNode.name.trim()) ||
    cleanTitleBrand(rawTitle) ||
    '';

  const companyName = extractedName || domainToReadableName(finalUrl.hostname);
  const hasRealCompanyName = Boolean(extractedName);

  const description = (
    (typeof orgNode?.description === 'string' && orgNode.description.trim()) ||
    meta.get('description') ||
    meta.get('og:description') ||
    meta.get('twitter:description') ||
    ''
  ).slice(0, 320);

  let logoRaw = '';
  if (typeof orgNode?.logo === 'string') {
    logoRaw = orgNode.logo;
  } else if (orgNode?.logo && typeof orgNode.logo === 'object' && typeof orgNode.logo.url === 'string') {
    logoRaw = orgNode.logo.url;
  }
  const logoUrl =
    resolveSafeHttpUrl(logoRaw, finalUrl) ||
    extractIconUrl(html, finalUrl) ||
    resolveSafeHttpUrl(meta.get('og:image'), finalUrl) ||
    '';

  const visibleText = extractVisibleText(html);
  const analysisCorpus = `${companyName} ${rawTitle} ${description} ${visibleText}`.slice(0, 14000);

  const industry = classifyIndustry(analysisCorpus);
  const contactEmail = extractContactEmail(html, jsonLdNodes);
  const socialLinks = extractSocialLinks(html, jsonLdNodes, finalUrl);
  const suggestedDepartments = suggestDepartmentsFromText(analysisCorpus);

  const detectedFields: string[] = [];
  const missingFields: string[] = [];

  if (hasRealCompanyName) detectedFields.push('companyName');
  else missingFields.push('companyName');

  if (description) detectedFields.push('description');
  else missingFields.push('description');

  if (logoUrl) detectedFields.push('logoUrl');
  else missingFields.push('logoUrl');

  if (industry) detectedFields.push('industry');
  else missingFields.push('industry');

  if (suggestedDepartments.length > 0) detectedFields.push('departments');
  else missingFields.push('departments');

  // Public websites rarely expose exact headcount cleanly in metadata
  missingFields.push('companySize');

  if (contactEmail) detectedFields.push('contactEmail');
  if (socialLinks.length > 0) detectedFields.push('socialLinks');

  return {
    ok: true,
    data: {
      url: finalUrl.toString(),
      companyName,
      description,
      logoUrl,
      industry,
      contactEmail,
      socialLinks,
      suggestedDepartments,
      detectedFields,
      missingFields
    }
  };
}
