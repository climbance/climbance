import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';

import {
  aimedAt,
  aimFocus,
  type Board,
  type CellState,
  type Course,
  levelCountsLine,
  MODULE_FOCUS,
  MODULE_FOCUSED,
  MODULE_OPTIONAL_TOPICS,
  moduleGrid,
  MODULE_START,
  placementPlan,
  PLACEMENT_PRESS,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { startExam, styles, tones } from '@/ui/common';
import { Heading } from '@/ui/rows';
import { PageSection, type Sections } from '@/ui/sections';
import type { Scope } from '@/ui/start';
import { space } from '@/ui/tokens';

/**
 * A module's groups, a table of subtopics by level per topic. Each scope
 * starts a filtered queue, and each subtopic carries its own focus press:
 * `web-app/pages/knowledge/module/`.
 */
export function ModuleGroups({
  c,
  b,
  of,
  onStart,
}: {
  c: Course;
  b: Board;
  of: Sections;
  onStart: (s: Scope) => void;
}) {
  const st = useStore();
  const [optionalOpen, setOptionalOpen] = useState(false);
  const theme = useTheme();
  const { done, open } = tones(theme.dark);
  const tone: Record<CellState, string> = {
    covered: done,
    placed: done,
    open,
    locked: theme.colors.onSurfaceDisabled,
    empty: theme.colors.onSurfaceDisabled,
    mapped: theme.colors.onSurfaceDisabled,
  };
  const grid = moduleGrid(b, c);
  const aimed = (topic: string | null, sub: string | null) => aimedAt(st.focus, c.slug, topic, sub);
  const aim = (topic: string | null, sub: string | null) =>
    void st.setFocus(aimFocus(st.focus, { course: c.slug, topic, sub }));

  const renderTopic = (t: (typeof grid.topics)[number], optional = false) => (
    <PageSection
      key={t.slug}
      of={of}
      id={t.slug}
      title={t.title}
      count={t.count}
      sub={optional}
      aside={
        // a topic of mapped subtopics has nothing to start or aim at
        t.mapped ? undefined : (
          <>
            <Button
              compact
              icon="play"
              onPress={() => onStart({ course: c.slug, topic: t.slug, sub: null, level: null })}
            >
              {MODULE_START}
            </Button>
            <Button compact icon="crosshairs-gps" disabled={aimed(t.slug, null)} onPress={() => aim(t.slug, null)}>
              {aimed(t.slug, null) ? MODULE_FOCUSED : MODULE_FOCUS}
            </Button>
            {t.placeable ? (
              <Button
                compact
                icon="gauge"
                onPress={() => {
                  // a topic's placement runs on the quiz screen: `core-package/knowledge/placement.md`
                  const plan = placementPlan(b, c, t.slug);
                  if (plan) startExam(st, plan);
                }}
              >
                {PLACEMENT_PRESS}
              </Button>
            ) : null}
          </>
        )
      }
    >
      {optional && !t.mapped ? <Text variant="bodySmall">{levelCountsLine(b, c, t.slug)}</Text> : null}
      <View style={[styles.row, { paddingLeft: space[1] }]}>
        <View style={{ flex: 1 }} />
        {grid.levels.map((l) => (
          <Text key={l.level} variant="labelSmall" style={cellStyle}>
            {l.name}
          </Text>
        ))}
      </View>
      {t.rows.map((row) => (
        <View key={row.sub} style={styles.row}>
          {row.mapped ? (
            // no level holds a question, so the row starts nothing and aims nothing
            <View style={{ flex: 1, minHeight: 40, justifyContent: 'center' }}>
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceDisabled }}>
                {row.title}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {row.note}
              </Text>
            </View>
          ) : (
            <>
              {/* the name starts the subtopic at every level; the press beside it aims the focus */}
              <Pressable
                style={{ flex: 1, minHeight: 40, justifyContent: 'center' }}
                accessibilityRole="button"
                accessibilityLabel={row.start}
                onPress={() => onStart({ course: c.slug, topic: t.slug, sub: row.sub, level: null })}
              >
                {/* whole and wrapped: cut to the room the level columns leave, names could not be told apart */}
                <Text variant="bodyMedium" style={aimed(t.slug, row.sub) ? { color: theme.colors.primary } : null}>
                  {row.title}
                </Text>
              </Pressable>
              <IconButton
                icon="crosshairs-gps"
                size={18}
                selected={aimed(t.slug, row.sub)}
                iconColor={aimed(t.slug, row.sub) ? theme.colors.primary : theme.colors.onSurfaceVariant}
                accessibilityLabel={row.focus}
                onPress={() => aim(t.slug, row.sub)}
                style={{ margin: space[0] }}
              />
            </>
          )}
          {row.cells.map(({ level, cell, label }) => {
            return (
              // a locked cell starts too: locks do not apply to the filtered queue
              <Pressable
                key={level}
                disabled={cell.state === 'empty' || cell.state === 'mapped'}
                accessibilityLabel={label}
                onPress={() => onStart({ course: c.slug, topic: t.slug, sub: row.sub, level })}
                style={{
                  width: 48,
                  minHeight: 40,
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: space[0.5],
                }}
              >
                {cell.state === 'locked' ? (
                  <MaterialCommunityIcons name="lock-outline" size={12} color={theme.colors.onSurfaceDisabled} />
                ) : null}
                <Text variant="bodySmall" style={{ fontVariant: ['tabular-nums'], color: tone[cell.state] }}>
                  {cell.count}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </PageSection>
  );

  return (
    <View style={{ gap: space[4] }}>
      {grid.topics.map((t) => renderTopic(t))}
      {grid.optionalTopics.length > 0 ? (
        <View style={{ gap: space[3] }}>
          <Heading
            title={MODULE_OPTIONAL_TOPICS}
            closed={!optionalOpen}
            onToggle={() => setOptionalOpen(!optionalOpen)}
          />
          {optionalOpen ? grid.optionalTopics.map((t) => renderTopic(t, true)) : null}
        </View>
      ) : null}
    </View>
  );
}

const cellStyle = { width: 48, textAlign: 'right' as const };
