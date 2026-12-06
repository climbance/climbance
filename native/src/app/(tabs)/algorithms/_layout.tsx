import { router, Stack, usePathname } from 'expo-router';
import { View } from 'react-native';
import { Button, useTheme } from 'react-native-paper';

import { ALGORITHMS_MENU, SECTION_ALGORITHMS } from '@climb/core';
import { AccountMenu } from '@/ui/account';
import { ScreenHeader } from '@/ui/common';

export const unstable_settings = { initialRouteName: 'index' };

export default function AlgorithmsLayout() {
  const pathname = usePathname();
  const theme = useTheme();
  const current = ALGORITHMS_MENU.find(({ href }) => href === pathname);
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {current && (
        <>
          <ScreenHeader title={current.href === ALGORITHMS_MENU[0].href ? SECTION_ALGORITHMS : current.label}
            back={null} aside={<AccountMenu />} />
          <View
            accessibilityLabel={SECTION_ALGORITHMS}
            style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 }}
          >
            {ALGORITHMS_MENU.map(({ href, label }) => (
              <Button
                key={href}
                compact
                mode={pathname === href ? 'contained-tonal' : 'text'}
                accessibilityState={{ selected: pathname === href }}
                onPress={() => router.navigate(href)}
              >
                {label}
              </Button>
            ))}
          </View>
        </>
      )}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
