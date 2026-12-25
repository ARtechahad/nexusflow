import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type pg from 'pg';
import { getDB, getPgPool, saveDB } from '../db';
import { logger } from '../logger';
import {
  attachProspectDrafts,
  ensureLinkedInSyncSchema,
  normalizeLinkedInUrl,
  type ProspectRecord
} from './linkedinSyncDb';

export type EngineCrawlJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface WebDataEngineJobRecord {
  id: string;
  tenant_id: string;
  created_by_user_id: string;
  engine_job_id: string;
  target_url: string;
  domain: string;
  categories: string[];
  max_pages: number;
  crawl_profiles: boolean;
  max_profiles: number;
  status: EngineCrawlJobStatus;
  progress: number;
  pages_crawled: number;
  total_records: number;
  error_message: string | null;
  results_preview: Record<string, unknown>[];
  created_at: string;
  updated_at: string;
}

export const WEB_DATA_ENGINE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS web_data_engine_jobs (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  created_by_user_id VARCHAR(64) NOT NULL,
  engine_job_id VARCHAR(128) NOT NULL,
  target_url TEXT NOT NULL,
  domain VARCHAR(255) NOT NULL DEFAULT '',
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  max_pages INT NOT NULL DEFAULT 5 CHECK (max_pages >= 1 AND max_pages <= 20),
  crawl_profiles BOOLEAN NOT NULL DEFAULT FALSE,
  max_profiles INT NOT NULL DEFAULT 10 CHECK (max_profiles >= 1 AND max_profiles <= 25),
  status VARCHAR(32) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  progress INT NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  pages_crawled INT NOT NULL DEFAULT 0,
  total_records INT NOT NULL DEFAULT 0,
  error_message TEXT,
  results_preview JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_wde_jobs_tenant_engine_job UNIQUE (tenant_id, engine_job_id)
);
CREATE INDEX IF NOT EXISTS idx_wde_jobs_tenant_created
  ON web_data_engine_jobs(tenant_id, created_at DESC);
`;

let schemaReady = false;
const MAX_STORED_PREVIEW_RECORDS = 150;

export async function ensureWebDataEngineSchema(pool?: pg.Pool | null): Promise<boolean> {
  const activePool = pool || getPgPool();
  if (!activePool) return false;
  try {
    await activePool.query(WEB_DATA_ENGINE_SCHEMA_SQL);
    schemaReady = true;
    logger.info('Web Data Engine schema verified (web_data_engine_jobs).', {
      context: 'WebDataEngine'
    });
    return true;
  } catch (err: any) {
    logger.warn(`Web Data Engine PostgreSQL schema warning: ${err?.message}`, {
      context: 'WebDataEngine'
    });
    return false;
  }
}

async function getActivePg(): Promise<pg.Pool | null> {
  const pool = getPgPool();
  if (!pool) return null;
  if (!schemaReady) {
    const ok = await ensureWebDataEngineSchema(pool);
    if (!ok) return null;
  }
  return pool;
}

function ensureFallbackCollection(db: any) {
  if (!Array.isArray(db.webDataEngineJobs)) db.webDataEngineJobs = [];
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function normalizeJobRow(row: any): WebDataEngineJobRecord {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    created_by_user_id: String(row.created_by_user_id || ''),
    engine_job_id: String(row.engine_job_id),
    target_url: String(row.target_url || ''),
    domain: String(row.domain || ''),
    categories: Array.isArray(row.categories) ? row.categories.map(String) : [],
    max_pages: Number(row.max_pages ?? 5),
    crawl_profiles: Boolean(row.crawl_profiles),
    max_profiles: Number(row.max_profiles ?? 10),
    status: (row.status || 'queued') as EngineCrawlJobStatus,
    progress: Math.max(0, Math.min(100, Number(row.progress ?? 0))),
    pages_crawled: Number(row.pages_crawled ?? 0),
    total_records: Number(row.total_records ?? 0),
    error_message: row.error_message ? String(row.error_message) : null,
    results_preview: Array.isArray(row.results_preview) ? row.results_preview : [],
    created_at: new Date(row.created_at || Date.now()).toISOString(),
    updated_at: new Date(row.updated_at || row.created_at || Date.now()).toISOString()
  };
}

// ==========================================
// STRICT SSRF & PUBLIC URL VALIDATION
// ==========================================

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 127) return true; // Loopback
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && parts[2] === 100) return true;
  if (a === 203 && b === 0 && parts[2] === 113) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isBlockedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
    return true;
  }
  if (ip.startsWith('ff')) return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    return net.isIPv4(mapped) ? isBlockedIpv4(mapped) : true;
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const ver = net.isIP(ip);
  if (ver === 4) return isBlockedIpv4(ip);
  if (ver === 6) return isBlockedIpv6(ip);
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

export async function validatePublicCrawlUrl(rawInput: string): Promise<{
  ok: true;
  url: string;
  domain: string;
} | {
  ok: false;
  error: string;
}> {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'Enter a valid public website URL.' };
  }

  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, error: 'Enter a valid URL (for example, https://example.com).' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs containing credentials are not allowed.' };
  }

  const bareHost = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!bareHost || (!bareHost.includes('.') && !net.isIP(bareHost))) {
    return { ok: false, error: 'Enter a valid public domain name.' };
  }

  if (isBlockedHostname(bareHost)) {
    return { ok: false, error: 'Private, loopback, or internal addresses cannot be crawled.' };
  }

  if (net.isIP(bareHost)) {
    if (isBlockedIp(bareHost)) {
      return { ok: false, error: 'Private, loopback, or internal IP addresses cannot be crawled.' };
    }
  } else {
    try {
      const records = await dns.lookup(bareHost, { all: true, verbatim: true });
      if (!records || records.length === 0) {
        return { ok: false, error: 'Could not resolve that website domain.' };
      }
      for (const rec of records) {
        if (isBlockedIp(rec.address)) {
          return { ok: false, error: 'That domain resolves to a restricted network address.' };
        }
      }
    } catch {
      return { ok: false, error: 'Could not resolve that website domain. Check the URL and retry.' };
    }
  }

  return {
    ok: true,
    url: parsed.toString(),
    domain: parsed.hostname.toLowerCase().replace(/^www\./, '')
  };
}

// ==========================================
// TENANT-SCOPED JOB HISTORY CRUD
// ==========================================

export async function createEngineJobRecord(input: {
  tenantId: string;
  createdByUserId: string;
  engineJobId: string;
  targetUrl: string;
  domain: string;
  categories: string[];
  maxPages: number;
  crawlProfiles: boolean;
  maxProfiles: number;
  status?: EngineCrawlJobStatus;
}): Promise<WebDataEngineJobRecord> {
  const id = generateId('wdej');
  const nowIso = new Date().toISOString();
  const status: EngineCrawlJobStatus = input.status || 'queued';
  const maxPages = Math.max(1, Math.min(20, Math.round(input.maxPages)));
  const maxProfiles = Math.max(1, Math.min(25, Math.round(input.maxProfiles)));
  const safeCategories = Array.isArray(input.categories) ? input.categories.map(String).slice(0, 20) : [];

  const pgPool = await getActivePg();
  if (pgPool) {
    const res = await pgPool.query(
      `INSERT INTO web_data_engine_jobs (
         id, tenant_id, created_by_user_id, engine_job_id, target_url, domain,
         categories, max_pages, crawl_profiles, max_profiles, status, progress,
         pages_crawled, total_records, error_message, results_preview, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,0,0,0,NULL,'[]'::jsonb,$12,$12)
       ON CONFLICT (tenant_id, engine_job_id) DO UPDATE SET updated_at = EXCLUDED.updated_at
       RETURNING *`,
      [
        id,
        input.tenantId,
        input.createdByUserId,
        input.engineJobId,
        input.targetUrl,
        input.domain,
        JSON.stringify(safeCategories),
        maxPages,
        Boolean(input.crawlProfiles),
        maxProfiles,
        status,
        nowIso
      ]
    );
    return normalizeJobRow(res.rows[0]);
  }

  const db = getDB();
  ensureFallbackCollection(db);
  const record: WebDataEngineJobRecord = {
    id,
    tenant_id: input.tenantId,
    created_by_user_id: input.createdByUserId,
    engine_job_id: input.engineJobId,
    target_url: input.targetUrl,
    domain: input.domain,
    categories: safeCategories,
    max_pages: maxPages,
    crawl_profiles: Boolean(input.crawlProfiles),
    max_profiles: maxProfiles,
    status,
    progress: 0,
    pages_crawled: 0,
    total_records: 0,
    error_message: null,
    results_preview: [],
    created_at: nowIso,
    updated_at: nowIso
  };
  db.webDataEngineJobs.unshift(record);
  if (db.webDataEngineJobs.length > 500) {
    db.webDataEngineJobs = db.webDataEngineJobs.slice(0, 500);
  }
  saveDB(db);
  return record;
}

export async function listEngineJobs(
  tenantId: string,
  limit = 50
): Promise<WebDataEngineJobRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const pgPool = await getActivePg();

  if (pgPool) {
    const res = await pgPool.query(
      `SELECT * FROM web_data_engine_jobs
       WHERE tenant_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [tenantId, safeLimit]
    );
    return res.rows.map(normalizeJobRow);
  }

  const db = getDB();
  ensureFallbackCollection(db);
  return db.webDataEngineJobs
    .filter((j: any) => j.tenant_id === tenantId)
    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, safeLimit)
    .map(normalizeJobRow);
}

export async function getEngineJobByEngineId(
  tenantId: string,
  engineJobId: string
): Promise<WebDataEngineJobRecord | null> {
  const pgPool = await getActivePg();
  if (pgPool) {
    const res = await pgPool.query(
      `SELECT * FROM web_data_engine_jobs
       WHERE tenant_id = $1 AND (engine_job_id = $2 OR id = $2)
       LIMIT 1`,
      [tenantId, engineJobId]
    );
    if (res.rows.length === 0) return null;
    return normalizeJobRow(res.rows[0]);
  }

  const db = getDB();
  ensureFallbackCollection(db);
  const found = db.webDataEngineJobs.find(
    (j: any) => j.tenant_id === tenantId && (j.engine_job_id === engineJobId || j.id === engineJobId)
  );
  return found ? normalizeJobRow(found) : null;
}

export async function updateEngineJobProgress(params: {
  tenantId: string;
  engineJobId: string;
  status: EngineCrawlJobStatus;
  progress: number;
  pagesCrawled: number;
  totalRecords: number;
  errorMessage?: string | null;
  resultsPreview?: Record<string, unknown>[];
}): Promise<WebDataEngineJobRecord | null> {
  const nowIso = new Date().toISOString();
  const safeProgress = Math.max(0, Math.min(100, Math.round(params.progress)));
  const previewSlice = Array.isArray(params.resultsPreview)
    ? params.resultsPreview.slice(0, MAX_STORED_PREVIEW_RECORDS)
    : undefined;

  const pgPool = await getActivePg();
  if (pgPool) {
    const res = await pgPool.query(
      `UPDATE web_data_engine_jobs
       SET status = $1,
           progress = $2,
           pages_crawled = $3,
           total_records = $4,
           error_message = $5,
           results_preview = CASE WHEN $6::jsonb IS NULL THEN results_preview ELSE $6::jsonb END,
           updated_at = $7
       WHERE tenant_id = $8 AND engine_job_id = $9
       RETURNING *`,
      [
        params.status,
        safeProgress,
        Math.max(0, Math.round(params.pagesCrawled)),
        Math.max(0, Math.round(params.totalRecords)),
        params.errorMessage ? params.errorMessage.slice(0, 1000) : null,
        previewSlice !== undefined ? JSON.stringify(previewSlice) : null,
        nowIso,
        params.tenantId,
        params.engineJobId
      ]
    );
    if (res.rows.length === 0) return null;
    return normalizeJobRow(res.rows[0]);
  }

  const db = getDB();
  ensureFallbackCollection(db);
  const found = db.webDataEngineJobs.find(
    (j: any) => j.tenant_id === params.tenantId && j.engine_job_id === params.engineJobId
  );
  if (!found) return null;
  found.status = params.status;
  found.progress = safeProgress;
  found.pages_crawled = Math.max(0, Math.round(params.pagesCrawled));
  found.total_records = Math.max(0, Math.round(params.totalRecords));
  found.error_message = params.errorMessage ? params.errorMessage.slice(0, 1000) : null;
  if (previewSlice !== undefined) {
    found.results_preview = previewSlice;
  }
  found.updated_at = nowIso;
  saveDB(db);
  return normalizeJobRow(found);
}

// ==========================================
// DEDUPLICATED PUSH TO PROSPECTS (1-CLICK BRIDGE)
// ==========================================

export interface PushProspectInput {
  company: string;
  contact_name: string;
  role?: string;
  linkedin_url?: string | null;
  company_linkedin_url?: string | null;
  email?: string | null;
  phone?: string | null;
  segment?: string;
  fit_score?: number;
  signal?: string | null;
}

export async function pushEngineRecordToProspects(
  tenantId: string,
  input: PushProspectInput
): Promise<{ status: 'created' | 'duplicate'; reason?: 'linkedin_url' | 'email'; prospect?: ProspectRecord }> {
  const emailClean = input.email ? input.email.trim().toLowerCase() : null;
  const normalizedRealLinkedIn = input.linkedin_url ? normalizeLinkedInUrl(input.linkedin_url) : null;
  const normalizedCompanyLinkedIn = input.company_linkedin_url
    ? normalizeLinkedInUrl(input.company_linkedin_url)
    : null;

  // Preserve prospects' UNIQUE(tenant_id, linkedin_url) constraint without fabricating fake profile URLs.
  // When a scraped lead has no LinkedIn profile URL yet, store a deterministic LinkedIn search key URL.
  let canonicalLinkedInUrl = normalizedRealLinkedIn;
  if (!canonicalLinkedInUrl) {
    const dedupeKeySource = (emailClean || `${input.company}:${input.contact_name}`).toLowerCase();
    const shortHash = crypto.createHash('sha256').update(dedupeKeySource).digest('hex').slice(0, 12);
    const searchToken = encodeURIComponent(input.company || input.contact_name || 'lead');
    canonicalLinkedInUrl = `https://www.linkedin.com/search/results/all/?keywords=${searchToken}&ref=wde-${shortHash}`;
  }

  const nowIso = new Date().toISOString();
  const id = generateId('prsp');
  const fitScore = Math.max(0, Math.min(100, Math.round(Number(input.fit_score ?? 72))));
  const safeEmail =
    emailClean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean) ? emailClean.slice(0, 255) : null;

  const pgPool = getPgPool();
  if (pgPool) {
    const ok = await ensureLinkedInSyncSchema(pgPool);
    if (ok) {
      // Check tenant-scoped duplicate by email OR LinkedIn URL first
      if (safeEmail) {
        const dupEmail = await pgPool.query(
          `SELECT id FROM prospects WHERE tenant_id = $1 AND LOWER(email) = LOWER($2) LIMIT 1`,
          [tenantId, safeEmail]
        );
        if (dupEmail.rows.length > 0) {
          return { status: 'duplicate', reason: 'email' };
        }
      }

      const dupLi = await pgPool.query(
        `SELECT id FROM prospects WHERE tenant_id = $1 AND linkedin_url = $2 LIMIT 1`,
        [tenantId, canonicalLinkedInUrl]
      );
      if (dupLi.rows.length > 0) {
        return { status: 'duplicate', reason: 'linkedin_url' };
      }

      const ins = await pgPool.query(
        `INSERT INTO prospects (
           id, tenant_id, company, contact_name, role, linkedin_url, company_linkedin_url,
           email, phone, segment, fit_score, signal, source, status, created_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'web_data_engine','new',$13,$13)
         ON CONFLICT (tenant_id, linkedin_url) DO NOTHING
         RETURNING *`,
        [
          id,
          tenantId,
          input.company.slice(0, 255),
          input.contact_name.slice(0, 255),
          (input.role || '').slice(0, 255),
          canonicalLinkedInUrl,
          normalizedCompanyLinkedIn,
          safeEmail,
          input.phone ? input.phone.slice(0, 64) : null,
          (input.segment || 'Web Data Engine').slice(0, 128),
          fitScore,
          input.signal ? input.signal.slice(0, 1000) : null,
          nowIso
        ]
      );
      if (ins.rows.length === 0) {
        return { status: 'duplicate', reason: 'linkedin_url' };
      }
      return { status: 'created', prospect: attachProspectDrafts(ins.rows[0]) };
    }
  }

  // Fallback JSON DB mode
  const db = getDB();
  if (!Array.isArray(db.linkedinProspects)) db.linkedinProspects = [];

  if (safeEmail) {
    const existsEmail = db.linkedinProspects.some(
      (p: any) => p.tenant_id === tenantId && p.email && String(p.email).toLowerCase() === safeEmail
    );
    if (existsEmail) {
      return { status: 'duplicate', reason: 'email' };
    }
  }

  const existsLi = db.linkedinProspects.some(
    (p: any) => p.tenant_id === tenantId && p.linkedin_url === canonicalLinkedInUrl
  );
  if (existsLi) {
    return { status: 'duplicate', reason: 'linkedin_url' };
  }

  const record = {
    id,
    tenant_id: tenantId,
    company: input.company.slice(0, 255),
    contact_name: input.contact_name.slice(0, 255),
    role: (input.role || '').slice(0, 255),
    linkedin_url: canonicalLinkedInUrl,
    company_linkedin_url: normalizedCompanyLinkedIn,
    email: safeEmail,
    phone: input.phone ? input.phone.slice(0, 64) : null,
    segment: (input.segment || 'Web Data Engine').slice(0, 128),
    fit_score: fitScore,
    signal: input.signal ? input.signal.slice(0, 1000) : null,
    source: 'web_data_engine',
    status: 'new' as const,
    created_at: nowIso,
    updated_at: nowIso
  };
  db.linkedinProspects.push(record);
  saveDB(db);
  return { status: 'created', prospect: attachProspectDrafts(record) };
}
