import { type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { learnerLog, learnerView, loadSnapshot, type ModuleRow } from '@climb/core';

import Tabs from '@/app/(tabs)/_layout';
import Home from '@/app/(tabs)/knowledge/index';
import Algorithms from '@/app/(tabs)/algorithms/_layout';
import AIEngineering from '@/app/(tabs)/ai-engineering/_layout';
import snapshot from '../../../tests/fixtures/knowledge/module-order.json';

const store = vi.hoisted(() => ({ current: {}, pathname: '/knowledge' }));
vi.mock('@/lib/store', () => ({ useStore: () => store.current }));
vi.mock('expo-router', () => ({ router: {}, usePathname: () => store.pathname, Stack: () => null }));
vi.mock('expo-router/js-tabs', () => ({
  Tabs: Object.assign(({ children }: { children: ReactNode }) => <nav>{children}</nav>, {
    Screen: ({ options }: { options: { title?: string; href?: string | null } }) =>
      options.href === null ? null : <span>{options.title}</span>,
  }),
}));
vi.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
vi.mock('@/ui/frozen', () => ({ Frozen: ({ children }: { children: ReactNode }) => children }));
vi.mock('react-native', () => ({
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Pressable: () => null,
  FlatList: ({ data, renderItem, ListHeaderComponent }: {
    data: ModuleRow[];
    renderItem: (row: { item: ModuleRow; index: number }) => ReactNode;
    ListHeaderComponent: ReactNode;
  }) => <main>{ListHeaderComponent}{data.map((item, index) => <div key={item.c.slug}>{renderItem({ item, index })}</div>)}</main>,
}));
vi.mock('react-native-paper', () => ({
  Button: ({ children }: { children: ReactNode }) => <button>{children}</button>,
  TouchableRipple: () => null,
  useTheme: () => ({ colors: {} }),
}));
vi.mock('@/ui/common', () => ({
  styles: {}, ScreenHeader: () => null, SyncBanner: () => null, SyncLine: () => null,
}));
vi.mock('@/ui/continue', () => ({ useContinue: () => ({}), ContinueBar: () => null, ContinueNotice: () => null }));
vi.mock('@/ui/focuscard', () => ({ FocusCard: () => null }));
vi.mock('@/ui/account', () => ({ AccountMenu: () => null }));
vi.mock('@/ui/pull', () => ({ usePullSync: () => null }));
vi.mock('@/ui/modules', () => ({ ModuleRow: ({ row }: { row: ModuleRow }) => <article>{row.c.slug}</article> }));
vi.mock('@/ui/rows', () => ({
  Heading: () => null,
  PickRow: () => null,
  PanelItem: ({ children }: { children: ReactNode }) => children,
  PickPanel: ({ children }: { children: ReactNode }) => children,
}));

it.each([false, true])('shows the shared default on mobile with saved order = %s', (hasOrder) => {
  const records = hasOrder ? [{
    kind: 'order', line: { t: '2026-11-10T08:00:00Z', courses: ['py', 'algo', 'sys-design', 'ai-eng'] },
  }] : [];
  const learner = learnerView(loadSnapshot(snapshot), learnerLog(records));
  store.current = { ...learner, now: Date.parse('2026-11-10T10:00:00Z') };
  const markup = renderToStaticMarkup(<Home />);
  expect(Array.from(markup.matchAll(/<article>([^<]+)<\/article>/g), (m) => m[1]))
    .toEqual(['ai-eng', 'sys-design', 'algo', 'py']);
});

it('lists AI Engineering, Algorithms and Knowledge in the main navigation', () => {
  expect(renderToStaticMarkup(<Tabs />))
    .toBe('<nav><span>AI Engineering</span><span>Algorithms</span><span>Knowledge</span></nav>');
});

it.each([
  { pathname: '/algorithms/cards', menu: <Algorithms />, labels: ['Overview', 'Techniques', 'Problems', 'Cards'] },
  { pathname: '/ai-engineering/drills', menu: <AIEngineering />, labels: ['Overview', 'Tasks', 'Drills'] },
])('lists the submenu for $pathname', ({ pathname, menu, labels }) => {
  store.pathname = pathname;
  const html = renderToStaticMarkup(menu);
  expect(Array.from(html.matchAll(/<button>([^<]+)<\/button>/g), (m) => m[1])).toEqual(labels);
});
