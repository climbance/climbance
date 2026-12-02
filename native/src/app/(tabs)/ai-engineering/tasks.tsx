import { Alert, Linking, ScrollView } from 'react-native';

import { AI_TASKS_NONE, AI_TASKS_NOTE, aiTaskPath, aiTaskTitle } from '@climb/core';
import { useEngine } from '@/lib/useEngine';
import { useStore } from '@/lib/store';
import { Loaded, styles } from '@/ui/common';
import { PickPanel, PickRow } from '@/ui/rows';
import { usePullSync } from '@/ui/pull';

export default function AITasksScreen() {
  const tasks = useEngine('/api/ai-tasks');
  const pull = usePullSync(tasks.reload);
  const { origin } = useStore().settings;
  return (
    <ScrollView refreshControl={pull} contentContainerStyle={styles.page}>
      <Loaded of="the AI tasks" state={tasks} blank={AI_TASKS_NONE}>
        {(data) => (
          <PickPanel>
            {data.map((task) => (
              <PickRow key={`${task.id}:${task.variant_id ?? ''}`}
                title={aiTaskTitle(task)} note="Continue on the web" stats={[]}
                onPress={() => {
                  const web = new URL(aiTaskPath(task), origin);
                  if (__DEV__) web.port = '5173';
                  void Linking.openURL(web.href).catch(() => Alert.alert('Could not open the task', AI_TASKS_NOTE));
                }} />
            ))}
          </PickPanel>
        )}
      </Loaded>
    </ScrollView>
  );
}
