import {describe, expect, it} from 'vitest';
import {
  buildGroundingPrompt,
  extractJson,
  extractModelOutput,
  validateRecommendations
} from '../../src/services/recommendation';

describe('defensive model JSON parsing', () => {
  it('accepts a bare object, a fenced block and surrounding prose', () => {
    expect(extractJson('{"recommendations":[]}')).toEqual({recommendations: []});
    expect(extractJson('```json\n{"answer":"x"}\n```')).toEqual({answer: 'x'});
    expect(extractJson('Here you go: {"answer":"x"} thanks')).toEqual({answer: 'x'});
  });

  it('returns null for non-strings and malformed JSON', () => {
    expect(extractJson(null)).toBeNull();
    expect(extractJson('{broken')).toBeNull();
    expect(extractJson('no object here')).toBeNull();
  });
});

describe('Workers AI response envelopes', () => {
  const body = {answer: 'Start with book 1.', recommendations: [{bookId: 1, reason: 'Basics'}]};

  it('reads the legacy {response: string} envelope', () => {
    expect(extractModelOutput({response: JSON.stringify(body)})).toEqual(body);
  });

  it('reads the already parsed {response: object} envelope (llama-3.3)', () => {
    expect(extractModelOutput({response: body})).toEqual(body);
  });

  it('falls back to the OpenAI-compatible choices[0].message.content', () => {
    const openai = {choices: [{message: {role: 'assistant', content: JSON.stringify(body)}}]};
    expect(extractModelOutput(openai)).toEqual(body);
  });

  it('returns null when no known shape is present', () => {
    expect(extractModelOutput(null)).toBeNull();
    expect(extractModelOutput({})).toBeNull();
    expect(extractModelOutput({choices: []})).toBeNull();
    expect(extractModelOutput({choices: [{message: {content: '{broken'}}]})).toBeNull();
  });
});

describe('recommendation validation', () => {
  const allowed = new Set([1, 2]);

  it('keeps only allowed unique safe-integer IDs with bounded reasons', () => {
    const raw = [
      {bookId: 1, reason: '  First  '},
      {bookId: 1, reason: 'Duplicate'},
      {bookId: 999, reason: 'Outside retrieved set'},
      {bookId: '2', reason: 'String ID'},
      {bookId: 2, reason: ''},
      {bookId: 2, reason: 'x'.repeat(501)},
      {bookId: 2, reason: 'Second'}
    ];
    expect(validateRecommendations(raw, allowed)).toEqual([
      {bookId: 1, reason: 'First'},
      {bookId: 2, reason: 'Second'}
    ]);
  });

  it('returns an empty list for non-array or malformed entries', () => {
    expect(validateRecommendations(null, allowed)).toEqual([]);
    expect(validateRecommendations({}, allowed)).toEqual([]);
    expect(validateRecommendations([null, 'x', 1], allowed)).toEqual([]);
  });
});

describe('grounding prompt', () => {
  it('delimits verified fields and never exposes price or stock', () => {
    const prompt = buildGroundingPrompt('Which database book?', [
      {
        id: 1,
        categoryId: 1,
        title: 'Database Systems',
        author: 'Alex Kim',
        description: 'Introduction to relational databases.',
        priceCents: 3900,
        stock: 5,
        score: 0.9
      }
    ]);
    expect(prompt.user).toContain('<<<BOOK_CONTEXT');
    expect(prompt.user).toContain('BOOK_CONTEXT>>>');
    expect(prompt.user).toContain('"id":1');
    expect(prompt.user).toContain('Which database book?');
    expect(prompt.system).toContain('Never invent');
    expect(prompt.user).not.toContain('3900');
    expect(prompt.user).not.toContain('priceCents');
    expect(prompt.user).not.toContain('stock');
  });
});
