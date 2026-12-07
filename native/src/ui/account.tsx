import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Avatar, Divider, Menu, Text, TouchableRipple, useTheme } from 'react-native-paper';

import {
  ACCOUNT,
  type components,
  initial,
  addressOf,
  SETTINGS,
  SIGN_OUT,
  SIGNED_IN,
  SIGNED_IN_DEVICES,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { useSignOut } from '@/ui/signout';
import { space } from '@/ui/tokens';

type Me = components['schemas']['Me'];

// who the token signs in as, read from the engine as the web's account menu reads it
export function useMe(): Me | undefined {
  const { settings, hasToken } = useStore();
  const [me, setMe] = useState<Me | undefined>(undefined);
  useEffect(() => {
    if (!hasToken) return;
    let live = true;
    void (async () => {
      try {
        const { data } = await engine(settings.origin, await getToken()).GET('/api/me');
        if (live) setMe(data);
      } catch {
        // offline: the name stays unread, and nothing else needs it
      }
    })();
    return () => {
      live = false;
    };
  }, [hasToken, settings.origin]);
  return me;
}

const AVATAR = 32;
const HEADER_AVATAR = 28;
const MENU_WIDTH = 240;

// Account sits apart from the sections, as the web's account menu does:
// `web-app/README.md`, The structure
export function AccountMenu() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const me = useMe();
  const signOut = useSignOut();
  return (
    <>
      <Menu
        visible={open}
        contentStyle={{ width: MENU_WIDTH }}
        onDismiss={() => setOpen(false)}
        anchor={
          // the account's initial in Ink, as the web's trigger: `web-app/pages/shell/`
          <TouchableRipple
            borderless
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={ACCOUNT}
            style={{ borderRadius: AVATAR / 2, marginHorizontal: space[2] }}
          >
            <Avatar.Text
              size={AVATAR}
              label={initial(me)}
              color={theme.colors.onPrimary}
              style={{ backgroundColor: theme.colors.primary }}
              labelStyle={{ fontSize: 14, fontWeight: '600' }}
            />
          </TouchableRipple>
        }
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2.5],
            paddingHorizontal: space[4],
            paddingVertical: space[2],
          }}
        >
          <Avatar.Text
            size={HEADER_AVATAR}
            label={initial(me)}
            color={theme.colors.onPrimary}
            style={{ backgroundColor: theme.colors.primary }}
            labelStyle={{ fontSize: 13, fontWeight: '600' }}
            importantForAccessibility="no"
            accessibilityElementsHidden
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="bodyMedium" numberOfLines={1} ellipsizeMode="tail">
              {addressOf(me)}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {SIGNED_IN}
            </Text>
          </View>
        </View>
        <Divider />
        <Menu.Item
          dense
          leadingIcon="cog-outline"
          title={SETTINGS}
          onPress={() => {
            setOpen(false);
            router.push('/settings');
          }}
        />
        <Menu.Item
          dense
          leadingIcon="cellphone-link"
          title={SIGNED_IN_DEVICES}
          onPress={() => {
            setOpen(false);
            router.push('/devices');
          }}
        />
        <Divider />
        <Menu.Item
          dense
          leadingIcon="logout"
          title={SIGN_OUT}
          disabled={signOut.signing}
          onPress={() => {
            setOpen(false);
            signOut.start();
          }}
        />
      </Menu>
      {signOut.dialog}
    </>
  );
}
