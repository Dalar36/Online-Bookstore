import {describe, expect, it} from 'vitest';
import {parseMinScore, selectMatches} from '../../src/services/retrieval';

describe('semantic retrieval filters', () => {
  it('keeps only scores at or above the threshold, in original order', () => {
    const matches = [
      {id: '2', score: 0.91},
      {id: '1', score: 0.5},
      {id: '3', score: 0.4999},
      {id: '4', score: Number.NaN}
    ];
    expect(selectMatches(matches, 0.5)).toEqual([
      {id: '2', score: 0.91},
      {id: '1', score: 0.5}
    ]);
  });

  it('drops malformed and unsafe vector IDs', () => {
    const matches = [
      {id: '0', score: 0.9},
      {id: '-1', score: 0.9},
      {id: '01', score: 0.9},
      {id: '1.5', score: 0.9},
      {id: 'book-1', score: 0.9},
      {id: '9007199254740992', score: 0.9},
      {id: '7', score: 0.9}
    ];
    expect(selectMatches(matches, 0.5)).toEqual([{id: '7', score: 0.9}]);
  });

  it('parses a valid threshold and falls back for invalid values', () => {
    expect(parseMinScore('0.75')).toBe(0.75);
    expect(parseMinScore(0)).toBe(0);
    expect(parseMinScore(1)).toBe(1);
    expect(parseMinScore('abc')).toBe(0.6);
    expect(parseMinScore(-0.1)).toBe(0.6);
    expect(parseMinScore(1.1)).toBe(0.6);
    expect(parseMinScore(undefined)).toBe(0.6);
  });

  it('drops scores between the old 0.5 default and the approved 0.6 default', () => {
    const matches = [
      {id: '1', score: 0.55},
      {id: '2', score: 0.59},
      {id: '3', score: 0.6},
      {id: '4', score: 0.657}
    ];
    expect(selectMatches(matches, 0.6).map(match => match.id)).toEqual(['3', '4']);
  });
});
