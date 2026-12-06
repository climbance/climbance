import { lessonRoute } from '@/lib/lessonRoutes';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  QUESTIONS_PASSED, STUDY_SUBTOPIC, studySubtopicLabel, topicTitle,
  lessonRow,
  lessonStats,
  OF,
  SUBTOPIC_CARDS,
  SUBTOPIC_LESSONS,
  SUBTOPIC_MISSING,
  subtopicCards,
  subtopicView,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { fromCopy, Loaded, styles, ScreenHeader } from '@/ui/common';
import { Heading, Panel, PickPanel, PickRow, Progress, Stat } from '@/ui/rows';
import { CardPanel } from '@/ui/cards';
import { useStudy } from '@/ui/study';
import { space } from '@/ui/tokens';

/** A subtopic's Foundations progress, its lessons and its cards, as the web's page. */
export default function SubtopicScreen() {
  const st = useStore();
  const study = useStudy();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { course = '', sub = '' } = useLocalSearchParams<{ course: string; sub: string }>();
  // the cards add to the screen, so a failed list reads as none, as on the web
  const listed = useEngine('/api/cards');
  const { board } = st;
  const page = useMemo(() => {
    const c = st.catalog?.courses.find((one) => one.slug === course);
    const b = board(null);
    return c && b ? { c, b, view: subtopicView(b, c, sub) } : null;
  }, [st.catalog, board, course, sub]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={page?.view?.title ?? sub} note={page?.view ? [page.c.title, topicTitle(page.c, page.view.topic)] : []} />
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 24 }]}>
        <Loaded
          of={OF.subtopic}
          state={fromCopy(st, st.catalog ? { page } : null)}
          blank={SUBTOPIC_MISSING}
          blankWhen={(x) => !x.page?.view}
        >
          {({ page }) => {
            if (!page?.view) return null;
            const { c, b, view } = page;
            const catalogue = listed.data ?? [];
            const cards = subtopicCards(c, sub, catalogue);
            return (
              <View style={{ gap: space[4] }}>
                <Panel padded>
                  <Stat value={`${view.progress.passed}/${view.progress.total}`} label={QUESTIONS_PASSED} />
                  <Progress value={view.progress.passed} total={view.progress.total} label={QUESTIONS_PASSED} />
                  <Button mode="contained" icon="play" accessibilityLabel={studySubtopicLabel(view.title)}
                    onPress={() => study({ course: c.slug, topic: view.topic, sub })}>
                    {STUDY_SUBTOPIC}
                  </Button>
                </Panel>
                {view.lessons.length ? (
                  <View style={{ gap: space[2] }}>
                    <Heading title={SUBTOPIC_LESSONS} count={view.lessons.length} />
                    <PickPanel>
                      {view.lessons.map((x) => {
                        const row = lessonRow(b, c, x);
                        return (
                          <PickRow
                            key={x.slug}
                            title={x.title}
                            stats={lessonStats(row.status, row.minutes)}
                            dim={row.state === 'locked'}
                            onPress={() => router.push(lessonRoute(c.slug, x.slug))}
                          />
                        );
                      })}
                    </PickPanel>
                  </View>
                ) : null}
                {cards.length ? (
                  <View style={{ gap: space[2] }}>
                    <Heading title={SUBTOPIC_CARDS} count={cards.length} />
                    <CardPanel technique={null} cards={cards} graph={catalogue} />
                  </View>
                ) : null}
              </View>
            );
          }}
        </Loaded>
      </ScrollView>
    </View>
  );
}
