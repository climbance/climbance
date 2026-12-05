import { queueStart, startTitle, type StartScope } from '@climb/core';
import { useStore } from '@/lib/store';
import { startQueue } from '@/ui/common';

export function useStudy() {
  const store = useStore();
  return (scope: StartScope) => {
    const course = store.catalog?.courses.find((c) => c.slug === scope.course);
    const session = queueStart('drill', scope, store);
    if (course && session) startQueue(store, 'drill', session.queue, scope.course, startTitle(course, scope));
  };
}
