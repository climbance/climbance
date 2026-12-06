import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { Button } from 'react-native-paper';

import {
  AI_BROWSE, AI_COURSE, AI_DRILLS_NOTE, AI_ENGINEERING_FUNDAMENTALS, AI_ENGINEERING_MENU, AI_REVIEW_SCOPE,
  AI_TASK_ON_WEB, AI_TASKS_NOTE, AI_TASKS_WAIT_MS, NEW_STEP, OFFERS_HEADING,
  aiBrowse, aiChooseNow, aiKnowledge, aiListNow, aiOverview, drillQueue, knowledgeModuleSegment,
  type AIAct, type AIHero, type AIOffer,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { lessonRoute } from '@/lib/lessonRoutes';
import { openTaskOnWeb, startQueue, styles } from '@/ui/common';
import { Heading, PickPanel, PickRow } from '@/ui/rows';

// the act is chosen once a visit and kept: `web-app/pages/practice/ai-overview/`
function useOverview() {
  const { board, newLimit, now, sessions, ready } = useStore();
  const listed = useEngine('/api/ai-tasks');
  const [waitedMs, setWaitedMs] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const tick = setTimeout(() => setWaitedMs(Date.now() - started), AI_TASKS_WAIT_MS);
    return () => clearTimeout(tick);
  }, []);
  const knowledge = useMemo(
    () => (ready ? aiKnowledge(board, newLimit, now, sessions) : null),
    [ready, board, newLimit, now, sessions],
  );
  const waiting = { knowledge, tasks: listed.data || listed.error ? 'settled' : 'loading', waitedMs } as const;
  const tasks = listed.data ?? null;
  const [hero, setHero] = useState<AIHero | null>(null);
  const [below, setBelow] = useState<{ then: AIOffer[]; browse: ReturnType<typeof aiBrowse> } | null>(null);
  if (knowledge && !hero && aiChooseNow(waiting)) setHero(aiOverview(knowledge, tasks).hero);
  if (knowledge && !below && aiListNow(waiting))
    setBelow({ then: aiOverview(knowledge, tasks).then, browse: aiBrowse(knowledge, tasks) });
  return { hero, below };
}

function useAct() {
  const st = useStore();
  const { origin } = st.settings;
  const queue = (limit: number, scope = { course: AI_COURSE }) => {
    const b = st.board(AI_COURSE);
    const course = st.catalog?.courses.find((c) => c.slug === AI_COURSE);
    if (b && course) startQueue(st, 'drill', drillQueue(b, scope, limit), AI_COURSE, course.title);
  };
  return async (act: AIAct) => {
    if (act.kind === 'review') queue(st.newLimit, AI_REVIEW_SCOPE);
    else if (act.kind === 'questions') queue(st.newLimit);
    else if (act.kind === 'lesson') router.push(lessonRoute(AI_COURSE, act.lesson));
    else if (act.kind === 'task') openTaskOnWeb(act.task, origin);
    else if (act.kind === 'drills') router.navigate(AI_ENGINEERING_MENU[2].href);
    else {
      await st.raiseNew();
      queue(st.newLimit + NEW_STEP);
    }
  };
}

const pressLabel = (offer: AIOffer) => (offer.act.kind === 'task' ? AI_TASK_ON_WEB : offer.label);

export default function AIEngineeringScreen() {
  const { catalog, ready, hasToken } = useStore();
  useEffect(() => {
    if (ready && !hasToken) router.replace('/login');
  }, [ready, hasToken]);
  const { hero, below } = useOverview();
  const act = useAct();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {hero && (
        <>
          <Heading title={hero.eyebrow} />
          <PickPanel>
            <PickRow title={hero.title} note={hero.note ?? undefined} stats={[]} aside={
              <Button mode={hero.tonal ? 'contained-tonal' : 'contained'} compact onPress={() => void act(hero.act)}>
                {pressLabel(hero)}
              </Button>
            } />
          </PickPanel>
        </>
      )}
      {below && below.then.length > 0 && (
        <>
          <Heading title={OFFERS_HEADING} count={below.then.length} />
          <PickPanel>
            {below.then.map((offer, i) => (
              <PickRow key={i} title={offer.title} note={offer.note ?? undefined} stats={[]}
                onPress={() => void act(offer.act)} />
            ))}
          </PickPanel>
        </>
      )}
      {below && (
        <>
          <Heading title={AI_BROWSE} />
          <PickPanel>
            <PickRow title={AI_ENGINEERING_MENU[1].label} note={AI_TASKS_NOTE} stats={below.browse.tasks ?? []}
              onPress={() => router.navigate(AI_ENGINEERING_MENU[1].href)} />
            <PickRow title={AI_ENGINEERING_MENU[2].label} note={AI_DRILLS_NOTE} stats={below.browse.drills ?? []}
              onPress={() => router.navigate(AI_ENGINEERING_MENU[2].href)} />
            {catalog?.courses.some((course) => course.slug === AI_COURSE) && (
              <PickRow title={AI_ENGINEERING_FUNDAMENTALS} stats={[]}
                onPress={() => router.push({ pathname: '/knowledge/[module]', params: { module: knowledgeModuleSegment(AI_COURSE) } })} />
            )}
          </PickPanel>
        </>
      )}
    </ScrollView>
  );
}
