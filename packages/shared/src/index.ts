export type Gender = "MALE" | "FEMALE";

export type PactStatus = "ACTIVE" | "AT_RISK" | "ENDED" | "REVEALED";

export type StudyGoal = {
  id: string;
  title: string;
  dailyTargetMinutes: number;
};
