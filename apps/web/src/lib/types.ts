// ─── Shared frontend types (mirror API responses) ────────

export type Gender = "MALE" | "FEMALE";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
}

export interface Profile {
  /** Target exam date, YYYY-MM-DD. */
  examDate?: string | null;
  id: string;
  userId: string;
  anonymousCode: string;
  age: number;
  gender: Gender;
  timezone: string;
  studyGoal: string;
  scheduleStartMinutes: number;
  scheduleEndMinutes: number;
  dailyStudyTargetMinutes: number;
  bio: string;
  emailReminders: boolean;
}

export interface Stats {
  currentStreak: number;
  longestStreak: number;
  reliabilityScore: number;
  ghostRate: number;
  averageStudyMinutes: number;
  totalStudyMinutes: number;
  completedCheckIns: number;
  missedCheckIns: number;
}

export type CheckInStatus = "PENDING" | "COMPLETED" | "MISSED" | "REST";
export type PactStatus = "ACTIVE" | "AT_RISK" | "ENDED" | "REVEALED";

export interface TodayCheckIn {
  date: string;
  status: CheckInStatus;
  studyMinutes: number;
  dailyTargetMinutes: number;
}

export interface CheckInRecord {
  id: string;
  date: string;
  status: CheckInStatus;
  studyMinutes: number;
}

export interface StudySession {
  id: string;
  startedAt: string;
  endedAt: string | null;
  plannedMinutes: number;
  completedMinutes: number;
  status: "ACTIVE" | "COMPLETED" | "CANCELLED";
}

export interface PartnerView {
  examDate?: string | null;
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
  todayStatus: CheckInStatus;
  todayStudyMinutes: number;
  activeSession: { startedAt: string; plannedMinutes: number } | null;
  todayPlan: PlanTask[];
  displayName?: string;
  avatarUrl?: string | null;
  identityVerified?: boolean;
}

export interface ActivePact {
  /** Minutes both partners were in a focus session together, last 7 days. */
  togetherMinutesThisWeek: number;
  /** You have a focus session running right now. */
  myActiveSession: boolean;
  id: string;
  status: PactStatus;
  startedAt: string;
  revealEligibleAt: string | null;
  revealEligible: boolean;
  myRevealConsent: boolean | null;
  /** You already nudged your partner today. */
  nudgedToday: boolean;
  /** Your partner still owes today's check-in and you haven't nudged yet. */
  canNudge: boolean;
  partner: PartnerView;
}

export interface PactHistoryItem {
  id: string;
  startedAt: string;
  endedAt: string;
  endReason: string;
  /** You ended it (or, for GHOSTED, you were the one who went quiet). */
  endedByMe: boolean;
  /** You blocked this partner. */
  blockedByMe: boolean;
  partnerAnonymousCode: string;
  partnerStudyGoal: string;
}

export type ReactionType =
  | "NICE_WORK"
  | "KEEP_GOING"
  | "I_STUDIED_TODAY"
  | "SEE_YOU_TOMORROW"
  | "YOU_GOT_THIS"
  | "PROUD_OF_YOU";

export interface Reaction {
  id: string;
  type: ReactionType;
  createdAt: string;
  senderUserId: string;
}

export interface PactEvent {
  id: string;
  type: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actorUserId: string | null;
}

export type QueueStatus =
  | { status: "IDLE" }
  | { status: "WAITING"; since?: string }
  | { status: "MATCHED"; pactId?: string };

export const REACTION_LABELS: Record<ReactionType, string> = {
  NICE_WORK: "👏 Nice work",
  KEEP_GOING: "🔥 Keep going",
  I_STUDIED_TODAY: "📚 I studied today",
  SEE_YOU_TOMORROW: "🌙 See you tomorrow",
  YOU_GOT_THIS: "💪 You got this",
  PROUD_OF_YOU: "⭐ Proud of you"
};

// ─── Identity verification ───────────────────────────────

export type VerificationStatus = "NONE" | "CHALLENGED" | "PENDING" | "APPROVED" | "REJECTED";

export interface MyVerification {
  status: VerificationStatus;
  gesture?: string | null;
  challengeExpiresAt?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  attemptsLeft: number;
}

export interface PendingVerification {
  id: string;
  gesture: string;
  declaredAge: number;
  declaredGender: Gender;
  submittedAt: string;
  attempts: number;
  anonymousCode: string | null;
}

export const isModerator = (role?: string) => role === "MODERATOR" || role === "ADMIN";

export interface RestDays {
  /** Today in the user's own time zone (YYYY-MM-DD). */
  today: string;
  perMonth: number;
  maxDaysAhead: number;
  /** Rest days from today on, ascending. */
  upcoming: string[];
  /** Rest days still available, keyed by YYYY-MM (this month and next). */
  remaining: Record<string, number>;
}

export type EndPactReason = "DONE_STUDYING" | "NOT_A_FIT" | "SCHEDULE_CHANGED" | "SAFETY" | "OTHER";

export const END_PACT_REASONS: Record<EndPactReason, string> = {
  NOT_A_FIT: "We're not a good fit",
  SCHEDULE_CHANGED: "My schedule changed",
  DONE_STUDYING: "My exam is done / I'm taking a break",
  SAFETY: "I don't feel safe",
  OTHER: "Something else"
};

export interface WeekTally {
  completed: number;
  missed: number;
  rested: number;
  studyMinutes: number;
}

export interface WeeklyReview {
  pactId: string;
  weekIndex: number;
  from: string;
  to: string;
  daysIntoNextWeek: number;
  me: WeekTally;
  partner: WeekTally;
  decision: "CONTINUE" | "END" | null;
  /** Show the card: undecided and within 3 days of the week ending. */
  open: boolean;
}

export type PlanTaskKind =
  "CHAPTERS" | "QUESTIONS" | "PAGES" | "LECTURES" | "MOCK_TEST" | "REVISION";

export const PLAN_TASK_KINDS: Record<PlanTaskKind, { one: string; many: string }> = {
  QUESTIONS: { one: "question", many: "questions" },
  CHAPTERS: { one: "chapter", many: "chapters" },
  PAGES: { one: "page", many: "pages" },
  LECTURES: { one: "lecture", many: "lectures" },
  MOCK_TEST: { one: "mock test", many: "mock tests" },
  REVISION: { one: "revision block", many: "revision blocks" }
};

export interface PlanTask {
  id: string;
  subject: string;
  kind: PlanTaskKind;
  quantity: number;
  done: boolean;
}

export interface TodayPlan {
  date: string;
  /** Today is checked in: the plan can be ticked but not edited. */
  locked: boolean;
  tasks: PlanTask[];
}

/** "30 questions · Thermodynamics" */
export function describePlanTask(t: Pick<PlanTask, "subject" | "kind" | "quantity">): string {
  const k = PLAN_TASK_KINDS[t.kind];
  return `${t.quantity} ${t.quantity === 1 ? k.one : k.many} · ${t.subject}`;
}

export type ReportAction = "DISMISS" | "WARN" | "END_PACT" | "SUSPEND";
type Side = "reporter" | "reported" | null;

export interface ReportForReview {
  id: string;
  reason: string;
  details: string;
  createdAt: string;
  priorReports: number;
  reporter: { anonymousCode: string; bio: string; studyGoal: string } | null;
  reported: {
    anonymousCode?: string;
    bio?: string;
    studyGoal?: string;
    status: string | null;
  };
  pact: { id: string; status: string; startedAt: string } | null;
  events: { type: string; createdAt: string; by: Side; metadata: Record<string, unknown> | null }[];
  reactions: { type: string; createdAt: string; by: Side }[];
  planSubjects: { by: Side; date: string; subject: string }[];
}
