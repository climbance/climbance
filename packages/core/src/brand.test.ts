import { expect, it } from 'vitest';

import { SYMBOL_MEDIUM_PATHS, SYMBOL_PATHS, SYMBOL_SMALL_PATHS, symbolPaths } from './index';

it.each([
  { px: 16, paths: SYMBOL_SMALL_PATHS },
  { px: 19, paths: SYMBOL_SMALL_PATHS },
  { px: 20, paths: SYMBOL_MEDIUM_PATHS },
  { px: 24, paths: SYMBOL_MEDIUM_PATHS },
  { px: 47, paths: SYMBOL_MEDIUM_PATHS },
  { px: 48, paths: SYMBOL_PATHS },
  { px: 250, paths: SYMBOL_PATHS },
])('draws a symbol $px high with the blades of its size', ({ px, paths }) => {
  expect(symbolPaths(px)).toBe(paths);
});
