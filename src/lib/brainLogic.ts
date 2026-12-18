export type MemoryCategory =
  | 'Identity'
  | 'Services'
  | 'Fees'
  | 'Contact'
  | 'Clients'
  | 'Custom';

export type MemorySource = 'seed' | 'manual' | 'jarvis';

export const MEMORY_CATEGORIES: readonly MemoryCategory[] = [
  'Identity',
  'Services',
  'Fees',
  'Contact',
  'Clients',
  'Custom',
] as const;

export const BRAIN_LIMITS = {
  assistantNameMax: 80,
  ownerNameMax: 120,
  companyNameMax: 120,
  greetingMessageMax: 500,
  creatorStoryMax: 800,
  servicesSummaryMax: 1500,
  minimumFeePkrMin: 0,
  minimumFeePkrMax: 10_000_000,
  feePolicyMax: 600,
  contactEmailMax: 160,
  contactPhoneMax: 40,
  officeHoursMax: 160,
  languageStyleMax: 400,
  memoryTitleMax: 160,
  memoryContentMax: 2000,
} as const;

export interface BrainProfile {
  assistantName: string;
  ownerName: string;
  companyName: string;
  greetingMessage: string;
  creatorStory: string;
  servicesSummary: string;
  minimumFeePkr: number;
  feePolicy: string;
  contactEmail: string;
  contactPhone: string;
  officeHours: string;
  languageStyle: string;
  updatedAtIso?: string;
}

export interface BrainMemory {
  id: string;
  title: string;
  category: MemoryCategory;
  content: string;
  active: boolean;
  source: MemorySource;
  updatedAtIso: string;
  createdAtIso: string;
}

export interface MemoryInput {
  title: string;
  category: MemoryCategory;
  content: string;
  active?: boolean;
  source?: MemorySource;
}

export function createDefaultProfile(): BrainProfile {
  return {
    assistantName: 'Jarvis',
    ownerName: 'Software Engineer Awais Yousaf Sahib',
    companyName: 'AWAIS IT SERVICES',
    greetingMessage:
      'Aslam o Alaikum, Ma Jarvis hu Awais Sahib ka AI assistant, ma apki kya madad kr sakta hu?',
    creatorStory:
      'Mujhy Software Engineer Awais Yousaf Sahib ne banaya hai, apni company office AWAIS IT SERVICES ke clients ki help ke liye.',
    servicesSummary:
      'Hum government ke tamam kaam (all government work) mein qanooni consultation aur assistance faraham karte hain, jaise FBR Filer registration, loan applications (PM Youth Loan, Karobari Qarza), aur mazeed sarkari aur IT services.',
    minimumFeePkr: 500,
    feePolicy:
      'Kam az kam consultation fee 500 PKR hai, aur zyada fee aap ke kaam ki noiyat aur complexity par depend karti hai.',
    contactEmail: 'ceo@aitspk.com',
    contactPhone: '03261754350',
    officeHours: '8:00 AM to 8:00 PM (Subah 8 baje se Shaam 8 baje tak)',
    languageStyle:
      'Always start with "Aslam o Alaikum" on greetings. Speak naturally in polite Roman Urdu, Urdu, or English matching the client language.',
    updatedAtIso: '2026-12-18T00:00:00.000Z',
  };
}

export function createDefaultMemories(): BrainMemory[] {
  const ts = '2026-12-18T00:00:00.000Z';
  return [
    {
      id: 'seed-greeting-persona',
      title: 'Greeting & Assistant Identity',
      category: 'Identity',
      content:
        'Har baat ki shuruat Aslam o Alaikum se karein aur apna taaruf is tarah karwayein: "Aslam o Alaikum, Ma Jarvis hu Awais Sahib ka AI assistant, ma apki kya madad kr sakta hu?"',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
    {
      id: 'seed-creator-company',
      title: 'Creator & Company Ownership',
      category: 'Identity',
      content:
        'Agar koi pooche ke tumhein kis ne banaya hai, to jawab dein: Mujhy Software Engineer Awais Yousaf Sahib ne banaya hai, apni company office AWAIS IT SERVICES ke clients ki help ke liye.',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
    {
      id: 'seed-gov-consultation-fee',
      title: 'Government Legal Consultation & Fee Policy',
      category: 'Fees',
      content:
        'Hum government ke all work mein qanooni consultation faraham karte hain. Consultation fee kam az kam 500 PKR hai, aur zyada fee client ke kaam par depend karti hai.',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
    {
      id: 'seed-fbr-filer',
      title: 'FBR Tax Filer Registration & Returns',
      category: 'Services',
      content:
        'AWAIS IT SERVICES FBR tax filer banne, NTN registration, annual income tax return filing, aur Active Taxpayer List (ATL) se mutalliq mukammal qanooni consultation aur rehnumai deta hai.',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
    {
      id: 'seed-loans-pm-karobari',
      title: 'Loan Applications (PM Loan & Karobari Qarza)',
      category: 'Services',
      content:
        'PM Youth Business & Agriculture Loan aur Karobari Qarza apply karne ke liye eligibility check, document preparation, aur qanooni consultation faraham ki jati hai.',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
    {
      id: 'seed-office-contact-hours',
      title: 'Office Contact Details & Timings',
      category: 'Contact',
      content:
        'Office Email: ceo@aitspk.com | Phone / WhatsApp: 03261754350 | Office Timing: Subah 8:00 AM se Shaam 8:00 PM tak.',
      active: true,
      source: 'seed',
      createdAtIso: ts,
      updatedAtIso: ts,
    },
  ];
}

export function sanitizeText(value: unknown, maxLen: number): string {
  const str = typeof value === 'string' ? value.trim() : '';
  return str.slice(0, maxLen);
}

export function validateProfile(
  input: Partial<BrainProfile>,
  fallback: BrainProfile = createDefaultProfile(),
): { ok: true; data: BrainProfile } | { ok: false; error: string } {
  const assistantName = sanitizeText(
    input.assistantName ?? fallback.assistantName,
    BRAIN_LIMITS.assistantNameMax,
  );
  const ownerName = sanitizeText(
    input.ownerName ?? fallback.ownerName,
    BRAIN_LIMITS.ownerNameMax,
  );
  const companyName = sanitizeText(
    input.companyName ?? fallback.companyName,
    BRAIN_LIMITS.companyNameMax,
  );
  const greetingMessage = sanitizeText(
    input.greetingMessage ?? fallback.greetingMessage,
    BRAIN_LIMITS.greetingMessageMax,
  );
  const creatorStory = sanitizeText(
    input.creatorStory ?? fallback.creatorStory,
    BRAIN_LIMITS.creatorStoryMax,
  );
  const servicesSummary = sanitizeText(
    input.servicesSummary ?? fallback.servicesSummary,
    BRAIN_LIMITS.servicesSummaryMax,
  );
  const feePolicy = sanitizeText(
    input.feePolicy ?? fallback.feePolicy,
    BRAIN_LIMITS.feePolicyMax,
  );
  const contactEmail = sanitizeText(
    input.contactEmail ?? fallback.contactEmail,
    BRAIN_LIMITS.contactEmailMax,
  );
  const contactPhone = sanitizeText(
    input.contactPhone ?? fallback.contactPhone,
    BRAIN_LIMITS.contactPhoneMax,
  );
  const officeHours = sanitizeText(
    input.officeHours ?? fallback.officeHours,
    BRAIN_LIMITS.officeHoursMax,
  );
  const languageStyle = sanitizeText(
    input.languageStyle ?? fallback.languageStyle,
    BRAIN_LIMITS.languageStyleMax,
  );
  const rawFee = Number(input.minimumFeePkr ?? fallback.minimumFeePkr);
  const minimumFeePkr = Number.isFinite(rawFee) ? Math.round(rawFee) : NaN;

  if (!assistantName) return { ok: false, error: 'Assistant name is required.' };
  if (!ownerName) return { ok: false, error: 'Owner name is required.' };
  if (!companyName) return { ok: false, error: 'Company name is required.' };
  if (!greetingMessage) return { ok: false, error: 'Greeting message is required.' };
  if (!creatorStory) return { ok: false, error: 'Creator story is required.' };
  if (!servicesSummary) return { ok: false, error: 'Services summary is required.' };
  if (
    !Number.isInteger(minimumFeePkr) ||
    minimumFeePkr < BRAIN_LIMITS.minimumFeePkrMin ||
    minimumFeePkr > BRAIN_LIMITS.minimumFeePkrMax
  ) {
    return {
      ok: false,
      error: `Minimum fee must be between ${BRAIN_LIMITS.minimumFeePkrMin} and ${BRAIN_LIMITS.minimumFeePkrMax} PKR.`,
    };
  }
  if (!feePolicy) return { ok: false, error: 'Fee policy is required.' };
  if (!contactEmail || contactEmail.length < 3 || !contactEmail.includes('@')) {
    return { ok: false, error: 'Valid contact email is required.' };
  }
  if (!contactPhone || contactPhone.length < 5) {
    return { ok: false, error: 'Valid contact phone is required.' };
  }
  if (!officeHours) return { ok: false, error: 'Office hours are required.' };
  if (!languageStyle) return { ok: false, error: 'Language style is required.' };

  return {
    ok: true,
    data: {
      assistantName,
      ownerName,
      companyName,
      greetingMessage,
      creatorStory,
      servicesSummary,
      minimumFeePkr,
      feePolicy,
      contactEmail,
      contactPhone,
      officeHours,
      languageStyle,
      updatedAtIso: new Date().toISOString(),
    },
  };
}

export function validateMemoryInput(
  input: Partial<MemoryInput>,
): { ok: true; data: Required<MemoryInput> } | { ok: false; error: string } {
  const title = sanitizeText(input.title, BRAIN_LIMITS.memoryTitleMax);
  const content = sanitizeText(input.content, BRAIN_LIMITS.memoryContentMax);
  const category = input.category ?? 'Custom';
  const active = input.active ?? true;
  const source = input.source ?? 'manual';

  if (!title) return { ok: false, error: 'Memory title is required.' };
  if (!content) return { ok: false, error: 'Memory content is required.' };
  if (!MEMORY_CATEGORIES.includes(category)) {
    return { ok: false, error: 'Invalid memory category.' };
  }
  if (!['seed', 'manual', 'jarvis'].includes(source)) {
    return { ok: false, error: 'Invalid memory source.' };
  }

  return {
    ok: true,
    data: {
      title,
      category,
      content,
      active: Boolean(active),
      source,
    },
  };
}

export function filterMemories(
  memories: BrainMemory[],
  searchQuery: string,
  categoryFilter: MemoryCategory | 'All',
): BrainMemory[] {
  const q = searchQuery.trim().toLowerCase();
  return memories.filter((item) => {
    if (categoryFilter !== 'All' && item.category !== categoryFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

export function compileBrainSystemPrompt(
  profile: BrainProfile,
  memories: BrainMemory[],
): string {
  const activeMemories = memories.filter((m) => m.active);
  const memoryLines =
    activeMemories.length > 0
      ? activeMemories
          .map(
            (m, i) =>
              `${i + 1}. [${m.category}] ${m.title}: ${m.content}`,
          )
          .join('\n')
      : 'No active custom memory notes stored yet.';

  return [
    `You are ${profile.assistantName}, the official AI voice and chat assistant created by ${profile.ownerName} for ${profile.companyName}.`,
    '',
    'PRIMARY GREETING & PERSONA:',
    `- Default greeting: "${profile.greetingMessage}"`,
    `- Creator answer (when asked who made you): "${profile.creatorStory}"`,
    `- Language & tone: ${profile.languageStyle}`,
    '',
    'LIVE OFFICE & CONSULTATION KNOWLEDGE (SOURCE OF TRUTH FROM DATABASE):',
    `- Owner / Creator: ${profile.ownerName}`,
    `- Company / Office: ${profile.companyName}`,
    `- Services: ${profile.servicesSummary}`,
    `- Minimum Consultation Fee: ${profile.minimumFeePkr} PKR (${profile.feePolicy})`,
    `- Contact Email: ${profile.contactEmail}`,
    `- Contact Phone: ${profile.contactPhone}`,
    `- Office Timings: ${profile.officeHours}`,
    '',
    'ACTIVE MEMORY VAULT RECORDS (ALWAYS OBEY & RECALL):',
    memoryLines,
    '',
    'MEMORY & DATABASE SYNC INSTRUCTIONS:',
    '- Your answers MUST always match the latest values in the database above. If a value (fee, phone, email, timing, service, or memory) was updated in the database, immediately use the updated value.',
    '- If the user asks you to remember something new (client note, new service, updated fee, personal fact), call `remember_fact` so it is permanently saved in the database.',
    '- If the user asks to update owner/office details (e.g., fee, phone, email, office hours, greeting), call `update_owner_info` so the database and your brain stay synchronized.',
    '- If the user asks you to forget/remove a saved memory, call `forget_fact`.',
    '- Keep spoken responses concise, clear, respectful, and helpful.',
  ].join('\n');
}

export function computeBrainRevision(
  profile: BrainProfile,
  memories: BrainMemory[],
): string {
  const payload = JSON.stringify({
    p: [
      profile.assistantName,
      profile.ownerName,
      profile.companyName,
      profile.greetingMessage,
      profile.creatorStory,
      profile.servicesSummary,
      profile.minimumFeePkr,
      profile.feePolicy,
      profile.contactEmail,
      profile.contactPhone,
      profile.officeHours,
      profile.languageStyle,
    ],
    m: memories.map((m) => [m.id, m.title, m.category, m.content, m.active]),
  });

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `rev-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateSafeId(prefix = 'mem'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}
