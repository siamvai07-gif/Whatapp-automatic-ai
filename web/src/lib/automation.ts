/**
 * Automation matching + lead-extraction logic.
 * Shared behavior with the worker engine (mirrored + unit-tested in both places).
 */

export type MatchType = 'contains' | 'exact' | 'starts_with' | 'regex' | 'any';

export interface KeywordRuleLike {
  trigger_keywords: string[];
  match_type: MatchType;
}

export function matchesRule(rule: KeywordRuleLike, text: string): boolean {
  const incoming = (text || '').trim().toLowerCase();
  if (!incoming) return rule.match_type === 'any';
  if (rule.match_type === 'any') return true;
  const keywords = (rule.trigger_keywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (!keywords.length) return false;

  for (const kw of keywords) {
    switch (rule.match_type) {
      case 'exact':
        if (incoming === kw) return true;
        break;
      case 'starts_with':
        if (incoming.startsWith(kw)) return true;
        break;
      case 'regex':
        try {
          if (new RegExp(kw, 'i').test(text)) return true;
        } catch {
          /* invalid regex never matches */
        }
        break;
      case 'contains':
      default:
        if (incoming.includes(kw)) return true;
    }
  }
  return false;
}

export interface ExtractedLead {
  phone?: string;
  email?: string;
}

const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{3,4}/g;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function extractLeads(text: string): ExtractedLead[] {
  const out: ExtractedLead[] = [];
  if (!text) return out;
  const emails = text.match(EMAIL_RE) || [];
  for (const e of emails.slice(0, 5)) out.push({ email: e.toLowerCase() });

  const phones = text.match(PHONE_RE) || [];
  for (const raw of phones.slice(0, 5)) {
    const digits = raw.replace(/[^\d+]/g, '');
    const normalized = digits.startsWith('+') ? digits : `+${digits}`;
    // Require at least 8 digits to avoid counting random numbers/dates
    if (normalized.replace(/\D/g, '').length >= 8) out.push({ phone: normalized });
  }
  return out;
}

export function buildAiSystemPrompt(custom: string | null | undefined, businessName: string): string {
  const base =
    custom?.trim() ||
    `You are a helpful WhatsApp assistant for "${businessName}". Reply conversationally, keep answers concise (under 120 words), use the customer's language, and be friendly and professional.`;
  return base;
}

export const FEATURE_KEYS = [
  'auto_reply',
  'keyword_reply',
  'welcome_message',
  'ai_replies',
  'lead_generation',
  'crm',
  'chat_history',
  'workflows',
  'follow_ups',
  'broadcast',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  auto_reply: 'Auto Reply',
  keyword_reply: 'Keyword Reply',
  welcome_message: 'Welcome Messages',
  ai_replies: 'AI Replies',
  lead_generation: 'Lead Generation',
  crm: 'Customer CRM',
  chat_history: 'Chat History',
  workflows: 'Workflow Builder',
  follow_ups: 'Follow-ups',
  broadcast: 'Broadcasting',
};
