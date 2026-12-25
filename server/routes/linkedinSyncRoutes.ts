import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  hasDepartmentModuleAccess,
  requireAuth,
  requireCompanyAccess
} from '../middlewares/auth';
import {
  createProspect,
  deleteProspect,
  getLinkedInMetrics,
  getProspectDetail,
  listProspects,
  listTasks,
  logProspectActivity,
  normalizeLinkedInUrl,
  updateTaskStatus
} from '../services/linkedinSyncDb';

export const linkedinSyncRouter = Router();

/**
 * RBAC guard for LinkedIn Sync:
 * - Company Owners (`company_admin`) always have full access.
 * - Department Heads & Employees require `email_hub` access in their active department.
 */
function requireLinkedInSyncAccess(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (req.companyRole === 'company_admin' || hasDepartmentModuleAccess(req, 'email_hub')) {
    next();
    return;
  }
  res.status(403).json({
    success: false,
    error: 'Forbidden: LinkedIn Sync requires Company Owner access or the Email Outreach department permission.'
  });
}

linkedinSyncRouter.use(requireAuth, requireCompanyAccess, requireLinkedInSyncAccess);

const prospectStatusEnum = z.enum([
  'new',
  'connect_sent',
  'connected',
  'dm_sent',
  'replied',
  'call_booked',
  'not_interested'
]);

const createProspectSchema = z.object({
  company: z.string().trim().min(1, 'Company name is required.').max(255),
  contact_name: z.string().trim().min(1, 'Contact name is required.').max(255),
  role: z.string().trim().max(255).optional().default(''),
  linkedin_url: z.string().trim().min(5, 'Valid LinkedIn profile URL is required.').max(500),
  company_linkedin_url: z.string().trim().max(500).optional().nullable(),
  email: z.string().trim().email('Please provide a valid email address.').max(255).optional().or(z.literal('')).nullable(),
  phone: z.string().trim().max(64).optional().nullable(),
  segment: z.string().trim().max(128).optional().default('General'),
  fit_score: z.coerce.number().min(0).max(100).optional().default(70),
  signal: z.string().trim().max(1000).optional().nullable(),
  source: z.string().trim().max(64).optional().default('manual'),
  status: prospectStatusEnum.optional().default('new')
});

const activitySchema = z.object({
  channel: z.enum(['linkedin', 'email', 'call']).default('linkedin'),
  type: z.enum([
    'connect_sent',
    'connected',
    'dm_sent',
    'comment',
    'reply',
    'call_booked',
    'not_interested'
  ]),
  note: z.string().trim().max(2000).optional().nullable()
});

const updateTaskSchema = z.object({
  status: z.enum(['open', 'completed', 'cancelled'])
});

const bulkImportSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
  csv: z.string().max(1_000_000).optional()
});

/**
 * Simple RFC-4180 compliant CSV parser for bulk prospect imports.
 */
function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'));
  const result: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length && result.length < 500; r++) {
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        record[headers[c]] = rows[r][c] ?? '';
      }
    }
    result.push(record);
  }
  return result;
}

function pickField(obj: Record<string, unknown>, keys: string[]): string {
  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    lowered.set(k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'), v);
  }
  for (const key of keys) {
    const val = lowered.get(key);
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

/**
 * GET /api/linkedin-sync/prospects
 */
linkedinSyncRouter.get('/prospects', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.companyId!;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const segment = typeof req.query.segment === 'string' ? req.query.segment : undefined;
    const dailyBatch = req.query.dailyBatch === 'true';

    const data = await listProspects({ tenantId, search, status, segment, dailyBatch });
    return res.json({
      success: true,
      prospects: data.prospects,
      segments: data.segments,
      dailyBatch
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load prospects.'
    });
  }
});

/**
 * GET /api/linkedin-sync/prospects/:id
 */
linkedinSyncRouter.get('/prospects/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.companyId!;
    const detail = await getProspectDetail(tenantId, req.params.id);
    if (!detail) {
      return res.status(404).json({ success: false, error: 'Prospect not found.' });
    }
    return res.json({ success: true, ...detail });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load prospect details.'
    });
  }
});

/**
 * POST /api/linkedin-sync/prospects
 */
linkedinSyncRouter.post('/prospects', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = createProspectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid prospect data.'
    });
  }

  const normalizedUrl = normalizeLinkedInUrl(parsed.data.linkedin_url);
  if (!normalizedUrl) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid LinkedIn URL (https://www.linkedin.com/in/...).'
    });
  }

  let normalizedCompanyUrl: string | null = null;
  if (parsed.data.company_linkedin_url) {
    normalizedCompanyUrl = normalizeLinkedInUrl(parsed.data.company_linkedin_url);
    if (!normalizedCompanyUrl) {
      return res.status(400).json({
        success: false,
        error: 'Company LinkedIn URL must be a valid linkedin.com URL.'
      });
    }
  }

  try {
    const result = await createProspect(req.companyId!, {
      company: parsed.data.company,
      contact_name: parsed.data.contact_name,
      role: parsed.data.role,
      linkedin_url: normalizedUrl,
      company_linkedin_url: normalizedCompanyUrl,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
      segment: parsed.data.segment || 'General',
      fit_score: parsed.data.fit_score,
      signal: parsed.data.signal || null,
      source: parsed.data.source || 'manual',
      status: parsed.data.status || 'new'
    });

    if (result.status === 'duplicate') {
      return res.status(409).json({
        success: false,
        error: 'A prospect with this LinkedIn URL already exists in this workspace.'
      });
    }

    return res.status(201).json({
      success: true,
      prospect: result.prospect
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to save prospect.'
    });
  }
});

/**
 * POST /api/linkedin-sync/prospects/import
 * Bulk CSV import (auto-maps headers & deduplicates by normalized linkedin_url).
 */
linkedinSyncRouter.post('/prospects/import', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = bulkImportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'Invalid CSV import payload (max 500 rows per import).'
    });
  }

  const rawRows: Array<Record<string, unknown>> = Array.isArray(parsed.data.rows)
    ? parsed.data.rows
    : parsed.data.csv
      ? parseCsvRows(parsed.data.csv)
      : [];

  if (rawRows.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'No importable prospect rows found. Include a header row and at least one prospect.'
    });
  }

  let inserted = 0;
  let skippedDuplicates = 0;
  let invalidRows = 0;
  const errors: string[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const contactName =
      pickField(row, ['contact_name', 'full_name', 'name', 'contact', 'lead_name']) ||
      [pickField(row, ['first_name']), pickField(row, ['last_name'])].filter(Boolean).join(' ');
    const company = pickField(row, ['company', 'company_name', 'organization', 'account']);
    const role = pickField(row, ['role', 'title', 'job_title', 'position']);
    const rawLinkedIn = pickField(row, ['linkedin_url', 'linkedin', 'profile_url', 'person_linkedin_url', 'url']);
    const rawCompanyLinkedIn = pickField(row, ['company_linkedin_url', 'company_linkedin', 'org_linkedin']);
    const email = pickField(row, ['email', 'work_email', 'email_address']);
    const phone = pickField(row, ['phone', 'phone_number', 'mobile']);
    const segment = pickField(row, ['segment', 'industry', 'icp', 'category']) || 'General';
    const signal = pickField(row, ['signal', 'trigger', 'personalization', 'notes', 'note']);
    const fitScoreRaw = pickField(row, ['fit_score', 'score', 'icp_score']);

    const linkedinUrl = normalizeLinkedInUrl(rawLinkedIn);
    if (!contactName || !company || !linkedinUrl) {
      invalidRows++;
      if (errors.length < 5) {
        errors.push(`Row ${i + 2}: missing required contact name, company, or valid LinkedIn URL.`);
      }
      continue;
    }

    const parsedScore = fitScoreRaw ? Number(fitScoreRaw) : 70;
    const safeScore = Number.isFinite(parsedScore) ? Math.max(0, Math.min(100, Math.round(parsedScore))) : 70;
    const safeEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
    const companyLinkedInUrl = rawCompanyLinkedIn ? normalizeLinkedInUrl(rawCompanyLinkedIn) : null;

    try {
      const outcome = await createProspect(req.companyId!, {
        contact_name: contactName.slice(0, 255),
        company: company.slice(0, 255),
        role: role.slice(0, 255),
        linkedin_url: linkedinUrl,
        company_linkedin_url: companyLinkedInUrl,
        email: safeEmail,
        phone: phone ? phone.slice(0, 64) : null,
        segment: segment.slice(0, 128),
        fit_score: safeScore,
        signal: signal ? signal.slice(0, 1000) : null,
        source: 'csv_import',
        status: 'new'
      });

      if (outcome.status === 'created') {
        inserted++;
      } else {
        skippedDuplicates++;
      }
    } catch {
      invalidRows++;
    }
  }

  return res.json({
    success: true,
    summary: {
      totalRows: rawRows.length,
      inserted,
      skippedDuplicates,
      invalidRows,
      errors
    }
  });
});

/**
 * DELETE /api/linkedin-sync/prospects/:id
 */
linkedinSyncRouter.delete('/prospects/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await deleteProspect(req.companyId!, req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Prospect not found.' });
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to delete prospect.'
    });
  }
});

/**
 * POST /api/linkedin-sync/prospects/:id/activity
 * Logs manual outreach activity, updates status, auto-creates +3d/+7d follow-up tasks,
 * and handles idempotent handoff to Deals / Email on call_booked / reply.
 */
linkedinSyncRouter.post('/prospects/:id/activity', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = activitySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid activity payload.'
    });
  }

  try {
    const result = await logProspectActivity({
      tenantId: req.companyId!,
      prospectId: req.params.id,
      actorUserId: req.user!.id,
      channel: parsed.data.channel,
      type: parsed.data.type,
      note: parsed.data.note || null
    });

    if (!result) {
      return res.status(404).json({ success: false, error: 'Prospect not found.' });
    }

    return res.status(201).json({
      success: true,
      ...result
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to log outreach activity.'
    });
  }
});

/**
 * GET /api/linkedin-sync/tasks
 */
linkedinSyncRouter.get('/tasks', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'open';
    const status =
      rawStatus === 'completed' || rawStatus === 'cancelled' || rawStatus === 'all'
        ? rawStatus
        : 'open';

    const tasks = await listTasks({ tenantId: req.companyId!, status });
    return res.json({ success: true, tasks });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load follow-up tasks.'
    });
  }
});

/**
 * PATCH /api/linkedin-sync/tasks/:id
 */
linkedinSyncRouter.patch('/tasks/:id', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'Invalid task status.'
    });
  }

  try {
    const updated = await updateTaskStatus(req.companyId!, req.params.id, parsed.data.status);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Follow-up task not found.' });
    }
    return res.json({ success: true, task: updated });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to update task.'
    });
  }
});

/**
 * GET /api/linkedin-sync/metrics
 */
linkedinSyncRouter.get('/metrics', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const metrics = await getLinkedInMetrics(req.companyId!);
    return res.json({ success: true, metrics });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load LinkedIn Sync metrics.'
    });
  }
});
