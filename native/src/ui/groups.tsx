import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';

import {
  aimedAt,
  foundationsTopics,
  focusOn,
  startLabel,
  aimFocus,
  type Board,
  type Course,
  MODULE_FOCUS,
  MODULE_FOCUSED,
  MODULE_OPTIONAL_TOPICS,
  MODULE_START,
  placementPlan,
  PLACEMENT_PRESS,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { startExam, styles } from '@/ui/common';
import { Heading } from '@/ui/rows';
import { PageSection, type Sections } from '@/ui/sections';
import type { Scope } from '@/ui/start';
import { space } from '@/ui/tokens';

/**
 * A module's topics and Foundations progress. Each scope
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
  const topics = foundationsTopics(b, c);
  const core = topics.filter((t) => !t.optional);
  const optional = topics.filter((t) => t.optional);
  const aimed = (topic: string | null, sub: string | null) => aimedAt(st.focus, c.slug, topic, sub);
  const aim = (topic: string | null, sub: string | null) =>
    void st.setFocus(aimFocus(st.focus, { course: c.slug, topic, sub }));

  const renderTopic = (t: (typeof topics)[number], optional = false) => (
    <PageSection
      key={t.slug}
      of={of}
      id={t.slug}
      title={t.title}
      count={t.rows.length}
      sub={optional}
      aside={
        <>
          <Button
            compact
            icon="play"
            onPress={() => onStart({ course: c.slug, topic: t.slug, sub: null })}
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
      }
    >
      <Text variant="bodySmall">{t.progress.line}</Text>
      {t.rows.map((row) => (
        <View key={row.sub} style={styles.row}>
          <Pressable
            style={{ flex: 1, minHeight: 40, justifyContent: 'center' }}
            accessibilityRole="button"
            accessibilityLabel={startLabel(row.title)}
            onPress={() => onStart({ course: c.slug, topic: t.slug, sub: row.sub })}
          >
            <Text variant="bodyMedium" style={aimed(t.slug, row.sub) ? { color: theme.colors.primary } : null}>
              {row.title}
            </Text>
          </Pressable>
          <Text variant="bodySmall">{row.progress.line}</Text>
          <IconButton
            icon="crosshairs-gps"
            size={18}
            selected={aimed(t.slug, row.sub)}
            iconColor={aimed(t.slug, row.sub) ? theme.colors.primary : theme.colors.onSurfaceVariant}
            accessibilityLabel={focusOn(row.title)}
            onPress={() => aim(t.slug, row.sub)}
            style={{ margin: space[0] }}
          />
        </View>
      ))}
    </PageSection>
  );

  return (
    <View style={{ gap: space[4] }}>
      {core.map((t) => renderTopic(t))}
      {optional.length > 0 ? (
        <View style={{ gap: space[3] }}>
          <Heading
            title={MODULE_OPTIONAL_TOPICS}
            closed={!optionalOpen}
            onToggle={() => setOptionalOpen(!optionalOpen)}
          />
          {optionalOpen ? optional.map((t) => renderTopic(t, true)) : null}
        </View>
      ) : null}
    </View>
  );
}
