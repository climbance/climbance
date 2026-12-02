import { Redirect, Unmatched, useLocalSearchParams } from 'expo-router';
import { knowledgeModuleSegment } from '@climb/core';

export default function LegacyModuleRoute() {
  const { course, ...params } = useLocalSearchParams<{ course?: string }>();
  if (!course) return <Unmatched />;
  return <Redirect href={{ pathname: '/knowledge/[module]', params: { ...params, module: knowledgeModuleSegment(course) } }} />;
}
