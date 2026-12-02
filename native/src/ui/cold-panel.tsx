import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Text, useTheme } from 'react-native-paper';

import { COLD_PANEL_NOTE, COLD_START, COLD_TITLE, projectedLine, ratingLine, serveCold, sittingRefused } from '@climb/core';
import { useStore } from '@/lib/store';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useEngine } from '@/lib/useEngine';
import { ErrorLine } from '@/ui/common';
import { PickPanel, PickRow } from '@/ui/rows';

// one press, serving a cold sitting or returning to the one running: the
// engine answers a second serve with it, `web-app/pages/practice/cold/`
export function ColdPanel() {
  const { origin, device } = useStore().settings;
  const [serving, setServing] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // a refused read leaves the line out and the press working
  const rating = ratingLine(useEngine('/api/rating').data);
  const projected = projectedLine(useEngine('/api/projection').data);
  const theme = useTheme();

  async function start() {
    setServing(true);
    setRefused(null);
    const served = await serveCold(engine(origin, await getToken()), device, () => performance.now());
    setServing(false);
    if (served.ok) router.push({ pathname: '/algorithms/cold/[sitting]', params: { sitting: served.value.seated.sitting.id } });
    else setRefused(served.refused);
  }

  return (
    <>
      <PickPanel>
        <PickRow
          title={COLD_TITLE}
          note={COLD_PANEL_NOTE}
          stats={[]}
          aside={
            <Button mode="contained" compact disabled={serving} onPress={() => void start()}>
              {COLD_START}
            </Button>
          }
        >
          {[rating, projected].map((line) =>
            line ? (
              <Text key={line} variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {line}
              </Text>
            ) : null,
          )}
        </PickRow>
      </PickPanel>
      {refused ? <ErrorLine>{sittingRefused(refused)}</ErrorLine> : null}
    </>
  );
}
