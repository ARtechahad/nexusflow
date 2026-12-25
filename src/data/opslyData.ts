export const OPSLY_SEO = {
  title: 'Opsly',
  description:
    'Standalone multi-tenant workspace OS for agencies and B2B teams. Run isolated client portals, connected email hubs, department RBAC, deal pipelines, outbound sequences, and BYOK API key vaults.',
  canonical: 'https://almnexus.tech/opsly',
  siteName: 'Opsly',
  favicon: '/opsly-icon.svg',
  image: 'https://almnexus.tech/og-banner.png',
  imageAlt: 'Opsly — All-in-One Company Operations & Client Workspace OS'
} as const;

export interface OpslyFaqItem {
  question: string;
  answer: string;
}

export const OPSLY_FAQS: OpslyFaqItem[] = [
  {
    question: 'What is Opsly?',
    answer:
      'Opsly is a standalone multi-tenant company operations and client workspace OS designed for agencies, consultancies, and B2B service teams. It unifies client portals, connected email hubs, department RBAC, deal pipelines, outbound sequences, and encrypted BYOK API key storage inside one isolated workspace.'
  },
  {
    question: 'How does tenant isolation work in Opsly?',
    answer:
      'Every company and client organization inside Opsly runs inside a scoped tenant boundary. Deliverables, email threads, pipeline records, department permissions, and third-party API keys are strictly partitioned per workspace so client data never crosses between accounts.'
  },
  {
    question: 'What email providers can Opsly connect to?',
    answer:
      'Opsly supports verified custom domains via the Resend API as well as dedicated TLS/STARTTLS SMTP mailboxes. Teams can monitor SPF, DKIM, and DMARC readiness, schedule multi-step follow-up sequences, and triage prospect replies inside the unified Connected Email Hub.'
  },
  {
    question: 'How does the BYOK API Key Vault protect credentials?',
    answer:
      'Teams connect their own Resend, OpenAI, Anthropic, Apollo, Hunter, or Stripe keys per tenant rather than sharing agency-wide credentials. Keys remain scoped to the active workspace with role-restricted visibility and fast rotation controls.'
  },
  {
    question: 'Who builds and operates Opsly?',
    answer:
      'Opsly is engineered and operated by ALM Nexus (https://almnexus.tech). Teams can launch the standalone Opsly OS directly at https://almnexus.tech/opsly or request custom self-hosted deployments and dedicated tenant onboarding through ALM Nexus.'
  }
];

export const OPSLY_FEATURE_LIST = [
  'Isolated multi-tenant Client Portals with deliverable approvals and artifact tracking',
  'Connected Email Hub supporting Resend API and custom TLS/STARTTLS SMTP mailboxes',
  'Department RBAC permission matrix across Engineering, Data Ops, Platform Ops, and Outbound teams',
  'Structured Deal Pipeline board with stage progression from Discovery to Closed Won',
  'Multi-step Outbound Sequences with SPF, DKIM, and DMARC readiness checks',
  'Encrypted BYOK API Key Vault for tenant-scoped provider credentials'
];

export function buildOpslyJsonLdObjects(): Record<string, unknown>[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Opsly',
      alternateName: 'Opsly Workspace OS',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: OPSLY_SEO.canonical,
      description: OPSLY_SEO.description,
      image: OPSLY_SEO.image,
      featureList: OPSLY_FEATURE_LIST,
      publisher: {
        '@type': 'Organization',
        name: 'ALM Nexus',
        url: 'https://almnexus.tech/'
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
        url: OPSLY_SEO.canonical
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: OPSLY_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer
        }
      }))
    }
  ];
}

export type OpslyModuleId =
  | 'portals'
  | 'email'
  | 'rbac'
  | 'pipeline'
  | 'sequences'
  | 'linkedin'
  | 'vault';

export type OpslyPriority = 'High' | 'Medium' | 'Low';
export type OpslyDeliverableStatus = 'Delivered' | 'In Review' | 'Scheduled';

export interface OpslyDeliverable {
  id: string;
  name: string;
  owner: string;
  artifact: string;
  artifactUrl: string;
  priority: OpslyPriority;
  due: string;
  status: OpslyDeliverableStatus;
}

export interface OpslyActivityEvent {
  id: string;
  actor: string;
  action: string;
  target: string;
  time: string;
}

export interface OpslyTenantWorkspace {
  id: string;
  name: string;
  domain: string;
  isolation: string;
  membersCount: number;
  deliverables: OpslyDeliverable[];
  activity: OpslyActivityEvent[];
}

export const INITIAL_OPSLY_WORKSPACES: OpslyTenantWorkspace[] = [
  {
    id: 'ws-northstar',
    name: 'Northstar Commerce',
    domain: 'northstar.io',
    isolation: 'PostgreSQL schema scoped · Dedicated vault',
    membersCount: 14,
    deliverables: [
      {
        id: 'del-1',
        name: 'Authentication & SSO Enforcement',
        owner: 'Engineering',
        artifact: 'PR #118 · Merged',
        artifactUrl: '#live-demo',
        priority: 'High',
        due: 'Dec 18',
        status: 'Delivered'
      },
      {
        id: 'del-2',
        name: 'Executive Billing & Audit Log',
        owner: 'Engineering',
        artifact: 'Staging build 2.4',
        artifactUrl: '#live-demo',
        priority: 'High',
        due: 'Dec 26',
        status: 'In Review'
      },
      {
        id: 'del-3',
        name: 'Customer Role Permission Matrix',
        owner: 'Platform Ops',
        artifact: 'Policy spec v1.3',
        artifactUrl: '#live-demo',
        priority: 'Medium',
        due: 'Dec 28',
        status: 'Delivered'
      },
      {
        id: 'del-4',
        name: 'Production VPC Cutover & Runbook',
        owner: 'Platform Ops',
        artifact: 'Checklist queued',
        artifactUrl: '#live-demo',
        priority: 'Medium',
        due: 'Jan 04',
        status: 'Scheduled'
      }
    ],
    activity: [
      {
        id: 'act-1',
        actor: 'Hannah Lindqvist',
        action: 'commented on',
        target: 'Executive Billing & Audit Log',
        time: '14m ago'
      },
      {
        id: 'act-2',
        actor: 'Platform Ops',
        action: 'verified DNS records for',
        target: 'mail.northstar.io',
        time: '2h ago'
      },
      {
        id: 'act-3',
        actor: 'Engineering',
        action: 'marked Delivered:',
        target: 'Authentication & SSO Enforcement',
        time: 'Yesterday'
      },
      {
        id: 'act-4',
        actor: 'Vault Service',
        action: 'scoped key rotation for',
        target: 'Resend API (Production)',
        time: 'Dec 21'
      }
    ]
  },
  {
    id: 'ws-meridian',
    name: 'Meridian Data Labs',
    domain: 'meridiandata.co',
    isolation: 'Tenant key isolated · SMTP pool active',
    membersCount: 9,
    deliverables: [
      {
        id: 'del-5',
        name: 'Directory Entity-Resolution Job',
        owner: 'Data Ops',
        artifact: '14,200 rows · CSV',
        artifactUrl: '#live-demo',
        priority: 'High',
        due: 'Dec 19',
        status: 'Delivered'
      },
      {
        id: 'del-6',
        name: 'DNS / MX / SMTP Verification Pass',
        owner: 'Data Ops',
        artifact: '98.2% valid rate',
        artifactUrl: '#live-demo',
        priority: 'High',
        due: 'Dec 22',
        status: 'Delivered'
      },
      {
        id: 'del-7',
        name: 'Signed CRM Webhook Sync',
        owner: 'Outbound',
        artifact: 'Sandbox verified',
        artifactUrl: '#live-demo',
        priority: 'Medium',
        due: 'Dec 29',
        status: 'In Review'
      },
      {
        id: 'del-8',
        name: 'Q1 Outbound Warm-Up Schedule',
        owner: 'Outbound',
        artifact: 'Domain ramp plan',
        artifactUrl: '#live-demo',
        priority: 'Low',
        due: 'Jan 06',
        status: 'Scheduled'
      }
    ],
    activity: [
      {
        id: 'act-5',
        actor: 'Marcus Sterling',
        action: 'approved pilot batch on',
        target: 'Directory Entity-Resolution Job',
        time: '38m ago'
      },
      {
        id: 'act-6',
        actor: 'Data Ops',
        action: 'completed MX verification for',
        target: '14,200 corporate addresses',
        time: '5h ago'
      },
      {
        id: 'act-7',
        actor: 'Outbound',
        action: 'moved to review:',
        target: 'Signed CRM Webhook Sync',
        time: 'Yesterday'
      }
    ]
  }
];

export interface OpslyEmailMessage {
  id: string;
  sender: string;
  senderEmail: string;
  company: string;
  subject: string;
  snippet: string;
  body: string;
  time: string;
  folder: 'Replies' | 'Needs Review' | 'Sent';
  unread: boolean;
  replies: { id: string; author: string; text: string; time: string }[];
}

export const INITIAL_OPSLY_EMAILS: OpslyEmailMessage[] = [
  {
    id: 'mail-1',
    sender: 'Hannah Lindqvist',
    senderEmail: 'h.lindqvist@northstar.io',
    company: 'Northstar Commerce',
    subject: 'Re: Staging build review for billing audit log',
    snippet: 'Role scoping looks tight—can we invite our finance lead before Tuesday?',
    body: 'Hi team,\n\nWe walked through the staging build this morning. The department-level RBAC scoping and export ledger look tight. Can we invite our finance lead to the isolated Client Portal before Tuesday so she can sign off prior to VPC cutover?\n\nBest,\nHannah',
    time: '10:24 AM',
    folder: 'Replies',
    unread: true,
    replies: []
  },
  {
    id: 'mail-2',
    sender: 'Marcus Sterling',
    senderEmail: 'm.sterling@meridiandata.co',
    company: 'Meridian Data Labs',
    subject: 'Approved: 14.2k verified B2B records handoff',
    snippet: 'Zero hard bounces on the pilot batch. Ready to activate step 2 sequence.',
    body: 'Confirmed on our side—the pilot batch of verified corporate addresses landed with zero hard bounces in HubSpot. Go ahead and activate Step 2 of the Q1 outbound sequence inside Opsly.\n\nThanks,\nMarcus',
    time: 'Yesterday',
    folder: 'Needs Review',
    unread: true,
    replies: []
  },
  {
    id: 'mail-3',
    sender: 'Operations Desk',
    senderEmail: 'ops@northstar.io',
    company: 'Vektor Freight',
    subject: 'DNS verification complete for mail.vektorfreight.com',
    snippet: 'SPF, DKIM, and DMARC policies verified via Resend API transport.',
    body: 'Domain authentication checks succeeded for mail.vektorfreight.com.\n\n• SPF Record: Verified\n• DKIM 2048-bit: Verified\n• DMARC Policy: p=quarantine\n\nOutbound daily warm-up ramp is ready for scheduling.',
    time: 'Dec 21',
    folder: 'Sent',
    unread: false,
    replies: []
  },
  {
    id: 'mail-4',
    sender: 'Claire Donovan',
    senderEmail: 'c.donovan@heliospay.com',
    company: 'Helios Pay',
    subject: 'Re: BYOK vault isolation documentation',
    snippet: 'Security review cleared the architecture. Let us lock the kickoff date.',
    body: 'Our security team finished reviewing the tenant isolation and BYOK vault architecture doc. Everything cleared review with no open blockers—let us lock the kickoff date inside the pipeline.\n\nClaire',
    time: 'Dec 19',
    folder: 'Replies',
    unread: false,
    replies: []
  }
];

export type OpslyDeptName = 'Engineering' | 'Data Ops' | 'Platform Ops' | 'Outbound';
export type OpslyPermAction = 'Read' | 'Write' | 'Approve' | 'Manage';

export const OPSLY_DEPTS: OpslyDeptName[] = [
  'Engineering',
  'Data Ops',
  'Platform Ops',
  'Outbound'
];

export const OPSLY_PERM_ACTIONS: OpslyPermAction[] = [
  'Read',
  'Write',
  'Approve',
  'Manage'
];

export const INITIAL_OPSLY_RBAC: Record<OpslyDeptName, Record<OpslyPermAction, boolean>> = {
  Engineering: {
    Read: true,
    Write: true,
    Approve: true,
    Manage: false
  },
  'Data Ops': {
    Read: true,
    Write: true,
    Approve: false,
    Manage: false
  },
  'Platform Ops': {
    Read: true,
    Write: true,
    Approve: true,
    Manage: true
  },
  Outbound: {
    Read: true,
    Write: true,
    Approve: false,
    Manage: false
  }
};

export type OpslyDealStage = 'Discovery' | 'Proposal' | 'Negotiation' | 'Closed Won';

export const OPSLY_DEAL_STAGES: OpslyDealStage[] = [
  'Discovery',
  'Proposal',
  'Negotiation',
  'Closed Won'
];

export interface OpslyDeal {
  id: string;
  title: string;
  client: string;
  track: string;
  value: number;
  stage: OpslyDealStage;
}

export const INITIAL_OPSLY_DEALS: OpslyDeal[] = [
  {
    id: 'deal-1',
    title: 'Multi-Tenant Operations Portal',
    client: 'Northstar Commerce',
    track: 'Web & SaaS',
    value: 28000,
    stage: 'Negotiation'
  },
  {
    id: 'deal-2',
    title: 'B2B Lead Dataset & SMTP Verify',
    client: 'Meridian Data Labs',
    track: 'Data Pipeline',
    value: 6500,
    stage: 'Closed Won'
  },
  {
    id: 'deal-3',
    title: 'AI Triage Agent & HubSpot Sync',
    client: 'Vektor Freight',
    track: 'AI Automation',
    value: 14500,
    stage: 'Proposal'
  },
  {
    id: 'deal-4',
    title: 'Mobile Field Dispatch App',
    client: 'Kestrel Energy',
    track: 'iOS & Android',
    value: 32000,
    stage: 'Discovery'
  },
  {
    id: 'deal-5',
    title: 'Grey-Box API Security Audit',
    client: 'Helios Pay',
    track: 'Cybersecurity',
    value: 9200,
    stage: 'Proposal'
  },
  {
    id: 'deal-6',
    title: 'Dedicated Outbound Domain Setup',
    client: 'Cobalt Logistics',
    track: 'Email Hub',
    value: 3800,
    stage: 'Closed Won'
  }
];

export interface OpslySequenceStep {
  id: string;
  order: number;
  title: string;
  delay: string;
  channel: 'Resend API' | 'Custom SMTP' | 'Webhook';
  subject: string;
  openRate: string;
  replyRate: string;
  enabled: boolean;
}

export const INITIAL_OPSLY_SEQUENCE_STEPS: OpslySequenceStep[] = [
  {
    id: 'seq-1',
    order: 1,
    title: 'Intro',
    delay: 'Day 0',
    channel: 'Resend API',
    subject: 'Quick architecture note for {{company}}',
    openRate: '68.4%',
    replyRate: '9.2%',
    enabled: true
  },
  {
    id: 'seq-2',
    order: 2,
    title: 'Case Study',
    delay: '+3 business days',
    channel: 'Custom SMTP',
    subject: 'How {{company}} teams consolidate portals & outbound',
    openRate: '59.1%',
    replyRate: '11.8%',
    enabled: true
  },
  {
    id: 'seq-3',
    order: 3,
    title: 'Follow-Up',
    delay: '+5 business days',
    channel: 'Resend API',
    subject: 'Re: isolated workspace demo for {{company}}',
    openRate: '51.6%',
    replyRate: '7.4%',
    enabled: true
  }
];

export interface OpslyVaultKey {
  id: string;
  provider: string;
  scope: string;
  environment: 'Production' | 'Sandbox';
  maskedValue: string;
  lastUsed: string;
  lastRotated: string;
  status: 'Active' | 'Rotation Due';
}

export const INITIAL_OPSLY_VAULT_KEYS: OpslyVaultKey[] = [
  {
    id: 'key-openai',
    provider: 'OpenAI',
    scope: 'Inbox Intent Triage & Drafting',
    environment: 'Production',
    maskedValue: 'sk-proj-••••••••••••••_triage',
    lastUsed: '4 mins ago',
    lastRotated: 'Dec 08, 2026',
    status: 'Active'
  },
  {
    id: 'key-resend',
    provider: 'Resend',
    scope: 'Transactional & Outbound Mail',
    environment: 'Production',
    maskedValue: 're_••••••••••••••••••••_live',
    lastUsed: '12 mins ago',
    lastRotated: 'Dec 12, 2026',
    status: 'Active'
  },
  {
    id: 'key-apollo',
    provider: 'Apollo',
    scope: 'B2B Account Enrichment',
    environment: 'Sandbox',
    maskedValue: 'ap_••••••••••••••••••••_sync',
    lastUsed: '2 days ago',
    lastRotated: 'Nov 19, 2026',
    status: 'Rotation Due'
  },
  {
    id: 'key-stripe',
    provider: 'Stripe',
    scope: 'Client Retainer Webhooks',
    environment: 'Production',
    maskedValue: 'rk_live_••••••••••••••_ops',
    lastUsed: '46 mins ago',
    lastRotated: 'Dec 02, 2026',
    status: 'Active'
  }
];

export const OPSLY_BENEFITS = [
  {
    id: 'isolation',
    title: 'True Multi-Tenant Isolation',
    description:
      'Every client and company gets a strictly scoped boundary (PostgreSQL schema scoped). Client A never sees Client B’s threads, deals, or keys.'
  },
  {
    id: 'deliverability',
    title: 'Own Your Deliverability & Mail',
    description:
      'Send directly via Resend API or custom TLS/STARTTLS SMTP mailboxes with built-in SPF, DKIM, and DMARC checks.'
  },
  {
    id: 'no-sprawl',
    title: 'Zero SaaS Sprawl & Per-Seat Bloat',
    description:
      'Replace separate portal, CRM, cold-email, and internal wiki subscriptions with one unified operating system.'
  },
  {
    id: 'byok',
    title: 'Bring Your Own Keys (BYOK Vault)',
    description:
      'Plug in tenant-scoped OpenAI, Resend, Apollo, and Stripe keys without exposing credentials across teams.'
  }
] as const;

export const OPSLY_HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create Tenant',
    description: 'Spin up an isolated workspace for your company or client in seconds.'
  },
  {
    step: '02',
    title: 'Connect Email & Keys',
    description: 'Verify custom domain SMTP/Resend and store BYOK API keys securely.'
  },
  {
    step: '03',
    title: 'Assign Department RBAC',
    description: 'Configure exact permissions for Engineering, Data Ops, Platform Ops, and Outbound.'
  },
  {
    step: '04',
    title: 'Deliver & Scale',
    description: 'Manage client deliverables, deals, and outbound sequences from one command center.'
  }
] as const;

export type OpslyLinkedInSampleStatus =
  | 'New'
  | 'Connect Sent'
  | 'Connected'
  | 'Replied'
  | 'Call Booked';

export interface OpslyLinkedInSampleProspect {
  id: string;
  name: string;
  role: string;
  company: string;
  segment: string;
  fitScore: number;
  signal: string;
  note: string;
  linkedinUrl: string;
  status: OpslyLinkedInSampleStatus;
  nextFollowUp?: string;
}

export const INITIAL_OPSLY_LINKEDIN_PROSPECTS: OpslyLinkedInSampleProspect[] = [
  {
    id: 'li-1',
    name: 'Elena Rostova',
    role: 'VP of Operations',
    company: 'Northstar Commerce',
    segment: 'B2B SaaS',
    fitScore: 94,
    signal: 'Hiring 2 client delivery managers and consolidating agency portals',
    note: 'Hi Elena — noticed Northstar is scaling client delivery ops this quarter. Always glad to connect with operators building isolated multi-client workflows.',
    linkedinUrl: 'https://www.linkedin.com',
    status: 'New'
  },
  {
    id: 'li-2',
    name: 'Marcus Sterling',
    role: 'Head of Growth',
    company: 'Meridian Data Labs',
    segment: 'Data Ops',
    fitScore: 89,
    signal: 'Posted about SPF/DKIM hygiene and pairing LinkedIn with email',
    note: 'Hi Marcus — enjoyed your breakdown on pairing domain warm-up with manual LinkedIn touches. Happy to connect and compare notes.',
    linkedinUrl: 'https://www.linkedin.com',
    status: 'Connect Sent',
    nextFollowUp: 'Follow-up (+3d)'
  },
  {
    id: 'li-3',
    name: 'Claire Donovan',
    role: 'Chief of Staff',
    company: 'Helios Pay',
    segment: 'Fintech',
    fitScore: 84,
    signal: 'Preparing Q1 vendor security & BYOK vault review',
    note: 'Thanks for connecting, Claire! Happy to share how Opsly keeps API keys and client threads strictly isolated per tenant if useful.',
    linkedinUrl: 'https://www.linkedin.com',
    status: 'Connected',
    nextFollowUp: 'Follow-up (+7d)'
  }
];

