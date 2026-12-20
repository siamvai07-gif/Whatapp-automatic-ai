import { describe, expect, it } from 'vitest';
import { buildAiSystemPrompt, extractLeads, humanDelayMs, matchesRule, workflowTriggered } from './automation.js';
import { detectType, extractText } from './session.js';

describe('matchesRule', () => {
  it('contains', () => {
    expect(matchesRule({ trigger_keywords: ['price'], match_type: 'contains' }, 'What is the PRICE?')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['price'], match_type: 'contains' }, 'hello')).toBe(false);
  });
  it('exact', () => {
    expect(matchesRule({ trigger_keywords: ['hi'], match_type: 'exact' }, 'Hi')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['hi'], match_type: 'exact' }, 'hi there')).toBe(false);
  });
  it('starts_with', () => {
    expect(matchesRule({ trigger_keywords: ['order'], match_type: 'starts_with' }, 'order #12')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['order'], match_type: 'starts_with' }, 'my order')).toBe(false);
  });
  it('regex + invalid regex safe', () => {
    expect(matchesRule({ trigger_keywords: ['^\\d{4}$'], match_type: 'regex' }, '1234')).toBe(true);
    expect(matchesRule({ trigger_keywords: ['[bad'], match_type: 'regex' }, 'x')).toBe(false);
  });
  it('any', () => {
    expect(matchesRule({ trigger_keywords: [], match_type: 'any' }, 'whatever')).toBe(true);
  });
});

describe('extractLeads', () => {
  it('phones + emails', () => {
    const leads = extractLeads('call +880 1712-345678 or mail Siam@Business.com');
    expect(leads.some((l) => l.email === 'siam@business.com')).toBe(true);
    expect(leads.some((l) => (l.phone ?? '').length >= 8)).toBe(true);
  });
  it('ignores tiny numbers', () => {
    expect(extractLeads('12 apples 345 oranges').filter((l) => l.phone)).toHaveLength(0);
  });
});

describe('workflowTriggered', () => {
  it('keyword trigger', () => {
    expect(workflowTriggered({ trigger_type: 'keyword', trigger_keywords: ['buy'] }, 'I want to BUY')).toBe(true);
    expect(workflowTriggered({ trigger_type: 'keyword', trigger_keywords: ['buy'] }, 'hello')).toBe(false);
  });
  it('message trigger always fires', () => {
    expect(workflowTriggered({ trigger_type: 'message', trigger_keywords: [] }, 'anything')).toBe(true);
  });
});

describe('message parsing', () => {
  it('extracts conversation text', () => {
    const msg = { message: { conversation: 'Hello world' }, key: {}, messageTimestamp: 1 } as never;
    expect(extractText(msg)).toBe('Hello world');
  });
  it('extracts extended text', () => {
    const msg = { message: { extendedTextMessage: { text: 'Extended!' } }, key: {} } as never;
    expect(extractText(msg)).toBe('Extended!');
  });
  it('extracts image caption', () => {
    const msg = { message: { imageMessage: { caption: 'nice pic' } }, key: {} } as never;
    expect(extractText(msg)).toBe('nice pic');
  });
  it('detects types', () => {
    expect(detectType({ message: { conversation: 'x' } } as never)).toBe('text');
    expect(detectType({ message: { imageMessage: {} } } as never)).toBe('image');
    expect(detectType({ message: {} } as never)).toBe('other');
  });
});

describe('misc', () => {
  it('buildAiSystemPrompt', () => {
    expect(buildAiSystemPrompt('Custom', 'Biz')).toBe('Custom');
    expect(buildAiSystemPrompt(null, 'Biz')).toContain('Biz');
  });
  it('humanDelayMs in range', () => {
    const d = humanDelayMs(1000);
    expect(d).toBeGreaterThanOrEqual(1000);
    expect(d).toBeLessThan(3400);
  });
});
