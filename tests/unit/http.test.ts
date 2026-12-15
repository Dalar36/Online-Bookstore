import {describe, expect, it} from 'vitest';
import {writesAllowed} from '../../src/http';
describe('write guard', () => {
  it('allows only the exact true string', () => {
    expect(writesAllowed('true')).toBe(true);
    for (const value of [undefined, false, true, 'TRUE', 'false', '']) expect(writesAllowed(value)).toBe(false);
  });
});
