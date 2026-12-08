import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

type PrismaDelegate = any;

/**
 * Reliability scoring model — intentionally simple and explainable:
 *
 *   score = 100 × (weighted successes / weighted total)
 *
 *   - Completed check-in        → success weight 1
 *   - Missed check-in           → failure weight 1
 *   - Ghost event (pact ended
 *     due to ghosting)          → failure weight 3
 *
 * New users start at 100 and the score only becomes meaningful
 * after real history accumulates.
 */
const GHOST_WEIGHT = 3;

@Injectable()
export class ReliabilityService {
  constructor(private readonly prisma: PrismaService) {}

  private get db(): PrismaDelegate {
    return this.prisma;
  }

  /**
   * Recomputes all derived stats for a user from raw history.
   * Called after check-ins, session completions, and pact endings.
   */
  async recomputeStats(userId: string) {
    const [checkIns, ghostedPacts, sessionAgg] = await Promise.all([
      this.db.dailyCheckIn.findMany({
        // REST rows are loaded only so streaks can bridge them; they count
        // toward neither reliability nor missed days.
        where: { userId, status: { in: ['COMPLETED', 'MISSED', 'REST'] } },
        orderBy: { date: 'asc' },
        select: { date: true, status: true, studyMinutes: true },
      }),
      // Only pacts THIS user ghosted. endReason is per-pact, so filtering on
      // it alone would also penalise the partner who was ghosted. The ghoster
      // is recorded as the actor of the PACT_ENDED event (StudyService).
      this.db.pact.count({
        where: {
          endReason: 'GHOSTED',
          OR: [{ userAId: userId }, { userBId: userId }],
          events: { some: { type: 'PACT_ENDED', actorUserId: userId } },
        },
      }),
      this.db.studySession.aggregate({
        where: { userId, status: 'COMPLETED' },
        _sum: { completedMinutes: true },
      }),
    ]);

    const completed = checkIns.filter(
      (c: { status: string }) => c.status === 'COMPLETED',
    );
    const missed = checkIns.filter(
      (c: { status: string }) => c.status === 'MISSED',
    ).length;

    // ── Reliability ──
    const successWeight = completed.length;
    const failureWeight = missed + ghostedPacts * GHOST_WEIGHT;
    const totalWeight = successWeight + failureWeight;
    const reliabilityScore =
      totalWeight === 0
        ? 100
        : Math.round((successWeight / totalWeight) * 1000) / 10;

    // ── Ghost rate ──
    const totalPacts = await this.db.pact.count({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
    });
    const ghostRate =
      totalPacts === 0
        ? 0
        : Math.round((ghostedPacts / totalPacts) * 1000) / 10;

    // ── Streaks (consecutive COMPLETED days) ──
    const { currentStreak, longestStreak } = this.computeStreaks(checkIns);

    // ── Study minutes ──
    const totalStudyMinutes = sessionAgg._sum.completedMinutes ?? 0;
    const activeDays = completed.length;
    const averageStudyMinutes =
      activeDays === 0
        ? 0
        : Math.round((totalStudyMinutes / activeDays) * 10) / 10;

    return this.db.accountabilityStats.upsert({
      where: { userId },
      create: {
        userId,
        currentStreak,
        longestStreak,
        reliabilityScore,
        ghostRate,
        averageStudyMinutes,
        totalStudyMinutes,
        completedCheckIns: completed.length,
        missedCheckIns: missed,
      },
      update: {
        currentStreak,
        longestStreak,
        reliabilityScore,
        ghostRate,
        averageStudyMinutes,
        totalStudyMinutes,
        completedCheckIns: completed.length,
        missedCheckIns: missed,
      },
    });
  }

  /**
   * Streak rules:
   *  - Streak counts consecutive calendar days with a COMPLETED check-in.
   *  - A MISSED day resets the current streak.
   *  - Days with no record at all break the chain (checked via date gaps).
   *  - A REST day neither extends nor resets the run, and bridges the gap
   *    between the days on either side of it.
   */
  private computeStreaks(checkIns: Array<{ date: string; status: string }>): {
    currentStreak: number;
    longestStreak: number;
  } {
    let longest = 0;
    let run = 0;
    let prevDate: string | null = null;

    // Set when a rest day follows a gap with no record. The gap breaks the
    // chain only if a completed day comes after it; a rest day planned for
    // later in the month must not zero the current streak.
    let gapBeforeRest = false;

    for (const c of checkIns) {
      if (c.status === 'REST') {
        if (prevDate !== null && this.dayDiff(prevDate, c.date) !== 1) {
          gapBeforeRest = true;
        }
        prevDate = c.date;
        continue;
      }
      if (c.status === 'COMPLETED') {
        if (
          !gapBeforeRest &&
          prevDate !== null &&
          this.dayDiff(prevDate, c.date) === 1
        ) {
          run += 1;
        } else {
          run = 1;
        }
        longest = Math.max(longest, run);
      } else {
        run = 0;
      }
      gapBeforeRest = false;
      prevDate = c.date;
    }

    return { currentStreak: run, longestStreak: longest };
  }

  private dayDiff(a: string, b: string): number {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    return Math.round(
      (Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000,
    );
  }
}
