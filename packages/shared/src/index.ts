// ─── Blue-Box shared domain types ────────────────────────
// Mirrors the Prisma schema enums and public API shapes.

export type Gender = "MALE" | "FEMALE";

export type PactStatus = "ACTIVE" | "AT_RISK" | "ENDED" | "REVEALED";

export type PactEndReason = "USER_LEFT" | "GHOSTED" | "MUTUAL" | "MODERATION";

export type CheckInStatus = "PENDING" | "COMPLETED" | "MISSED";

export type StudySessionStatus = "ACTIVE" | "COMPLETED" | "CANCELLED";

export type MatchQueueStatus = "WAITING" | "MATCHED" | "EXPIRED" | "CANCELLED";

export type ReactionType =
  | "NICE_WORK"
  | "KEEP_GOING"
  | "I_STUDIED_TODAY"
  | "SEE_YOU_TOMORROW"
  | "YOU_GOT_THIS"
  | "PROUD_OF_YOU";

export type PactEventType =
  | "PACT_CREATED"
  | "SESSION_STARTED"
  | "SESSION_COMPLETED"
  | "CHECK_IN_COMPLETED"
  | "CHECK_IN_MISSED"
  | "REACTION_SENT"
  | "REVEAL_REQUESTED"
  | "REVEAL_COMPLETED"
  | "PACT_AT_RISK"
  | "PACT_ENDED";

export type StudyGoal = {
  id: string;
  title: string;
  dailyTargetMinutes: number;
};

/** What a partner can see before identity reveal. */
export interface AnonymousPartnerView {
  anonymousCode: string;
  age: number;
  timezone: string;
  studyGoal: string;
  scheduleStartMinutes: number;
  scheduleEndMinutes: number;
  dailyStudyTargetMinutes: number;
  bio: string;
  currentStreak: number;
  longestStreak: number;
  reliabilityScore: number;
  averageStudyMinutes: number;
}

export interface AccountabilityStats {
  currentStreak: number;
  longestStreak: number;
  reliabilityScore: number;
  ghostRate: number;
  averageStudyMinutes: number;
  totalStudyMinutes: number;
  completedCheckIns: number;
  missedCheckIns: number;
}
