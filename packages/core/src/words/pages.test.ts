import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { isExternal, techniqueLabel } from './pages';

describe('isExternal', () => {
  it('marks a web address and leaves an in-app link', () => {
    expect(['https://docs.python.org/3/', 'http://x.org', 'lesson:loops#for', '#anchor'].map(isExternal)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

it("names each technique as the engine's vocabulary does", () => {
  /** The slug spells most names, so a new name it does not spell fails here. */
  const file = new URL('../../../../src/climb/techniques/vocabulary.json', import.meta.url);
  const names = new Map<string, string>();
  const walk = (node: unknown, key = ''): void => {
    if (!node || typeof node !== 'object') return;
    const { name, code } = node as { name?: unknown; code?: string };
    if (typeof name === 'string') names.set(code ?? key, name);
    else for (const [k, v] of Object.entries(node)) walk(v, k);
  };
  walk(JSON.parse(readFileSync(file, 'utf8')));
  expect(names.size).toBeGreaterThan(30);
  for (const [code, name] of names) expect(techniqueLabel(code)).toBe(name);
});
