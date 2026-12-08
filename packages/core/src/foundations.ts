import { qkey, type Catalog } from './courses';
import { Graph } from './graph';
import type { Board } from './schedule';
import type { Course } from './types';
import { SECTION_KNOWLEDGE } from './words/pages';

export const FOUNDATIONS = SECTION_KNOWLEDGE;
export const FOUNDATIONS_LEVEL = 0;

export function foundationsProgress(b: Board, c: Course, topic?: string, sub?: string) {
  const core = c.topics.filter((t) => !t.optional);
  const topics = topic ? c.topics.filter((t) => t.slug === topic) : core.length ? core : c.topics;
  let passed = 0;
  let total = 0;
  let complete = true;
  for (const t of topics) {
    for (const s of t.subs) {
      if (sub && s !== sub) continue;
      for (let level = FOUNDATIONS_LEVEL; level <= (c.releasedLevel ?? FOUNDATIONS_LEVEL); level++) {
        const g = { course: c.slug, topic: t.slug, sub: s, level };
        const n = b.groupQuestions(g).length;
        if (!n) continue;
        passed += b.nPassed(g);
        total += n;
        complete &&= b.done(g);
      }
    }
  }
  complete &&= total > 0;
  let line = `${passed} of ${total} ${total === 1 ? 'question' : 'questions'} passed`;
  if (complete) {
    const moduleScope = c.releasedLevel ? 'core' : 'fundamentals';
    line = topic ? (sub ? 'Subtopic complete' : 'Topic complete') : `${c.title} ${moduleScope} complete`;
  }
  return { passed, total, complete, line };
}

/** The learner's release view, also applied to snapshots cached before launch. */
export function foundationsCatalog(raw: Catalog): Catalog {
  if (raw.foundations) return raw;
  const release = new Map(raw.courses.map((c) => [c.slug, c.releasedLevel ?? FOUNDATIONS_LEVEL]));
  const questions = raw.questions.filter((q) => q.level <= (release.get(q.course) ?? FOUNDATIONS_LEVEL));
  const courses = raw.courses.flatMap((c) => {
    const mine = questions.filter((q) => q.course === c.slug);
    if (!mine.length) return [];
    const releasedLevel = c.releasedLevel ?? FOUNDATIONS_LEVEL;
    const groups = new Set(mine.map((q) => `${q.sub}@${q.level}`));
    const usedSubs = new Set(mine.map((q) => q.sub));
    const topics = c.topics.flatMap((t) => {
      const subs = t.subs.filter((sub) => usedSubs.has(sub));
      if (!subs.length) return [];
      return [{
        ...t,
        subs,
        subTitles: Object.fromEntries(subs.filter((s) => s in t.subTitles).map((s) => [s, t.subTitles[s]])),
        subTechniques: Object.fromEntries(subs.filter((s) => s in t.subTechniques).map((s) => [s, t.subTechniques[s]])),
      }];
    });
    const subs = new Set(topics.flatMap((t) => t.subs));
    const lessons = (c.graph?.lessons ?? [])
      .filter((x) => c.lessonBodies[x.slug] && x.teaches.every(([, level]) => level <= releasedLevel))
      .filter((x) => x.teaches.some(([sub, level]) => groups.has(`${sub}@${level}`)));
    const lessonRefs = new Set(lessons.map((x) => `lesson:${x.slug}`));
    const graph = new Graph(
      Math.min(c.graph?.matchUpTo ?? FOUNDATIONS_LEVEL, releasedLevel),
      (c.graph?.edges ?? []).filter(([from, to]) => subs.has(from) && subs.has(to)),
      lessons.map((x) => ({
        ...x,
        teaches: x.teaches.filter(([sub, level]) => groups.has(`${sub}@${level}`)),
        needs: x.needs.filter((ref) => groups.has(ref) || lessonRefs.has(ref)),
      })),
    );
    return [{
      ...c,
      releasedLevel,
      topics,
      kinds: c.kinds.filter((kind) => mine.some((q) => q.kind === kind)),
      graph,
      lessonBodies: Object.fromEntries(lessons.map((x) => [x.slug, c.lessonBodies[x.slug]])),
    }];
  });
  const lessonRefs = new Set(courses.flatMap((c) => Object.keys(c.lessonBodies).map((slug) => `${c.slug}:${slug}`)));
  const served = new Set(questions.map((q) => String(q.level)));
  const levels = Object.fromEntries(Object.entries(raw.rules.levels).filter(([level]) => served.has(level)));
  return {
    ...raw,
    foundations: true,
    rules: { ...raw.rules, levels: { ...levels, 0: FOUNDATIONS } },
    courses,
    questions: questions.map((q) => q.lesson && !lessonRefs.has(qkey({ course: q.course, id: q.lesson.split('#')[0] }))
      ? { ...q, lesson: '' }
      : q),
  };
}
