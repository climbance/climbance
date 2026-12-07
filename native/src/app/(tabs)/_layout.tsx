import { MaterialCommunityIcons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { ALGORITHMS_MENU, APP_HOME, SECTION_AI_ENGINEERING, SECTION_ALGORITHMS, SECTION_KNOWLEDGE, sectionLinked } from '@climb/core';
import { Frozen } from '@/ui/frozen';

const SECTIONS = [
  { name: 'ai-engineering', title: SECTION_AI_ENGINEERING, icon: 'target' },
  { name: 'algorithms', title: SECTION_ALGORITHMS, icon: 'format-list-bulleted' },
  { name: 'knowledge', title: SECTION_KNOWLEDGE, icon: 'brain' },
] as const;

export const unstable_settings = { anchor: APP_HOME.slice(1) };

export default function TabsLayout() {
  const pathname = usePathname();
  const inPractice = pathname.startsWith('/algorithms/') && !ALGORITHMS_MENU.some(({ href }) => href === pathname);
  return (
    <Tabs
      backBehavior="initialRoute"
      screenLayout={({ children }) => <Frozen>{children}</Frozen>}
      screenOptions={{
        headerShown: false,
        tabBarStyle: inPractice ? { display: 'none' } : undefined,
      }}
    >
      {SECTIONS.map((s) => (
        <Tabs.Screen
          key={s.name}
          name={s.name}
          options={{
            title: s.title,
            tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={s.icon} color={String(color)} size={size} />,
            ...(sectionLinked(s.title, __DEV__) ? {} : { href: null }),
          }}
        />
      ))}
      <Tabs.Screen name="index" options={{ href: null }} />
    </Tabs>
  );
}
