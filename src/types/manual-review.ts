export type ManualReviewStatus = "unreviewed" | "confirmed" | "dismissed";

export interface ManualReview {
  status: ManualReviewStatus;
  note: string;
}

export type ManualReviewMap = Record<string, ManualReview>;

export function reviewStatus(reviews: ManualReviewMap | undefined, issueId: string): ManualReviewStatus {
  return reviews?.[issueId]?.status ?? "unreviewed";
}

export function reviewNote(reviews: ManualReviewMap | undefined, issueId: string): string {
  return reviews?.[issueId]?.note ?? "";
}

export function hasReviewedIssues(reviews: ManualReviewMap | undefined, issueIds: readonly string[]): boolean {
  if (!reviews) return false;
  return issueIds.some((id) => {
    const review = reviews[id];
    return Boolean(review && (review.status !== "unreviewed" || review.note.trim()));
  });
}

export function summarizeReviews(issueIds: readonly string[], reviews: ManualReviewMap | undefined) {
  let confirmed = 0;
  let dismissed = 0;
  let unreviewed = 0;
  for (const id of issueIds) {
    const status = reviewStatus(reviews, id);
    if (status === "confirmed") confirmed += 1;
    else if (status === "dismissed") dismissed += 1;
    else unreviewed += 1;
  }
  return {
    total: issueIds.length,
    reviewed: confirmed + dismissed,
    confirmed,
    dismissed,
    unreviewed,
  };
}

export function reviewStatusLabel(status: ManualReviewStatus): string {
  if (status === "confirmed") return "Confirmed";
  if (status === "dismissed") return "Dismissed";
  return "Unreviewed";
}
