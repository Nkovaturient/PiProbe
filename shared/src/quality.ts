import { createHash } from "node:crypto";

export type SubmissionDraft = {
  stepsDone: string;
  issuesFound: string;
  rating: number;
  freeText: string;
};

export function submissionHash(draft: Pick<SubmissionDraft, "stepsDone" | "issuesFound" | "freeText">): string {
  const norm = [draft.stepsDone, draft.issuesFound, draft.freeText]
    .map((part) => part.trim().toLowerCase().replace(/\s+/g, " "))
    .join("\n");
  return createHash("sha256").update(norm).digest("hex");
}

export type QualityResult =
  | { status: "PENDING" }
  | { status: "FLAGGED"; reason: "too_short" | "bad_rating" | "duplicate" };

const MIN_LEN = 20;

export function assessSubmission(draft: SubmissionDraft, priorHashes: readonly string[]): QualityResult {
  if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5) {
    return { status: "FLAGGED", reason: "bad_rating" };
  }
  if (draft.stepsDone.trim().length < MIN_LEN || draft.issuesFound.trim().length < MIN_LEN) {
    return { status: "FLAGGED", reason: "too_short" };
  }
  const hash = submissionHash(draft);
  if (priorHashes.includes(hash)) {
    return { status: "FLAGGED", reason: "duplicate" };
  }
  return { status: "PENDING" };
}
