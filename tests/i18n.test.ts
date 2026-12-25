import { expect, it } from 'vitest';
import { formatDay } from '../src/i18n/index.ts';

it('writes days in French', () => {
  expect(formatDay('2026-11-01')).toBe('1er nov. 2026');
  expect(formatDay('2026-11-11')).toBe('11 nov. 2026');
});
