import { readFileSync } from 'node:fs';
import { type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

import { learnerLog, learnerView, foundationsTopics, levelExam, placementPlan, queueStart } from '@climb/core';

import { readCatalog } from './courses-cache';
import { ModuleGroups } from '@/ui/groups';

vi.mock('expo-file-system', () => ({
  Paths: { document: '' },
  File: class {
    exists = true;
    async text() {
      return readFileSync(new URL(
        '../../../tests/fixtures/knowledge/foundations.json', import.meta.url,
      ), 'utf8');
    }
  },
}));

// Render the mobile topic list with host elements in the offline test.
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('react-native', () => ({
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Pressable: ({ children }: { children: ReactNode }) => <button>{children}</button>,
}));
vi.mock('react-native-paper', () => ({
  Button: ({ children }: { children: ReactNode }) => <button>{children}</button>,
  IconButton: () => null,
  Text: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useTheme: () => ({ colors: {} }),
}));
vi.mock('@/lib/store', () => ({ useStore: () => ({}) }));
vi.mock('@/ui/common', () => ({ styles: {} }));
vi.mock('@/ui/rows', () => ({ Heading: () => null }));
vi.mock('@/ui/sections', () => ({
  PageSection: ({ title, aside, children }: { title: string; aside: ReactNode; children: ReactNode }) =>
    <section><h2>{title}</h2>{aside}{children}</section>,
}));

it('studies only Foundations when the phone opens a mixed-level snapshot offline', async () => {
  const raw = await readCatalog();
  expect(raw?.questions.some((q) => q.level === 1)).toBe(true);

  const learner = learnerView(raw, learnerLog([]));
  const board = learner.board('mixed')!;
  const [course] = board.courses;
  const [topic] = foundationsTopics(board, course);
  expect(topic.rows.map((row) => row.sub)).toEqual(['ready']);
  const markup = renderToStaticMarkup(<ModuleGroups c={course} b={board} of={{} as never} onStart={() => {}} />);
  expect(markup).toContain('Core topic');
  expect(markup).toContain('Foundations · 0/1 passed');
  expect(markup).not.toMatch(/Unreleased topic|Associate|Not yet open/);
  expect(Object.keys(course.lessonBodies)).toEqual(['intro']);
  expect(markup).not.toContain('>Place<');
  expect(placementPlan(board, course, topic.slug)).toBeNull();
  expect(levelExam(board, 0, 10).questions.map((q) => q.id)).toEqual(['f0']);
  const start = queueStart('drill', { course: 'mixed' }, { ...learner, newLimit: 10 });
  expect(start?.queue.scope.map((q) => q.id)).toEqual(['f0']);
});
