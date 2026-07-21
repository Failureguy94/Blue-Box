import type { Stats } from '../lib/types';

export default function StatTiles({ stats }: { stats: Stats | null }) {
  return (
    <div className="grid-4">
      <div className="stat-tile">
        <div className="value">{stats?.currentStreak ?? 0}🔥</div>
        <div className="label">Current streak</div>
      </div>
      <div className="stat-tile">
        <div className="value">{stats?.longestStreak ?? 0}</div>
        <div className="label">Longest streak</div>
      </div>
      <div className="stat-tile">
        <div className="value">{stats?.reliabilityScore ?? 100}</div>
        <div className="label">Reliability</div>
      </div>
      <div className="stat-tile">
        <div className="value">
          {Math.round((stats?.averageStudyMinutes ?? 0) / 6) / 10}h
        </div>
        <div className="label">Avg study / day</div>
      </div>
    </div>
  );
}
