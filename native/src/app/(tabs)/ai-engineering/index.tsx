import { router } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView } from 'react-native';

import { AI_ENGINEERING_FUNDAMENTALS, AI_ENGINEERING_MENU, AI_TASKS_NOTE, knowledgeModuleSegment } from '@climb/core';
import { useStore } from '@/lib/store';
import { styles } from '@/ui/common';
import { PickPanel, PickRow } from '@/ui/rows';

export default function AIEngineeringScreen() {
  const { catalog, ready, hasToken } = useStore();
  useEffect(() => {
    if (ready && !hasToken) router.replace('/login');
  }, [ready, hasToken]);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <PickPanel>
        <PickRow title="Tasks" note={AI_TASKS_NOTE} stats={[]} onPress={() => router.navigate(AI_ENGINEERING_MENU[1].href)} />
        <PickRow title="Drills" stats={[]} onPress={() => router.navigate(AI_ENGINEERING_MENU[2].href)} />
        {catalog?.courses.some((course) => course.slug === 'ai-eng') && (
          <PickRow title={AI_ENGINEERING_FUNDAMENTALS} stats={[]}
            onPress={() => router.push({ pathname: '/knowledge/[module]', params: { module: knowledgeModuleSegment('ai-eng') } })} />
        )}
      </PickPanel>
    </ScrollView>
  );
}
