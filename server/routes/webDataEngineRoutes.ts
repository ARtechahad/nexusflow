import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  hasDepartmentModuleAccess,
  requireAuth,
  requireCompanyAccess
} from '../middlewares/auth';
import { logger } from '../logger';
import {
  createEngineJobRecord,
  getEngineJobByEngineId,
  listEngineJobs,
  pushEngineRecordToProspects,
  updateEngineJobProgress,
  validatePublicCrawlUrl,
  type EngineCrawlJobStatus
} from '../services/webDataEngineDb';

export const webDataEngineRouter = Router();

/**
 * RBAC guard matching LinkedIn Sync & Email Outreach:
 * - Company Owners (`company_admin`) always have access.
 * - Department Heads & Employees require `email_hub` permission in their active department.
 */
function requireWebDataEngineAccess(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (req.companyRole === 'company_admin' || hasDepartmentModuleAccess(req, 'email_hub')) {
    next();
    return;
  }
  res.status(403).json({
    success: false,
    error:
      'Forbidden: Web Data Engine requires Company Owner access or the Email Outreach department permission.'
  });
}

webDataEngineRouter.use(requireAuth, requireCompanyAccess, requireWebDataEngineAccess);

const DEFAULT_ENGINE_BASE_URL = 'https://almnexus.tech/engine';
const ALLOWED_JOB_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

function getConfiguredEngineBaseUrl(): string {
  const raw = (process.env.WEB_DATA_ENGINE_URL || DEFAULT_ENGINE_BASE_URL).trim();
  const normalized = raw.replace(/\/+$/, '');
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_ENGINE_BASE_URL;
    }
    return normalized;
  } catch {
    return DEFAULT_ENGINE_BASE_URL;
  }
}

async function fetchUpstreamEngineJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 20000
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const baseUrl = getConfiguredEngineBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.headers || {})
      },
      signal: controller.signal
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : null;

    if (!response.ok) {
      const detail =
        (payload && (payload.detail || payload.error || payload.message)) ||
        `Engine returned HTTP ${response.status}.`;
      return {
        ok: false,
        status: response.status,
        error: typeof detail === 'string' ? detail : 'Web Data Engine request failed.'
      };
    }

    if (payload === null) {
      return {
        ok: false,
        status: 502,
        error: 'Web Data Engine returned an empty or non-JSON response.'
      };
    }

    return { ok: true, data: payload as T };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'Request timed out while contacting the ALM Nexus Web Data Engine.'
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach the ALM Nexus Web Data Engine right now.'
    };
  } finally {
    clearTimeout(timer);
  }
}

const ALLOWED_CATEGORIES = new Set([
  'business_emails',
  'personal_emails',
  'phones',
  'whatsapp',
  'socials',
  'directory_profiles',
  'meta_info',
  'images',
  'books',
  'quotes'
]);

const inspectSchema = z.object({
  url: z.string().trim().min(3, 'Enter a target URL.').max(2048)
});

const crawlSchema = z.object({
  url: z.string().trim().min(3, 'Enter a target URL.').max(2048),
  categories: z.array(z.string().trim()).max(20).nullable().optional(),
  max_pages: z.coerce.number().int().min(1).max(20).optional().default(5),
  crawl_profiles: z.boolean().optional().default(false),
  max_profiles: z.coerce.number().int().min(1).max(25).optional().default(10)
});

const pushToProspectsSchema = z.object({
  source_domain: z.string().trim().max(255).optional().default(''),
  segment: z.string().trim().max(128).optional(),
  records: z.array(z.record(z.string(), z.unknown())).min(1).max(200)
});

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    lowered.set(k.trim().toLowerCase(), v);
  }
  for (const key of keys) {
    const val = lowered.get(key.toLowerCase());
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      const first = val.find((item) => String(item || '').trim().length > 0);
      if (first !== undefined) return String(first).trim();
    } else {
      const str = String(val).trim();
      if (str && str !== '—' && str !== '-') return str;
    }
  }
  return '';
}

function extractFirstEmail(raw: string): string | null {
  if (!raw) return null;
  const match = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (!match) return null;
  const candidate = match[0].toLowerCase();
  if (candidate.endsWith('.png') || candidate.endsWith('.jpg') || candidate.endsWith('.svg')) {
    return null;
  }
  return candidate;
}

function extractFirstPhone(raw: string): string | null {
  if (!raw) return null;
  const parts = raw.split(/[;,|]/).map((s) => s.trim()).filter(Boolean);
  const first = parts[0] || raw.trim();
  const cleaned = first.replace(/[^\d+()\s.-]/g, '').trim();
  return cleaned.length >= 7 ? cleaned.slice(0, 64) : null;
}

function extractFirstLinkedInUrl(raw: string): string | null {
  if (!raw) return null;
  const match = raw.match(/https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s,;)"']+/i);
  if (match) return match[0];
  if (/linkedin\.com\//i.test(raw)) return raw.split(/[\s,;]/)[0];
  return null;
}

function domainToBrand(rawUrlOrDomain: string): string {
  if (!rawUrlOrDomain) return '';
  try {
    const withScheme = /^https?:\/\//i.test(rawUrlOrDomain)
      ? rawUrlOrDomain
      : `https://${rawUrlOrDomain}`;
    const host = new URL(withScheme).hostname.toLowerCase().replace(/^www\./, '');
    const stem = host.split('.')[0] || host;
    return stem
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  } catch {
    return '';
  }
}

/**
 * GET /api/web-data-engine/status
 * Checks live health of the ALM Nexus FastAPI engine.
 */
webDataEngineRouter.get('/status', async (_req: AuthenticatedRequest, res: Response) => {
  const start = Date.now();
  const upstream = await fetchUpstreamEngineJson<{ status?: string; engine?: string }>(
    '/health',
    { method: 'GET' },
    6000
  );
  const latencyMs = Date.now() - start;

  if (upstream.ok === false) {
    return res.json({
      success: true,
      online: false,
      status: 'offline',
      engine: 'ALM Nexus Deep Web Data Engine',
      latencyMs,
      error: upstream.error
    });
  }

  const statusValue = String(upstream.data.status || '').toLowerCase();
  const isOnline = statusValue === 'ok' || statusValue === 'healthy';

  return res.json({
    success: true,
    online: isOnline,
    status: statusValue || 'unknown',
    engine: upstream.data.engine || 'ALM Nexus Deep Web Data Engine',
    latencyMs
  });
});

/**
 * POST /api/web-data-engine/inspect
 * Runs Smart URL inspection through the FastAPI engine with strict SSRF validation.
 */
webDataEngineRouter.post('/inspect', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = inspectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Enter a valid public website URL.'
    });
  }

  const check = await validatePublicCrawlUrl(parsed.data.url);
  if (check.ok === false) {
    return res.status(400).json({ success: false, error: check.error });
  }

  const upstream = await fetchUpstreamEngineJson<Record<string, unknown>>(
    '/api/v1/inspect',
    {
      method: 'POST',
      body: JSON.stringify({ url: check.url })
    },
    30000
  );

  if (upstream.ok === false) {
    logger.warn(`Web Data Engine inspect failed (${check.domain}): ${upstream.error}`, {
      context: 'WebDataEngine'
    });
    return res.status(upstream.status).json({
      success: false,
      error: upstream.error
    });
  }

  return res.json({
    success: true,
    data: upstream.data
  });
});

/**
 * POST /api/web-data-engine/crawl
 * Starts a crawl job on the FastAPI engine and logs tenant-scoped job metadata in PostgreSQL.
 */
webDataEngineRouter.post('/crawl', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = crawlSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid crawl configuration.'
    });
  }

  const check = await validatePublicCrawlUrl(parsed.data.url);
  if (check.ok === false) {
    return res.status(400).json({ success: false, error: check.error });
  }

  const rawCategories = parsed.data.categories;
  const filteredCategories = Array.isArray(rawCategories)
    ? Array.from(new Set(rawCategories.filter((c) => ALLOWED_CATEGORIES.has(c))))
    : null;

  const crawlPayload = {
    url: check.url,
    categories: filteredCategories && filteredCategories.length > 0 ? filteredCategories : null,
    max_pages: parsed.data.max_pages,
    crawl_profiles: Boolean(parsed.data.crawl_profiles),
    max_profiles: parsed.data.max_profiles
  };

  const upstream = await fetchUpstreamEngineJson<{ job_id: string; status?: string }>(
    '/api/v1/crawl',
    {
      method: 'POST',
      body: JSON.stringify(crawlPayload)
    },
    25000
  );

  if (upstream.ok === false) {
    return res.status(upstream.status).json({
      success: false,
      error: upstream.error
    });
  }
  if (!upstream.data?.job_id) {
    return res.status(502).json({
      success: false,
      error: 'Engine did not return a job ID.'
    });
  }

  const engineJobId = String(upstream.data.job_id);
  const statusRaw = String(upstream.data.status || 'queued').toLowerCase();
  const status: EngineCrawlJobStatus =
    statusRaw === 'running' || statusRaw === 'completed' || statusRaw === 'failed'
      ? statusRaw
      : 'queued';

  const savedJob = await createEngineJobRecord({
    tenantId: req.companyId!,
    createdByUserId: req.user!.id,
    engineJobId,
    targetUrl: check.url,
    domain: check.domain,
    categories: crawlPayload.categories || [],
    maxPages: crawlPayload.max_pages,
    crawlProfiles: crawlPayload.crawl_profiles,
    maxProfiles: crawlPayload.max_profiles,
    status
  });

  return res.status(201).json({
    success: true,
    job_id: engineJobId,
    status,
    job: savedJob
  });
});

/**
 * GET /api/web-data-engine/jobs
 * Lists real tenant-scoped extraction job history.
 */
webDataEngineRouter.get('/jobs', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const jobs = await listEngineJobs(req.companyId!, limit);
    return res.json({
      success: true,
      jobs
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load extraction history.'
    });
  }
});

/**
 * GET /api/web-data-engine/jobs/:jobId
 * Tenant-verified job status & results polling proxy (persists latest metrics & preview).
 */
webDataEngineRouter.get('/jobs/:jobId', async (req: AuthenticatedRequest, res: Response) => {
  const jobId = String(req.params.jobId || '').trim();
  if (!ALLOWED_JOB_ID_PATTERN.test(jobId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid job ID format.'
    });
  }

  const tenantJob = await getEngineJobByEngineId(req.companyId!, jobId);
  if (!tenantJob) {
    return res.status(404).json({
      success: false,
      error: 'Extraction job not found in this workspace.'
    });
  }

  // Always check upstream for active jobs, and try upstream for completed jobs to fetch full results
  const upstream = await fetchUpstreamEngineJson<{
    job_id?: string;
    status?: string;
    progress?: number;
    pages_crawled?: number;
    total_records?: number;
    results?: Record<string, unknown>[];
    error?: string | null;
  }>(`/api/v1/jobs/${encodeURIComponent(tenantJob.engine_job_id)}`, { method: 'GET' }, 15000);

  if (upstream.ok === false) {
    // Graceful fallback to stored tenant snapshot if upstream expired/restarted
    if (tenantJob.status === 'completed' || tenantJob.status === 'failed') {
      return res.json({
        success: true,
        job_id: tenantJob.engine_job_id,
        status: tenantJob.status,
        progress: tenantJob.progress,
        pages_crawled: tenantJob.pages_crawled,
        total_records: tenantJob.total_records,
        results: tenantJob.results_preview,
        error: tenantJob.error_message,
        fromCache: true,
        job: tenantJob
      });
    }
    return res.status(upstream.status).json({
      success: false,
      error: upstream.error
    });
  }

  const rawStatus = String(upstream.data.status || tenantJob.status).toLowerCase();
  const nextStatus: EngineCrawlJobStatus =
    rawStatus === 'running' || rawStatus === 'completed' || rawStatus === 'failed'
      ? rawStatus
      : 'queued';
  const results = Array.isArray(upstream.data.results) ? upstream.data.results : [];
  const progress = Number.isFinite(Number(upstream.data.progress))
    ? Number(upstream.data.progress)
    : nextStatus === 'completed'
      ? 100
      : tenantJob.progress;
  const pagesCrawled = Number.isFinite(Number(upstream.data.pages_crawled))
    ? Number(upstream.data.pages_crawled)
    : tenantJob.pages_crawled;
  const totalRecords = Number.isFinite(Number(upstream.data.total_records))
    ? Number(upstream.data.total_records)
    : results.length;
  const errorMessage = upstream.data.error ? String(upstream.data.error) : null;

  const updatedJob = await updateEngineJobProgress({
    tenantId: req.companyId!,
    engineJobId: tenantJob.engine_job_id,
    status: nextStatus,
    progress,
    pagesCrawled,
    totalRecords,
    errorMessage,
    resultsPreview: results.length > 0 ? results : undefined
  });

  return res.json({
    success: true,
    job_id: tenantJob.engine_job_id,
    status: nextStatus,
    progress,
    pages_crawled: pagesCrawled,
    total_records: totalRecords,
    results,
    error: errorMessage,
    fromCache: false,
    job: updatedJob || tenantJob
  });
});

/**
 * POST /api/web-data-engine/push-to-prospects
 * 1-Click Opsly Superpower: pushes selected extracted records straight into
 * the tenant's `prospects` table for LinkedIn Sync & Email Outreach,
 * deduplicated by tenant_id + LinkedIn URL / email, tagged `source: "web_data_engine"`.
 */
webDataEngineRouter.post(
  '/push-to-prospects',
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = pushToProspectsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Select at least one extracted record to push.'
      });
    }

    const tenantId = req.companyId!;
    const defaultDomainBrand = domainToBrand(parsed.data.source_domain);
    const defaultSegment = parsed.data.segment || defaultDomainBrand || 'Web Data Engine';

    let inserted = 0;
    let skippedDuplicates = 0;
    let skippedInvalid = 0;
    const insertedProspectIds: string[] = [];

    for (const row of parsed.data.records) {
      const rawEmail = pickString(row, [
        'Business Emails',
        'Personal Emails',
        'email',
        'emails',
        'work_email',
        'contact_email'
      ]);
      const email = extractFirstEmail(rawEmail);

      const rawPhone = pickString(row, [
        'Phone Numbers',
        'phone',
        'phones',
        'whatsapp',
        'WhatsApp',
        'mobile'
      ]);
      const phone = extractFirstPhone(rawPhone);

      const rawLinkedIn = pickString(row, [
        'LinkedIn',
        'linkedin',
        'linkedin_url',
        'profile_url',
        'Official LinkedIn'
      ]);
      const linkedinUrl = extractFirstLinkedInUrl(rawLinkedIn);

      const website = pickString(row, [
        'Official External Website',
        'Website',
        'website',
        'Source Page',
        'source_url',
        'url'
      ]);

      const companyName =
        pickString(row, [
          'Profile / Shop Name',
          'Company',
          'company',
          'company_name',
          'Business Name',
          'organization',
          'Page Title',
          'title'
        ]) ||
        domainToBrand(website) ||
        defaultDomainBrand ||
        (email ? domainToBrand(email.split('@')[1] || '') : '');

      const contactName =
        pickString(row, [
          'Contact Name',
          'contact_name',
          'Author',
          'name',
          'full_name'
        ]) ||
        (email
          ? email
              .split('@')[0]
              .replace(/[._-]+/g, ' ')
              .replace(/\b\w/g, (c) => c.toUpperCase())
          : '') ||
        companyName;

      const role = pickString(row, ['Role', 'role', 'Title', 'job_title', 'Category', 'category']);
      const signalParts = [
        pickString(row, ['Meta Description', 'description', 'Quote', 'notes']),
        website ? `Extracted from ${website}` : ''
      ].filter(Boolean);
      const signal = signalParts.join(' · ').slice(0, 900) || `Extracted via Web Data Engine`;

      if (!companyName && !email && !linkedinUrl) {
        skippedInvalid++;
        continue;
      }

      const fitScore =
        (email ? 45 : 25) + (linkedinUrl ? 30 : 0) + (phone ? 15 : 0) + (companyName ? 10 : 0);

      try {
        const result = await pushEngineRecordToProspects(tenantId, {
          company: (companyName || contactName || 'Unknown Company').slice(0, 255),
          contact_name: (contactName || companyName || 'Web Lead').slice(0, 255),
          role: role.slice(0, 120),
          linkedin_url: linkedinUrl,
          email,
          phone,
          segment: defaultSegment.slice(0, 128),
          fit_score: Math.min(98, fitScore),
          signal
        });

        if (result.status === 'created') {
          inserted++;
          if (result.prospect?.id) insertedProspectIds.push(result.prospect.id);
        } else {
          skippedDuplicates++;
        }
      } catch (err: any) {
        logger.warn(`Push-to-prospects row failed: ${err?.message}`, {
          context: 'WebDataEngine'
        });
        skippedInvalid++;
      }
    }

    return res.json({
      success: true,
      summary: {
        totalSelected: parsed.data.records.length,
        inserted,
        skippedDuplicates,
        skippedInvalid,
        insertedProspectIds
      }
    });
  }
);
