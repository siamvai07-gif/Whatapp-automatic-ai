import { describe, expect, it } from 'vitest';
import { buildAiSystemPrompt, extractLeads, matchesRule } from './automation';

describe('matchesRule', () => {
  it('matches contains (case-insensitive)', () => {
    expect(matchesRule({ trigger_keywords: ['price'], match_type: 'contains' }, 'What is the PRICE?')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['price'], match_type: 'contains' }, 'hello')).toBe(false);
  });

  it('matches exact', () => {
    expect(matchesRule({ trigger_keywords: ['hi'], match_type: 'exact' }, 'Hi')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['hi'], match_type: 'exact' }, 'hi there')).toBe(false);
  });

  it('matches starts_with', () => {
    expect(matchesRule({ trigger_keywords: ['order'], match_type: 'starts_with' }, 'order #123')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['order'], match_type: 'starts_with' }, 'my order')).toBe(false);
  });

  it('matches regex and survives invalid regex', () => {
    expect(matchesRule({ trigger_keywords: ['^\\d{4}$'], match_type: 'regex' }, '1234')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['[invalid'], match_type: 'regex' }, 'anything')).toBe(false);
  });

  it('any matches everything', () => {
    expect(matchesRule({ trigger_keywords: [], match_type: 'any' }, 'whatever')).toBe(true);
    expect(matchesRule({ trigger_keywords: [], match_type: 'any' }, '')).toBe(true);
  });

  it('empty keyword list never matches contains', () => {
    expect(matchesRule({ trigger_keywords: [], match_type: 'contains' }, 'hello')).toBe(false);
  });
});

describe('extractLeads', () => {
  it('extracts international phones', () => {
    const leads = extractLeads('Call me at +880 1712-345678 or 01712345678');
    const phones = leads.map((l) => l.phone).filter(Boolean);
    expect(phones.length).toBeGreaterThanOrEqual(1);
    expect(phones.some((p) => p!.includes('880171'))).toBe(true);
  });

  it('extracts emails', () => {
    const leads = extractLeads('Reach me at Siam@Business.com or support@shop.io');
    const emails = leads.map((l) => l.email).filter(Boolean);
    expect(emails).toContain('siam@business.com');
    expect(emails).toContain('support@shop.io');
  });

  it('ignores short numbers', () => {
    const leads = extractLeads('I have 12 apples and 345 oranges');
    expect(leads.filter((l) => l.phone)).toHaveLength(0);
  });

  it('returns empty for empty input', () => {
    expect(extractLeads('')).toHaveLength(0);
  });
});

describe('buildAiSystemPrompt', () => {
  it('uses custom prompt when given', () => {
    expect(buildAiSystemPrompt('Be brief.', 'Shop')).toBe('Be brief.');
  });

  it('falls back to default with business name', () => {
    const p = buildAiSystemPrompt(null, 'My Shop');
    expect(p).toContain('My Shop');
    expect(p.length).toBeGreaterThan(30);
  });
});
