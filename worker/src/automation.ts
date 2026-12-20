/**
 * Automation matching + lead extraction (mirrors web/src/lib/automation.ts).
 * Pure functions — unit tested.
 */
import type { RuleRow } from './types.js';

export function matchesRule(rule: Pick<RuleRow, 'trigger_keywords' | 'match_type'>, text: string): boolean {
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
    if (normalized.replace(/\D/g, '').length >= 8) out.push({ phone: normalized });
  }
  return out;
}

export function buildAiSystemPrompt(custom: string | null | undefined, businessName: string): string {
  return (
    custom?.trim() ||
    `You are a helpful WhatsApp assistant for "${businessName}". Reply conversationally, keep answers concise (under 120 words), use the customer's language, and be friendly and professional.`
  );
}

export function humanDelayMs(base = 1200): number {
  return base + Math.floor(Math.random() * 2200);
}

export function workflowTriggered(
  wf: { trigger_type: string; trigger_keywords: string[] },
  text: string
): boolean {
  if (wf.trigger_type === 'message') return true;
  if (wf.trigger_type === 'new_chat') return false; // handled separately
  if (wf.trigger_type === 'keyword') {
    return matchesRule({ trigger_keywords: wf.trigger_keywords, match_type: 'contains' }, text);
  }
  return false;
}
