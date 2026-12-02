// The map drawn with Skia: GPU drawing each frame, no view-sized bitmap. react-native-svg
// rasterised the whole graph into one huge bitmap and re-uploaded it on every selection (~2 s).
// Canvas children run in Skia's own reconciler, where React context (useTheme) does not reach:
// the theme is passed in as a prop.
import {
  Canvas,
  DashPathEffect,
  Group,
  matchFont,
  Path,
  RoundedRect,
  Skia,
  Text as SkText,
  type SkFont,
} from '@shopify/react-native-skia';
import { memo, useMemo } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useTheme, type MD3Theme } from 'react-native-paper';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import {
  cut,
  lessonNode,
  lessonSlug,
  MAP_DIMS,
  subTitle,
  type Board,
  type ClusterBox,
  type Course,
  type EdgePath,
} from '@climb/core';

import { tones } from './common';

// the sizes the core lays the map out at
export const NODE_W = MAP_DIMS.nodeW;
export const NODE_H = MAP_DIMS.nodeH;

export interface Placed {
  sub: string; // subtopic slug, "lesson:<slug>" or a certificate id
  kind: 'quiz' | 'lesson';
  topic: string;
  x: number;
  y: number;
}

const family = Platform.select({ android: 'sans-serif', default: 'System' });
const fonts: Record<number, SkFont> = {};
function font(size: number): SkFont {
  return (fonts[size] ??= matchFont({ fontFamily: family, fontSize: size }));
}

interface Props {
  nodes: Placed[];
  edges: EdgePath[];
  clusters: ClusterBox[];
  titles: Map<string, string>; // topic slug (or "all") -> title
  picked: string | null;
  lit: Set<string> | null;
  progress: Map<string, string>;
  c: Course;
  b: Board;
  tx: SharedValue<number>;
  ty: SharedValue<number>;
  scale: SharedValue<number>;
}

export function MapCanvas(props: Props) {
  const { nodes, edges, picked, lit, tx, ty, scale, clusters } = props;
  const theme = useTheme();
  const transform = useDerivedValue(() => [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }]);
  const paths = useMemo(
    () =>
      edges.flatMap(({ edge: e, d, dash }) => {
        const p = Skia.Path.MakeFromSVGString(d);
        return p ? [{ e, p, dash }] : [];
      }),
    [edges],
  );
  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Group transform={transform}>
        {clusters.map((k) => {
          const on = !lit || lit.has(`cluster:${k.topic}`);
          return (
            <Group key={k.topic} opacity={on ? 1 : 0.35}>
              <RoundedRect x={k.x} y={k.y} width={k.w} height={k.h} r={18} color={theme.colors.surface} />
              <RoundedRect
                x={k.x}
                y={k.y}
                width={k.w}
                height={k.h}
                r={18}
                style="stroke"
                strokeWidth={1}
                color={theme.colors.outlineVariant}
              />
              <SkText
                x={k.x + 16}
                y={k.y + 22}
                text={props.titles.get(k.topic) ?? k.topic}
                font={font(14)}
                color={theme.colors.primary}
              />
            </Group>
          );
        })}
        {paths.map(({ e, p, dash }) => {
          const on = !lit || (lit.has(e.from) && lit.has(e.to));
          const hi = on && !!lit;
          return (
            <Path
              key={`${e.from}>${e.to}`}
              path={p}
              style="stroke"
              strokeWidth={hi ? 2 : 1.2}
              color={
                hi
                  ? theme.colors.primary
                  : e.kind === 'teaches'
                    ? theme.colors.tertiary
                    : theme.colors.outline
              }
              opacity={on ? 0.9 : 0.12}
            >
              {dash ? <DashPathEffect intervals={dash} /> : null}
            </Path>
          );
        })}
        {nodes.map((n) => {
          const opacity = lit && !lit.has(n.sub) ? 0.2 : 1;
          const sel = n.sub === picked;
          return n.kind === 'lesson' ? (
            <LessonNode key={n.sub} theme={theme} n={n} c={props.c} b={props.b} picked={sel} opacity={opacity} />
          ) : (
            <QuizNode
              key={n.sub}
              theme={theme}
              n={n}
              title={subTitle(props.c, n.sub)}
              picked={sel}
              opacity={opacity}
              progress={props.progress.get(n.sub) ?? ''}
            />
          );
        })}
      </Group>
    </Canvas>
  );
}

const QuizNode = memo(function QuizNode(props: {
  theme: MD3Theme;
  n: Placed;
  title: string;
  picked: boolean;
  opacity: number;
  progress: string;
}) {
  const { n, picked, theme } = props;
  return (
    <Group opacity={props.opacity}>
      <RoundedRect
        x={n.x}
        y={n.y}
        width={NODE_W}
        height={NODE_H}
        r={12}
        color={picked ? theme.colors.secondaryContainer : theme.colors.surfaceVariant}
      />
      <RoundedRect
        x={n.x}
        y={n.y}
        width={NODE_W}
        height={NODE_H}
        r={12}
        style="stroke"
        strokeWidth={picked ? 2 : 1}
        color={picked ? theme.colors.primary : theme.colors.outlineVariant}
      />
      <SkText x={n.x + 12} y={n.y + 22} text={cut(props.title, 21)} font={font(13)} color={theme.colors.onSurface} />
      <SkText x={n.x + 12} y={n.y + 41} text={props.progress} font={font(10)} color={theme.colors.onSurfaceVariant} />
    </Group>
  );
});

const LessonNode = memo(function LessonNode(props: {
  theme: MD3Theme;
  n: Placed;
  c: Course;
  b: Board;
  picked: boolean;
  opacity: number;
}) {
  const { n, c, b, picked, theme } = props;
  const tone = tones(theme.dark);
  const x = c.graph?.lesson(lessonSlug(n.sub)!);
  if (!x) return null;
  const state = b.lessonState(c, x);
  const color = state === 'done' ? tone.done : state === 'available' ? tone.open : theme.colors.onSurfaceDisabled;
  const line = Skia.Path.MakeFromSVGString(`M${n.x + 12},${n.y + 3} L${n.x + 12},${n.y + NODE_H - 3}`);
  return (
    <Group opacity={props.opacity}>
      <RoundedRect
        x={n.x}
        y={n.y}
        width={NODE_W}
        height={NODE_H}
        r={4}
        color={picked ? theme.colors.secondaryContainer : theme.colors.tertiaryContainer}
        opacity={picked ? 1 : 0.55}
      />
      <RoundedRect
        x={n.x}
        y={n.y}
        width={NODE_W}
        height={NODE_H}
        r={4}
        style="stroke"
        strokeWidth={picked ? 2.5 : 2}
        color={picked ? theme.colors.primary : color}
      />
      {line ? <Path path={line} style="stroke" strokeWidth={2} color={color} /> : null}
      <SkText
        x={n.x + 20}
        y={n.y + 22}
        text={lessonNode(state)}
        font={font(12)}
        color={theme.colors.onSurfaceVariant}
      />
      <SkText x={n.x + 20} y={n.y + 40} text={cut(x.title, 19)} font={font(13)} color={theme.colors.onSurface} />
    </Group>
  );
});
