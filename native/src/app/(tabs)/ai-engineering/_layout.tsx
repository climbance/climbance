import { router, Stack, usePathname } from 'expo-router';
import { View } from 'react-native';
import { Button } from 'react-native-paper';

import { AI_ENGINEERING_MENU, SECTION_AI_ENGINEERING } from '@climb/core';
import { AccountMenu } from '@/ui/account';
import { ScreenHeader } from '@/ui/common';

export default function AIEngineeringLayout() {
  const pathname = usePathname();
  const current = AI_ENGINEERING_MENU.find(({ href }) => href === pathname) ?? AI_ENGINEERING_MENU[0];
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={current.href === '/ai-engineering' ? SECTION_AI_ENGINEERING : current.label}
        back={null} aside={<AccountMenu />} />
      <View accessibilityLabel={SECTION_AI_ENGINEERING} style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 }}>
        {AI_ENGINEERING_MENU.map(({ href, label }) => (
          <Button key={href} compact mode={current.href === href ? 'contained-tonal' : 'text'}
            accessibilityState={{ selected: current.href === href }} onPress={() => router.navigate(href)}>
            {label}
          </Button>
        ))}
      </View>
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
