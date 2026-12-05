import { router, Stack, usePathname } from 'expo-router';
import { View } from 'react-native';
import { Button } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { byKnowledgeOrder, knowledgeModuleSegment, SECTION_KNOWLEDGE } from '@climb/core';
import { useStore } from '@/lib/store';

export default function KnowledgeLayout() {
  const { catalog } = useStore();
  const pathname = usePathname();
  const { top } = useSafeAreaInsets();
  const courses = byKnowledgeOrder(catalog?.courses ?? [], (c) => c.slug);
  return (
    <View style={{ flex: 1, paddingTop: top }}>
      {courses.length > 0 && (
        <View accessibilityLabel={SECTION_KNOWLEDGE} style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 }}>
          {courses.map((c) => {
            const module = knowledgeModuleSegment(c.slug);
            const selected = pathname === `/knowledge/${module}` || pathname.startsWith(`/knowledge/${module}/`);
            return <Button key={c.slug} compact mode={selected ? 'contained-tonal' : 'text'}
              accessibilityState={{ selected }}
              onPress={() => router.navigate({ pathname: '/knowledge/[module]', params: { module } })}>
              {c.title}
            </Button>;
          })}
        </View>
      )}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
