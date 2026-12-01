import { type Draft, draftKey, isDraft } from '@climb/core';

import { getMeta, setMeta } from './db';

// the sitting's state the phone keeps itself, as the browser keeps it:
// `web-app/README.md`. A draft is the user's code, so it is keyed to the signed-in
// user, and signing out deletes it with the rest of their copy

export const DRAFT_PREFIX = 'draft:';
const draftMeta = async (problemId: string) => `${DRAFT_PREFIX}${(await getMeta('user')) ?? ''}:${draftKey(problemId)}`;

export async function draftOf(problemId: string): Promise<Draft | null> {
  try {
    const raw = await getMeta(await draftMeta(problemId));
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function keepDraft(problemId: string, sittingId: string | null, code: string, restored = false) {
  const draft: Draft = { code, at: new Date().toISOString(), sitting: sittingId, restored };
  await setMeta(await draftMeta(problemId), JSON.stringify(draft));
}
