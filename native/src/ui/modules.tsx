import { knowledgeModuleSegment } from '@climb/core';
import { router } from 'expo-router';

import { type ModuleRow as Row, moduleStats, PAUSED, QUESTIONS_PASSED, moduleRowNote } from '@climb/core';
import { PickRow } from '@/ui/rows';

/**
 * One module reads as one row wherever it is listed, the knowledge home and
 * the Practice tab alike: `web-app/areas.md`. A press opens the module.
 */
export function ModuleRow({ row }: { row: Row }) {
  return (
    <PickRow
      title={row.c.title}
      badge={row.c.paused ? PAUSED : null}
      stats={moduleStats(row.toReview, row.total)}
      note={moduleRowNote(row)}
      progress={{ value: row.passed, total: row.total, label: QUESTIONS_PASSED }}
      onPress={() => router.push({ pathname: '/knowledge/[module]', params: { module: knowledgeModuleSegment(row.c.slug )} })}
    />
  );
}
