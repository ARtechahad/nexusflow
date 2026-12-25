import crypto from 'node:crypto';
import type pg from 'pg';
import { getDB, getPgPool, saveDB } from '../db';
import { logger } from '../logger';

export type ProspectStatus =
  | 'new'
  | 'connect_sent'
  | 'connected'
  | 'dm_sent'
  | 'replied'
  | 'call_booked'
  | 'not_interested';

export type ActivityChannel = 'linkedin' | 'email' | 'call';

export type ActivityType =
  | 'connect_sent'
  | 'connected'
  | 'dm_sent'
  | 'comment'
  | 'reply'
  | 'call_booked'
  | 'not_interested';

export type TaskStatus = 'open' | 'completed' | 'cancelled';

export interface ProspectRecord {
  id: string;
  tenant_id: string;
  company: string;
  contact_name: string;
  role: string;
  linkedin_url: string;
  company_linkedin_url: string | null;
  email: string | null;
  phone: string | null;
  segment: string;
  fit_score: number;
  signal: string | null;
  source: string;
  status: ProspectStatus;
  created_at: string;
  updated_at: string;
  draft_notes?: {
    connection_note: string;
    dm_note: string;
    follow_up_note: string;
  };
}

export interface OutreachActivityRecord {
  id: string;
  tenant_id: string;
  prospect_id: string;
  actor_user_id: string;
  channel: ActivityChannel;
  type: ActivityType;
  note: string | null;
  created_at: string;
}

export interface OutreachTaskRecord {
  id: string;
  tenant_id: string;
  prospect_id: string;
  assignee_user_id: string | null;
  due_at: string;
  kind: string;
  status: TaskStatus;
  created_at: string;
  completed_at: string | null;
  prospect?: {
    id: string;
    contact_name: string;
    company: string;
    role: string;
    linkedin_url: string;
    status: ProspectStatus;
    fit_score: number;
    segment: string;
  };
}

export interface LinkedInMetrics {
  dailyQueueCompleted: number;
  dailyQueueTarget: number;
  connected: number;
  replied: number;
  callsBooked: number;
  overdueFollowUps: number;
  totalProspects: number;
  openTasks: number;
}

export const DAILY_QUEUE_CAP = 12;

export const LINKEDIN_SYNC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS prospects (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  company VARCHAR(255) NOT NULL,
  contact_name VARCHAR(255) NOT NULL,
  role VARCHAR(255) NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL,
  company_linkedin_url TEXT,
  email VARCHAR(255),
  phone VARCHAR(64),
  segment VARCHAR(128) NOT NULL DEFAULT 'General',
  fit_score INT NOT NULL DEFAULT 70 CHECK (fit_score >= 0 AND fit_score <= 100),
  signal TEXT,
  source VARCHAR(64) NOT NULL DEFAULT 'manual',
  status VARCHAR(32) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'connect_sent', 'connected', 'dm_sent', 'replied', 'call_booked', 'not_interested')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_prospects_tenant_linkedin UNIQUE (tenant_id, linkedin_url)
);
CREATE INDEX IF NOT EXISTS idx_prospects_tenant_status ON prospects(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_prospects_tenant_fit ON prospects(tenant_id, fit_score DESC);

CREATE TABLE IF NOT EXISTS outreach_activities (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  prospect_id VARCHAR(64) NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  actor_user_id VARCHAR(64) NOT NULL,
  channel VARCHAR(24) NOT NULL CHECK (channel IN ('linkedin', 'email', 'call')),
  type VARCHAR(32) NOT NULL
    CHECK (type IN ('connect_sent', 'connected', 'dm_sent', 'comment', 'reply', 'call_booked', 'not_interested')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_outreach_activities_tenant_prospect
  ON outreach_activities(tenant_id, prospect_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_outreach_activities_tenant_created
  ON outreach_activities(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS outreach_tasks (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  prospect_id VARCHAR(64) NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  assignee_user_id VARCHAR(64),
  due_at TIMESTAMPTZ NOT NULL,
  kind VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_outreach_tasks_tenant_status_due
  ON outreach_tasks(tenant_id, status, due_at ASC);

CREATE TABLE IF NOT EXISTS linkedin_lead_events (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(255) NOT NULL,
  event_type VARCHAR(128) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT uq_linkedin_lead_events_idempotency UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_linkedin_lead_events_tenant_received
  ON linkedin_lead_events(tenant_id, received_at DESC);
`;

let schemaReady = false;

export async function ensureLinkedInSyncSchema(pool?: pg.Pool | null): Promise<boolean> {
  const activePool = pool || getPgPool();
  if (!activePool) return false;
  try {
    await activePool.query(LINKEDIN_SYNC_SCHEMA_SQL);
    schemaReady = true;
    logger.info('LinkedIn Sync schema verified (prospects, outreach_activities, outreach_tasks, linkedin_lead_events).', {
      context: 'LinkedInSync'
    });
    return true;
  } catch (err: any) {
    logger.warn(`LinkedIn Sync PostgreSQL schema initialization warning: ${err?.message}`, {
      context: 'LinkedInSync'
    });
    return false;
  }
}

async function getActivePg(): Promise<pg.Pool | null> {
  const pool = getPgPool();
  if (!pool) return null;
  if (!schemaReady) {
    const ok = await ensureLinkedInSyncSchema(pool);
    if (!ok) return null;
  }
  return pool;
}

/**
 * Strictly validates and normalizes LinkedIn URLs (https only, linkedin.com host only).
 * Strips query strings & trailing slashes so duplicate checks are reliable and unsafe schemes are blocked.
 */
export function normalizeLinkedInUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(www\.)?linkedin\.com\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isLinkedInHost = host === 'linkedin.com' || host.endsWith('.linkedin.com');
  if (!isLinkedInHost) {
    return null;
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '/') {
    return null;
  }

  return `https://www.linkedin.com${cleanPath.toLowerCase()}`;
}

export function buildDraftNotes(prospect: {
  contact_name: string;
  company: string;
  role?: string;
  segment?: string;
  signal?: string | null;
}) {
  const firstName = (prospect.contact_name || 'there').trim().split(/\s+/)[0] || 'there';
  const company = (prospect.company || 'your team').trim();
  const signalText = (prospect.signal || '').trim();
  const roleHint = (prospect.role || '').trim();

  const connectionBase = signalText
    ? `Hi ${firstName} — noticed ${signalText} at ${company}. Always glad to connect with fellow leaders${roleHint ? ` in ${roleHint}` : ''}.`
    : `Hi ${firstName} — came across your work at ${company}. Would love to connect and swap notes on scaling operations.`;

  const connection_note =
    connectionBase.length > 295 ? `${connectionBase.slice(0, 292).trim()}...` : connectionBase;

  const dm_note = signalText
    ? `Thanks for connecting, ${firstName}! Saw ${signalText} at ${company}. Teams in ${prospect.segment || 'your space'} usually find consolidating client workflows saves hours each week—happy to share a 2-minute walkthrough if helpful?`
    : `Thanks for connecting, ${firstName}! Curious how ${company} is currently coordinating client delivery and outbound workflows this quarter. Happy to share how similar teams streamline it if that's on your radar.`;

  const follow_up_note = `Hi ${firstName} — quick bump on my note above. No rush at all; if optimizing ${company}'s workflow becomes a priority soon, feel free to reply here or grab a quick 15-min slot.`;

  return { connection_note, dm_note, follow_up_note };
}

export function attachProspectDrafts(row: any): ProspectRecord {
  return attachDrafts(row);
}

function attachDrafts(row: any): ProspectRecord {
  const normalized: ProspectRecord = {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    company: String(row.company || ''),
    contact_name: String(row.contact_name || ''),
    role: String(row.role || ''),
    linkedin_url: String(row.linkedin_url || ''),
    company_linkedin_url: row.company_linkedin_url ? String(row.company_linkedin_url) : null,
    email: row.email ? String(row.email) : null,
    phone: row.phone ? String(row.phone) : null,
    segment: String(row.segment || 'General'),
    fit_score: Number(row.fit_score ?? 70),
    signal: row.signal ? String(row.signal) : null,
    source: String(row.source || 'manual'),
    status: (row.status || 'new') as ProspectStatus,
    created_at: new Date(row.created_at || Date.now()).toISOString(),
    updated_at: new Date(row.updated_at || row.created_at || Date.now()).toISOString()
  };
  normalized.draft_notes = buildDraftNotes(normalized);
  return normalized;
}

function ensureFallbackCollections(db: any) {
  if (!Array.isArray(db.linkedinProspects)) db.linkedinProspects = [];
  if (!Array.isArray(db.linkedinOutreachActivities)) db.linkedinOutreachActivities = [];
  if (!Array.isArray(db.linkedinOutreachTasks)) db.linkedinOutreachTasks = [];
  if (!Array.isArray(db.linkedinLeadEvents)) db.linkedinLeadEvents = [];
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export interface CreateProspectInput {
  company: string;
  contact_name: string;
  role?: string;
  linkedin_url: string;
  company_linkedin_url?: string | null;
  email?: string | null;
  phone?: string | null;
  segment?: string;
  fit_score?: number;
  signal?: string | null;
  source?: string;
  status?: ProspectStatus;
}

export interface ListProspectsParams {
  tenantId: string;
  search?: string;
  status?: string;
  segment?: string;
  dailyBatch?: boolean;
}

export async function listProspects(params: ListProspectsParams): Promise<{
  prospects: ProspectRecord[];
  segments: string[];
}> {
  const { tenantId, search, status, segment, dailyBatch } = params;
  const pgPool = await getActivePg();

  if (pgPool) {
    const conditions: string[] = ['tenant_id = $1'];
    const values: any[] = [tenantId];

    if (dailyBatch) {
      conditions.push(`status IN ('new', 'connected', 'connect_sent', 'dm_sent')`);
    } else if (status && status !== 'all') {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }

    if (segment && segment !== 'all') {
      values.push(segment);
      conditions.push(`segment = $${values.length}`);
    }

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      const idx = values.length;
      conditions.push(
        `(contact_name ILIKE $${idx} OR company ILIKE $${idx} OR role ILIKE $${idx} OR COALESCE(signal, '') ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx})`
      );
    }

    const orderBy = dailyBatch
      ? `CASE status WHEN 'connected' THEN 0 WHEN 'new' THEN 1 WHEN 'connect_sent' THEN 2 ELSE 3 END, fit_score DESC, created_at ASC`
      : `fit_score DESC, updated_at DESC`;

    const limitClause = dailyBatch ? `LIMIT ${DAILY_QUEUE_CAP}` : `LIMIT 500`;

    const [rowsRes, segRes] = await Promise.all([
      pgPool.query(
        `SELECT * FROM prospects WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy} ${limitClause}`,
        values
      ),
      pgPool.query(
        `SELECT DISTINCT segment FROM prospects WHERE tenant_id = $1 AND segment IS NOT NULL AND segment <> '' ORDER BY segment ASC`,
        [tenantId]
      )
    ]);

    return {
      prospects: rowsRes.rows.map(attachDrafts),
      segments: segRes.rows.map((r) => String(r.segment))
    };
  }

  // Fallback JSON DB mode
  const db = getDB();
  ensureFallbackCollections(db);
  const allTenant: any[] = db.linkedinProspects.filter((p: any) => p.tenant_id === tenantId);

  const segmentSet = new Set<string>();
  for (const p of allTenant) {
    if (p.segment) segmentSet.add(String(p.segment));
  }

  let filtered = allTenant.slice();
  if (dailyBatch) {
    filtered = filtered.filter((p) =>
      ['new', 'connected', 'connect_sent', 'dm_sent'].includes(p.status)
    );
  } else if (status && status !== 'all') {
    filtered = filtered.filter((p) => p.status === status);
  }

  if (segment && segment !== 'all') {
    filtered = filtered.filter((p) => p.segment === segment);
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter((p) =>
      [p.contact_name, p.company, p.role, p.signal, p.email]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }

  if (dailyBatch) {
    const priority: Record<string, number> = {
      connected: 0,
      new: 1,
      connect_sent: 2,
      dm_sent: 3
    };
    filtered.sort((a, b) => {
      const pa = priority[a.status] ?? 4;
      const pb = priority[b.status] ?? 4;
      if (pa !== pb) return pa - pb;
      if ((b.fit_score ?? 0) !== (a.fit_score ?? 0)) return (b.fit_score ?? 0) - (a.fit_score ?? 0);
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
    filtered = filtered.slice(0, DAILY_QUEUE_CAP);
  } else {
    filtered.sort((a, b) => {
      if ((b.fit_score ?? 0) !== (a.fit_score ?? 0)) return (b.fit_score ?? 0) - (a.fit_score ?? 0);
      return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
    });
  }

  return {
    prospects: filtered.map(attachDrafts),
    segments: Array.from(segmentSet).sort((a, b) => a.localeCompare(b))
  };
}

export async function getProspectDetail(
  tenantId: string,
  prospectId: string
): Promise<{
  prospect: ProspectRecord;
  activities: OutreachActivityRecord[];
  tasks: OutreachTaskRecord[];
} | null> {
  const pgPool = await getActivePg();
  if (pgPool) {
    const pRes = await pgPool.query(
      `SELECT * FROM prospects WHERE id = $1 AND tenant_id = $2`,
      [prospectId, tenantId]
    );
    if (pRes.rows.length === 0) return null;

    const [actRes, taskRes] = await Promise.all([
      pgPool.query(
        `SELECT * FROM outreach_activities WHERE prospect_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT 100`,
        [prospectId, tenantId]
      ),
      pgPool.query(
        `SELECT * FROM outreach_tasks WHERE prospect_id = $1 AND tenant_id = $2 ORDER BY due_at ASC LIMIT 50`,
        [prospectId, tenantId]
      )
    ]);

    return {
      prospect: attachDrafts(pRes.rows[0]),
      activities: actRes.rows.map((r) => ({
        ...r,
        created_at: new Date(r.created_at).toISOString()
      })),
      tasks: taskRes.rows.map((r) => ({
        ...r,
        due_at: new Date(r.due_at).toISOString(),
        created_at: new Date(r.created_at).toISOString(),
        completed_at: r.completed_at ? new Date(r.completed_at).toISOString() : null
      }))
    };
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const found = db.linkedinProspects.find(
    (p: any) => p.id === prospectId && p.tenant_id === tenantId
  );
  if (!found) return null;

  const activities = db.linkedinOutreachActivities
    .filter((a: any) => a.prospect_id === prospectId && a.tenant_id === tenantId)
    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const tasks = db.linkedinOutreachTasks
    .filter((t: any) => t.prospect_id === prospectId && t.tenant_id === tenantId)
    .sort((a: any, b: any) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());

  return {
    prospect: attachDrafts(found),
    activities,
    tasks
  };
}

export async function createProspect(
  tenantId: string,
  input: CreateProspectInput
): Promise<{ status: 'created' | 'duplicate'; prospect?: ProspectRecord }> {
  const id = generateId('prsp');
  const nowIso = new Date().toISOString();
  const fitScore = Math.max(0, Math.min(100, Math.round(Number(input.fit_score ?? 70))));
  const status: ProspectStatus = input.status || 'new';
  const pgPool = await getActivePg();

  if (pgPool) {
    const res = await pgPool.query(
      `INSERT INTO prospects (
         id, tenant_id, company, contact_name, role, linkedin_url, company_linkedin_url,
         email, phone, segment, fit_score, signal, source, status, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15)
       ON CONFLICT (tenant_id, linkedin_url) DO NOTHING
       RETURNING *`,
      [
        id,
        tenantId,
        input.company,
        input.contact_name,
        input.role || '',
        input.linkedin_url,
        input.company_linkedin_url || null,
        input.email || null,
        input.phone || null,
        input.segment || 'General',
        fitScore,
        input.signal || null,
        input.source || 'manual',
        status,
        nowIso
      ]
    );
    if (res.rows.length === 0) {
      return { status: 'duplicate' };
    }
    return { status: 'created', prospect: attachDrafts(res.rows[0]) };
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const exists = db.linkedinProspects.some(
    (p: any) => p.tenant_id === tenantId && p.linkedin_url === input.linkedin_url
  );
  if (exists) {
    return { status: 'duplicate' };
  }

  const record = {
    id,
    tenant_id: tenantId,
    company: input.company,
    contact_name: input.contact_name,
    role: input.role || '',
    linkedin_url: input.linkedin_url,
    company_linkedin_url: input.company_linkedin_url || null,
    email: input.email || null,
    phone: input.phone || null,
    segment: input.segment || 'General',
    fit_score: fitScore,
    signal: input.signal || null,
    source: input.source || 'manual',
    status,
    created_at: nowIso,
    updated_at: nowIso
  };
  db.linkedinProspects.push(record);
  saveDB(db);
  return { status: 'created', prospect: attachDrafts(record) };
}

export async function deleteProspect(tenantId: string, prospectId: string): Promise<boolean> {
  const pgPool = await getActivePg();
  if (pgPool) {
    const res = await pgPool.query(
      `DELETE FROM prospects WHERE id = $1 AND tenant_id = $2`,
      [prospectId, tenantId]
    );
    return (res.rowCount ?? 0) > 0;
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const before = db.linkedinProspects.length;
  db.linkedinProspects = db.linkedinProspects.filter(
    (p: any) => !(p.id === prospectId && p.tenant_id === tenantId)
  );
  if (db.linkedinProspects.length === before) return false;
  db.linkedinOutreachActivities = db.linkedinOutreachActivities.filter(
    (a: any) => !(a.prospect_id === prospectId && a.tenant_id === tenantId)
  );
  db.linkedinOutreachTasks = db.linkedinOutreachTasks.filter(
    (t: any) => !(t.prospect_id === prospectId && t.tenant_id === tenantId)
  );
  saveDB(db);
  return true;
}

function mapActivityToStatus(type: ActivityType, currentStatus: ProspectStatus): ProspectStatus {
  switch (type) {
    case 'connect_sent':
      return 'connect_sent';
    case 'connected':
      return 'connected';
    case 'dm_sent':
      return 'dm_sent';
    case 'reply':
      return 'replied';
    case 'call_booked':
      return 'call_booked';
    case 'not_interested':
      return 'not_interested';
    case 'comment':
    default:
      return currentStatus;
  }
}

export async function logProspectActivity(params: {
  tenantId: string;
  prospectId: string;
  actorUserId: string;
  channel: ActivityChannel;
  type: ActivityType;
  note?: string | null;
}): Promise<{
  prospect: ProspectRecord;
  activity: OutreachActivityRecord;
  createdTasks: OutreachTaskRecord[];
  handoff: { type: 'deal' | 'email_reply'; id?: string; label: string } | null;
} | null> {
  const { tenantId, prospectId, actorUserId, channel, type, note } = params;
  const now = new Date();
  const nowIso = now.toISOString();
  const activityId = generateId('act');

  const followUpSpecs: Array<{ days: number; kind: string }> =
    type === 'connect_sent'
      ? [
          { days: 3, kind: 'Follow-up (+3d): Check connection acceptance' },
          { days: 7, kind: 'Follow-up (+7d): Second touch or email pivot' }
        ]
      : type === 'dm_sent'
        ? [
            { days: 3, kind: 'Follow-up (+3d): Nudge DM thread' },
            { days: 7, kind: 'Follow-up (+7d): Final value-add bump' }
          ]
        : [];

  const pgPool = await getActivePg();
  let updatedProspect: ProspectRecord | null = null;
  let activityRecord: OutreachActivityRecord | null = null;
  const createdTasks: OutreachTaskRecord[] = [];

  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const existingRes = await client.query(
        `SELECT * FROM prospects WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [prospectId, tenantId]
      );
      if (existingRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const currentProspect = existingRes.rows[0];
      const nextStatus = mapActivityToStatus(type, currentProspect.status as ProspectStatus);

      const actRes = await client.query(
        `INSERT INTO outreach_activities (id, tenant_id, prospect_id, actor_user_id, channel, type, note, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [activityId, tenantId, prospectId, actorUserId, channel, type, note || null, nowIso]
      );
      activityRecord = {
        ...actRes.rows[0],
        created_at: new Date(actRes.rows[0].created_at).toISOString()
      };

      const updRes = await client.query(
        `UPDATE prospects SET status = $1, updated_at = $2 WHERE id = $3 AND tenant_id = $4 RETURNING *`,
        [nextStatus, nowIso, prospectId, tenantId]
      );
      updatedProspect = attachDrafts(updRes.rows[0]);

      // Close open follow-up tasks when prospect responds or opts out
      if (['reply', 'call_booked', 'not_interested'].includes(type)) {
        await client.query(
          `UPDATE outreach_tasks SET status = 'completed', completed_at = $1
           WHERE prospect_id = $2 AND tenant_id = $3 AND status = 'open'`,
          [nowIso, prospectId, tenantId]
        );
      }

      for (const spec of followUpSpecs) {
        const dueIso = new Date(now.getTime() + spec.days * 86400 * 1000).toISOString();
        const taskId = generateId('tsk');
        const tRes = await client.query(
          `INSERT INTO outreach_tasks (id, tenant_id, prospect_id, assignee_user_id, due_at, kind, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,'open',$7) RETURNING *`,
          [taskId, tenantId, prospectId, actorUserId, dueIso, spec.kind, nowIso]
        );
        createdTasks.push({
          ...tRes.rows[0],
          due_at: new Date(tRes.rows[0].due_at).toISOString(),
          created_at: new Date(tRes.rows[0].created_at).toISOString(),
          completed_at: null
        });
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } else {
    const db = getDB();
    ensureFallbackCollections(db);
    const pIdx = db.linkedinProspects.findIndex(
      (p: any) => p.id === prospectId && p.tenant_id === tenantId
    );
    if (pIdx === -1) return null;

    const currentProspect = db.linkedinProspects[pIdx];
    const nextStatus = mapActivityToStatus(type, currentProspect.status as ProspectStatus);
    currentProspect.status = nextStatus;
    currentProspect.updated_at = nowIso;

    activityRecord = {
      id: activityId,
      tenant_id: tenantId,
      prospect_id: prospectId,
      actor_user_id: actorUserId,
      channel,
      type,
      note: note || null,
      created_at: nowIso
    };
    db.linkedinOutreachActivities.push(activityRecord);

    if (['reply', 'call_booked', 'not_interested'].includes(type)) {
      for (const task of db.linkedinOutreachTasks) {
        if (task.prospect_id === prospectId && task.tenant_id === tenantId && task.status === 'open') {
          task.status = 'completed';
          task.completed_at = nowIso;
        }
      }
    }

    for (const spec of followUpSpecs) {
      const dueIso = new Date(now.getTime() + spec.days * 86400 * 1000).toISOString();
      const taskRecord: OutreachTaskRecord = {
        id: generateId('tsk'),
        tenant_id: tenantId,
        prospect_id: prospectId,
        assignee_user_id: actorUserId,
        due_at: dueIso,
        kind: spec.kind,
        status: 'open',
        created_at: nowIso,
        completed_at: null
      };
      db.linkedinOutreachTasks.push(taskRecord);
      createdTasks.push(taskRecord);
    }

    updatedProspect = attachDrafts(currentProspect);
    saveDB(db);
  }

  // Idempotent handoff to Deals (projects) on call_booked or Email reply queue on reply
  let handoff: { type: 'deal' | 'email_reply'; id?: string; label: string } | null = null;
  if (updatedProspect && (type === 'call_booked' || type === 'reply')) {
    try {
      const db = getDB();
      if (!Array.isArray(db.projects)) db.projects = [];
      const sourceMarker = `linkedin_sync:${updatedProspect.id}`;
      const existingDeal = db.projects.find(
        (proj: any) =>
          (proj.tenant_id === tenantId || proj.companyId === tenantId) &&
          proj.sourceRef === sourceMarker
      );

      if (type === 'call_booked') {
        if (!existingDeal) {
          const dealId = generateId('deal');
          db.projects.push({
            id: dealId,
            tenant_id: tenantId,
            companyId: tenantId,
            clientName: updatedProspect.contact_name,
            clientCompany: updatedProspect.company,
            clientEmail: updatedProspect.email || '',
            clientPhone: updatedProspect.phone || '',
            websiteType: updatedProspect.segment || 'B2B Services',
            stage: 'Discovery',
            status: 'active',
            projectValue: 0,
            sourceRef: sourceMarker,
            notes: note || `Booked discovery call from LinkedIn Sync (${updatedProspect.linkedin_url}).`,
            createdAt: nowIso,
            updatedAt: nowIso
          });
          saveDB(db);
          handoff = { type: 'deal', id: dealId, label: 'Handed off to Deals Pipeline' };
        } else {
          handoff = { type: 'deal', id: existingDeal.id, label: 'Already synced to Deals Pipeline' };
        }
      } else if (type === 'reply') {
        handoff = {
          type: 'email_reply',
          id: updatedProspect.id,
          label: updatedProspect.email
            ? `Ready for Email follow-up (${updatedProspect.email})`
            : 'Marked Replied — ready for Email Outreach handoff'
        };
      }
    } catch (handoffErr: any) {
      logger.warn(`LinkedIn Sync handoff warning: ${handoffErr?.message}`, { context: 'LinkedInSync' });
    }
  }

  return {
    prospect: updatedProspect!,
    activity: activityRecord!,
    createdTasks,
    handoff
  };
}

export async function listTasks(params: {
  tenantId: string;
  status?: 'open' | 'completed' | 'cancelled' | 'all';
}): Promise<OutreachTaskRecord[]> {
  const { tenantId, status = 'open' } = params;
  const pgPool = await getActivePg();

  if (pgPool) {
    const conditions = ['t.tenant_id = $1'];
    const values: any[] = [tenantId];
    if (status && status !== 'all') {
      values.push(status);
      conditions.push(`t.status = $${values.length}`);
    }

    const res = await pgPool.query(
      `SELECT t.*, p.contact_name, p.company, p.role, p.linkedin_url, p.status AS prospect_status,
              p.fit_score, p.segment
       FROM outreach_tasks t
       INNER JOIN prospects p ON p.id = t.prospect_id AND p.tenant_id = t.tenant_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE WHEN t.status = 'open' THEN 0 ELSE 1 END,
         t.due_at ASC
       LIMIT 250`,
      values
    );

    return res.rows.map((r) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      prospect_id: r.prospect_id,
      assignee_user_id: r.assignee_user_id,
      due_at: new Date(r.due_at).toISOString(),
      kind: r.kind,
      status: r.status as TaskStatus,
      created_at: new Date(r.created_at).toISOString(),
      completed_at: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      prospect: {
        id: r.prospect_id,
        contact_name: r.contact_name,
        company: r.company,
        role: r.role || '',
        linkedin_url: r.linkedin_url,
        status: r.prospect_status as ProspectStatus,
        fit_score: Number(r.fit_score ?? 70),
        segment: r.segment || 'General'
      }
    }));
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const prospectById = new Map<string, any>();
  for (const p of db.linkedinProspects) {
    if (p.tenant_id === tenantId) prospectById.set(p.id, p);
  }

  return db.linkedinOutreachTasks
    .filter((t: any) => t.tenant_id === tenantId && (status === 'all' || t.status === status))
    .map((t: any) => {
      const p = prospectById.get(t.prospect_id);
      return {
        ...t,
        prospect: p
          ? {
              id: p.id,
              contact_name: p.contact_name,
              company: p.company,
              role: p.role || '',
              linkedin_url: p.linkedin_url,
              status: p.status as ProspectStatus,
              fit_score: Number(p.fit_score ?? 70),
              segment: p.segment || 'General'
            }
          : undefined
      } as OutreachTaskRecord;
    })
    .sort((a: OutreachTaskRecord, b: OutreachTaskRecord) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
    });
}

export async function updateTaskStatus(
  tenantId: string,
  taskId: string,
  status: TaskStatus
): Promise<OutreachTaskRecord | null> {
  const nowIso = status === 'completed' ? new Date().toISOString() : null;
  const pgPool = await getActivePg();

  if (pgPool) {
    const res = await pgPool.query(
      `UPDATE outreach_tasks
       SET status = $1, completed_at = $2
       WHERE id = $3 AND tenant_id = $4
       RETURNING *`,
      [status, nowIso, taskId, tenantId]
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      ...r,
      due_at: new Date(r.due_at).toISOString(),
      created_at: new Date(r.created_at).toISOString(),
      completed_at: r.completed_at ? new Date(r.completed_at).toISOString() : null
    };
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const found = db.linkedinOutreachTasks.find(
    (t: any) => t.id === taskId && t.tenant_id === tenantId
  );
  if (!found) return null;
  found.status = status;
  found.completed_at = nowIso;
  saveDB(db);
  return found as OutreachTaskRecord;
}

export async function getLinkedInMetrics(tenantId: string): Promise<LinkedInMetrics> {
  const now = new Date();
  const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfUtcDayIso = startOfUtcDay.toISOString();
  const nowIso = now.toISOString();

  const pgPool = await getActivePg();
  if (pgPool) {
    const [prospectStats, todayActStats, taskStats] = await Promise.all([
      pgPool.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status IN ('connected','dm_sent','replied','call_booked'))::int AS connected,
           COUNT(*) FILTER (WHERE status IN ('replied','call_booked'))::int AS replied,
           COUNT(*) FILTER (WHERE status = 'call_booked')::int AS calls_booked
         FROM prospects WHERE tenant_id = $1`,
        [tenantId]
      ),
      pgPool.query(
        `SELECT COUNT(DISTINCT prospect_id)::int AS done_today
         FROM outreach_activities
         WHERE tenant_id = $1 AND created_at >= $2`,
        [tenantId, startOfUtcDayIso]
      ),
      pgPool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'open')::int AS open_tasks,
           COUNT(*) FILTER (WHERE status = 'open' AND due_at < $2)::int AS overdue_tasks
         FROM outreach_tasks WHERE tenant_id = $1`,
        [tenantId, nowIso]
      )
    ]);

    return {
      dailyQueueCompleted: Math.min(DAILY_QUEUE_CAP, todayActStats.rows[0]?.done_today ?? 0),
      dailyQueueTarget: DAILY_QUEUE_CAP,
      connected: prospectStats.rows[0]?.connected ?? 0,
      replied: prospectStats.rows[0]?.replied ?? 0,
      callsBooked: prospectStats.rows[0]?.calls_booked ?? 0,
      overdueFollowUps: taskStats.rows[0]?.overdue_tasks ?? 0,
      totalProspects: prospectStats.rows[0]?.total ?? 0,
      openTasks: taskStats.rows[0]?.open_tasks ?? 0
    };
  }

  const db = getDB();
  ensureFallbackCollections(db);
  const tenantProspects = db.linkedinProspects.filter((p: any) => p.tenant_id === tenantId);
  const connected = tenantProspects.filter((p: any) =>
    ['connected', 'dm_sent', 'replied', 'call_booked'].includes(p.status)
  ).length;
  const replied = tenantProspects.filter((p: any) =>
    ['replied', 'call_booked'].includes(p.status)
  ).length;
  const callsBooked = tenantProspects.filter((p: any) => p.status === 'call_booked').length;

  const doneTodaySet = new Set<string>();
  const dayStartMs = startOfUtcDay.getTime();
  for (const act of db.linkedinOutreachActivities) {
    if (act.tenant_id === tenantId && new Date(act.created_at).getTime() >= dayStartMs) {
      doneTodaySet.add(act.prospect_id);
    }
  }

  const openTasksList = db.linkedinOutreachTasks.filter(
    (t: any) => t.tenant_id === tenantId && t.status === 'open'
  );
  const nowMs = now.getTime();
  const overdueFollowUps = openTasksList.filter(
    (t: any) => new Date(t.due_at).getTime() < nowMs
  ).length;

  return {
    dailyQueueCompleted: Math.min(DAILY_QUEUE_CAP, doneTodaySet.size),
    dailyQueueTarget: DAILY_QUEUE_CAP,
    connected,
    replied,
    callsBooked,
    overdueFollowUps,
    totalProspects: tenantProspects.length,
    openTasks: openTasksList.length
  };
}
