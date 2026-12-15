import {describe, expect, it} from 'vitest';
import {buildFtsQuery} from '../../src/services/search';

describe('FR-FTS-02 — safe FTS5 query builder', () => {
  it('quotes every token and joins with AND', () => {
    expect(buildFtsQuery('database design')).toBe('"database" AND "design"');
  });

  it('collapses surrounding and repeated whitespace', () => {
    expect(buildFtsQuery('   database    design   ')).toBe('"database" AND "design"');
  });

  it('returns an empty expression for punctuation-only input', () => {
    expect(buildFtsQuery('!!!')).toBe('');
    expect(buildFtsQuery('   ...   ')).toBe('');
  });

  it('neutralises FTS5 operators, wildcards and quotes', () => {
    expect(buildFtsQuery('" OR * NEAR')).toBe('"OR" AND "NEAR"');
    expect(buildFtsQuery('NEAR(a b)')).toBe('"NEAR" AND "a" AND "b"');
    expect(buildFtsQuery('title:secret')).toBe('"title" AND "secret"');
    expect(buildFtsQuery('a-b_c')).toBe('"a" AND "b" AND "c"');
  });

  it('keeps Unicode letters and digits', () => {
    expect(buildFtsQuery('Über')).toBe('"Über"');
    expect(buildFtsQuery('Базы данных')).toBe('"Базы" AND "данных"');
    expect(buildFtsQuery('SQL 2026')).toBe('"SQL" AND "2026"');
  });

  it('never emits unquoted FTS5 syntax', () => {
    const query = buildFtsQuery('* OR "quoted" -minus ^caret');
    expect(query).toBe('"OR" AND "quoted" AND "minus" AND "caret"');
    expect(query.startsWith('"')).toBe(true);
  });

  it('returns an empty string for an empty query', () => {
    expect(buildFtsQuery('')).toBe('');
    expect(buildFtsQuery('    ')).toBe('');
  });
});
