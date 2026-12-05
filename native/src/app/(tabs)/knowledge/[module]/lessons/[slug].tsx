import { lessonRoute } from '@/lib/lessonRoutes';
import { router, useLocalSearchParams } from 'expo-router';
import { cloneElement, Fragment, isValidElement, memo, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { type HostInstance, ScrollView, View, type TextStyle } from 'react-native';
import { useMarkdown } from 'react-native-marked';
import { Button, Menu, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  knowledgeModuleSlug, lessonParts,
  lessonsAround,
  sections,
  type Course,
  type Lesson,
  LESSON_MARK_READ,
  LESSON_MARK_UNREAD,
  LESSON_MISSING,
  LESSON_NEXT,
  LESSON_NO_TEXT,
  LESSON_RELATED,
  OF,
  lessonPage,
  lessonCards,
  SUBTOPIC_CARDS,
  lessonMinutes,
  aboutMinutes,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { Blank, BottomBar, fromCopy, Loaded, styles, Press, ScreenHeader } from '@/ui/common';
import { BLOCK_GAP, CodeRenderer, InlineCode, type InlineCodeProps, useMarkdownOptions } from '@/ui/markdown';
import { Heading, PickPanel, PickRow } from '@/ui/rows';
import { CardPanel } from '@/ui/cards';
import { type Sections, useSections } from '@/ui/sections';
import { space } from '@/ui/tokens';

/** `lesson:` links stay in the app. */
class LessonRenderer extends CodeRenderer {
  constructor(
    private readonly onLesson: (ref: string) => void,
    private readonly linkColor: string,
  ) {
    super();
  }

  link(children: string | ReactNode[], href: string, style?: TextStyle, title?: string): ReactNode {
    if (!href.startsWith('lesson:')) return super.link(children, href, style, title);
    const linked: TextStyle = { color: this.linkColor, textDecorationLine: 'underline' };
    // inline code carries its own style, so it would not read as part of the link
    const parts = Array.isArray(children)
      ? children.map((x) =>
          isValidElement(x) && x.type === InlineCode
            ? cloneElement(x as ReactElement<InlineCodeProps>, {
                style: { ...(x as ReactElement<InlineCodeProps>).props.style, ...linked },
              })
            : x,
        )
      : children;
    return (
      <Text
        key={this.getKey()}
        accessibilityRole="link"
        onPress={() => this.onLesson(href.slice('lesson:'.length))}
        style={[style, linked]}
      >
        {parts}
      </Text>
    );
  }
}

/** A stretch of a lesson, rendered without a list so the outer ScrollView can jump to it. */
const Chunk = memo(function Chunk(props: {
  text: string;
  renderer: LessonRenderer;
  at: (view: HostInstance | null) => void;
}) {
  const elements = useMarkdown(props.text, useMarkdownOptions(props.renderer));
  return (
    <View ref={props.at} collapsable={false} style={{ gap: BLOCK_GAP }}>
      {elements.map((el, i) => (
        <Fragment key={i}>{el}</Fragment>
      ))}
    </View>
  );
});

const UNNAMED = () => {};

/**
 * Text cut at its `###` headings, each a view a link's anchor can reach. Held
 * while the reader scrolls: the section they are in moves, and the text stays.
 */
const Chunks = memo(function Chunks(props: {
  text: string;
  renderer: LessonRenderer;
  register: Sections['register'];
}) {
  const { text, register } = props;
  const chunks = useMemo(
    () => sections(text).map((chunk) => ({ ...chunk, at: chunk.anchor ? register(chunk.anchor) : UNNAMED })),
    [text, register],
  );
  return (
    <View style={{ gap: BLOCK_GAP }}>
      {chunks.map((chunk, i) => (
        <Chunk key={i} text={chunk.text} renderer={props.renderer} at={chunk.at} />
      ))}
    </View>
  );
});

export default function LessonScreen() {
  const st = useStore();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { module, slug, anchor } = useLocalSearchParams<{ module: string; slug: string; anchor?: string }>();
  const course = knowledgeModuleSlug(module);
  const { c, x: lesson, body, read: done, title, note } = lessonPage(st.catalog, course ?? '', slug ?? '');
  // the parts read as a long screen's sections: `web-app/areas.md`
  const parts = useMemo(() => lessonParts(body), [body]);
  const titled = parts.filter((part) => part.title !== null);
  const sections = useSections(titled.map((part) => ({ id: part.anchor!, label: part.title! })));
  const { jump } = sections;
  const [menuOpen, setMenuOpen] = useState(false);

  // opened at an anchor: scroll there once the text has been laid out
  useEffect(() => {
    if (!anchor) return;
    const t = setTimeout(() => jump(anchor, false), 150);
    return () => clearTimeout(t);
  }, [anchor, body, jump]);

  const renderer = useMemo(
    () =>
      new LessonRenderer((ref) => {
        const [target, frag] = ref.split('#');
        if (target === slug && frag) jump(frag);
        else router.push(lessonRoute(course ?? '', target, frag ?? ''));
      }, theme.colors.primary),
    [course, slug, theme.colors.primary, jump],
  );

  const mark = async (status: 'done' | 'undone') => {
    if (!course || !slug) return;
    await st.setLessonState(course, slug, status);
    // Mark read returns where the lesson was opened from: `web-app/pages/knowledge/lesson/`
    if (status === 'done') {
      if (router.canGoBack()) router.back();
      else {
        const subs = [...new Set(lesson?.teaches.map(([sub]) => sub))];
        if (subs.length === 1) router.replace({ pathname: '/subtopic', params: { course, sub: subs[0] } });
        else router.replace({ pathname: '/knowledge/[module]', params: { module } });
      }
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader statusBarHeight={0} title={title} note={[note]} />
      {!lesson || !c ? (
        <View style={styles.page}>
          <Loaded
            of={OF.lesson}
            state={fromCopy(st, st.catalog ? { lesson } : null)}
            blank={LESSON_MISSING}
            blankWhen={(x) => !x.lesson}
          >
            {() => null}
          </Loaded>
        </View>
      ) : body ? (
        <>
          <ScrollView
            ref={sections.scroll}
            onScroll={sections.onScroll}
            onScrollBeginDrag={sections.onScrollBeginDrag}
            scrollEventThrottle={32}
            contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 128 }]}
          >
            {titled.length >= 5 && (
              <View style={{ alignItems: 'flex-start' }}>
                <Menu visible={menuOpen} onDismiss={() => setMenuOpen(false)} anchor={
                  <Button mode="outlined" icon="chevron-down" onPress={() => setMenuOpen(true)}>Jump to section</Button>
                }>
                  {sections.items.map((item) => (
                    <Menu.Item key={item.id} title={item.label} onPress={() => {
                      setMenuOpen(false);
                      jump(item.id);
                    }} />
                  ))}
                </Menu>
              </View>
            )}
            {parts.map((part, i) =>
              part.title === null ? (
                <Chunks key={i} text={part.text} renderer={renderer} register={sections.register} />
              ) : (
                <View key={i} ref={sections.register(part.anchor!)} collapsable={false} style={{ gap: space[2] }}>
                  <Heading title={part.title} />
                  <Chunks text={part.text} renderer={renderer} register={sections.register} />
                </View>
              ),
            )}
            <Footer c={c} slug={slug ?? ''} />
          </ScrollView>
        </>
      ) : (
        // a lesson with no text yet still names the lessons around it, as the web does
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 128 }]}>
          <Blank>{LESSON_NO_TEXT}</Blank>
          <Footer c={c} slug={slug ?? ''} />
        </ScrollView>
      )}
      {lesson ? (
        <BottomBar bottom={insets.bottom}>
          <Press
            mode={done ? 'outlined' : 'contained'}
            icon={done ? 'book-remove-outline' : 'book-check-outline'}
            onPress={() => void mark(done ? 'undone' : 'done')}
          >
            {done ? LESSON_MARK_UNREAD : LESSON_MARK_READ}
          </Press>
        </BottomBar>
      ) : null}
    </View>
  );
}

/** "Next": lessons that need this one. "Related": other lessons teaching the same subtopic. */
function Footer({ c, slug }: { c: Course; slug: string }) {
  const { next, related } = lessonsAround(c, slug);
  // the cards add to the lesson, so a failed list reads as none, as on the web
  const listed = useEngine('/api/cards');
  const lesson = c.graph?.lessons.find((x) => x.slug === slug);
  const cards = lesson ? lessonCards(c, lesson, listed.data ?? []) : [];
  const row = (title: string, items: Lesson[]) =>
    items.length ? (
      <View style={{ gap: space[1.5], marginTop: space[4] }}>
        <Heading title={title} count={items.length} />
        <PickPanel>
          {items.map((x) => {
            const minutes = lessonMinutes(c, x);
            return (
              <PickRow key={x.slug} title={x.title} stats={minutes ? [{ value: aboutMinutes(minutes), label: '' }] : []}
                onPress={() => router.push(lessonRoute(c.slug, x.slug))} />
            );
          })}
        </PickPanel>
      </View>
    ) : null;
  return (
    <>
      {row(LESSON_NEXT, next)}
      {row(LESSON_RELATED, related)}
      {cards.length ? (
        <View style={{ gap: space[1.5], marginTop: space[4] }}>
          <Heading title={SUBTOPIC_CARDS} count={cards.length} />
          <CardPanel technique={null} cards={cards} graph={listed.data ?? []} />
        </View>
      ) : null}
    </>
  );
}
