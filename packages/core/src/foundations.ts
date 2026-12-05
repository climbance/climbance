import { COURSE_SCOPE, STATE_LABEL, type CertStatus } from './certs';
import { qkey, topicTitle, type Catalog } from './courses';
import { Graph } from './graph';
import type { Board } from './schedule';
import type { Course } from './types';
import { SECTION_KNOWLEDGE } from './words/pages';

export const FOUNDATIONS = SECTION_KNOWLEDGE;
export const FOUNDATIONS_COMPLETE = 'Fundamentals complete';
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
      const g = { course: c.slug, topic: t.slug, sub: s, level: FOUNDATIONS_LEVEL };
      const n = b.groupQuestions(g).length;
      if (!n) continue;
      passed += b.nPassed(g);
      total += n;
      complete &&= b.done(g);
    }
  }
  complete &&= total > 0;
  let line = `${passed} of ${total} ${total === 1 ? 'question' : 'questions'} passed`;
  if (complete) {
    line = topic ? (sub ? 'Subtopic complete' : 'Topic complete') : `${c.title} fundamentals complete`;
  }
  return { passed, total, complete, line };
}

export function foundationsCertifications(c: Course, states: Map<string, CertStatus>) {
  return (c.certs?.certs ?? []).flatMap((x) => {
    const status = states.get(x.id);
    if (!status || status.state === 'empty') return [];
    return [{
      id: x.id,
      title: x.scope === COURSE_SCOPE ? 'Whole module' : topicTitle(c, x.scope),
      progress: status.state === 'earned' ? FOUNDATIONS_COMPLETE : STATE_LABEL[status.state],
      coverage: `${status.passed}/${status.questions} passed`,
    }];
  });
}

/** The learner's release view, also applied to snapshots cached before launch. */
export function foundationsCatalog(raw: Catalog): Catalog {
  if (raw.foundations) return raw;
  const questions = raw.questions.filter((q) => q.level === FOUNDATIONS_LEVEL);
  const courses = raw.courses.flatMap((c) => {
    const mine = questions.filter((q) => q.course === c.slug);
    if (!mine.length) return [];
    const groups = new Set(mine.map((q) => `${q.sub}@${FOUNDATIONS_LEVEL}`));
    const topics = c.topics.flatMap((t) => {
      const subs = t.subs.filter((sub) => groups.has(`${sub}@${FOUNDATIONS_LEVEL}`));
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
      .filter((x) => c.lessonBodies[x.slug] && x.teaches.every(([, level]) => level === FOUNDATIONS_LEVEL))
      .filter((x) => x.teaches.some(([sub]) => subs.has(sub)));
    const lessonRefs = new Set(lessons.map((x) => `lesson:${x.slug}`));
    const graph = new Graph(
      FOUNDATIONS_LEVEL,
      (c.graph?.edges ?? []).filter(([from, to]) => subs.has(from) && subs.has(to)),
      lessons.map((x) => ({
        ...x,
        teaches: x.teaches.filter(([sub]) => subs.has(sub)),
        needs: x.needs.filter((ref) => groups.has(ref) || lessonRefs.has(ref)),
      })),
    );
    return [{
      ...c,
      topics,
      kinds: c.kinds.filter((kind) => mine.some((q) => q.kind === kind)),
      graph,
      lessonBodies: Object.fromEntries(lessons.map((x) => [x.slug, c.lessonBodies[x.slug]])),
      certs: null,
    }];
  });
  const lessonRefs = new Set(courses.flatMap((c) => Object.keys(c.lessonBodies).map((slug) => `${c.slug}:${slug}`)));
  return {
    ...raw,
    foundations: true,
    rules: { ...raw.rules, levels: { 0: FOUNDATIONS } },
    courses,
    questions: questions.map((q) => q.lesson && !lessonRefs.has(qkey({ course: q.course, id: q.lesson.split('#')[0] }))
      ? { ...q, lesson: '' }
      : q),
  };
}
