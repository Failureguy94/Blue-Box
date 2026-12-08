import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { WeekTally, WeeklyReview } from "../lib/types";

function Column({ title, t }: { title: string; t: WeekTally }) {
  return (
    <div>
      <span className="eyebrow">{title}</span>
      <p className="tnum" style={{ margin: "0.3rem 0 0", fontSize: "1.3rem" }}>
        {t.completed}/7{" "}
        <span className="muted" style={{ fontSize: "0.85rem" }}>
          days
        </span>
      </p>
      <p className="muted tnum" style={{ margin: 0, fontSize: "0.85rem" }}>
        {t.missed} missed · {t.rested} rest · {t.studyMinutes} min
      </p>
    </div>
  );
}

/**
 * After each 7-day pact week: how both partners did, and a choice to keep
 * going or end. Shown for 3 days or until decided. Not deciding = continue.
 */
export default function WeeklyReviewCard({
  pactId,
  onEnded
}: {
  pactId: string;
  onEnded: () => void;
}) {
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);

  const load = useCallback(async () => {
    try {
      setReview(await api<WeeklyReview | null>(`/pacts/${pactId}/weekly-review`));
    } catch {
      setReview(null);
    }
  }, [pactId]);

  useEffect(() => {
    void load();
    const socket = getSocket();
    if (!socket) return;
    const refresh = () => void load();
    socket.on("pact:week_completed", refresh);
    return () => {
      socket.off("pact:week_completed", refresh);
    };
  }, [load]);

  if (!review?.open) return null;

  async function decide(decision: "CONTINUE" | "END") {
    if (!review) return;
    setError("");
    setBusy(true);
    try {
      await api(`/pacts/${pactId}/weekly-review`, {
        method: "POST",
        body: { weekIndex: review.weekIndex, decision }
      });
      if (decision === "END") {
        onEnded();
        return;
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your choice");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card weekly-review">
      <div className="card-head">
        <h2>Week {review.weekIndex} is done</h2>
        <span className="muted tnum">
          {review.from} → {review.to}
        </span>
      </div>
      <div className="grid-2" style={{ marginBottom: "0.9rem" }}>
        <Column title="You" t={review.me} />
        <Column title="Your partner" t={review.partner} />
      </div>
      {confirmEnd ? (
        <div className="row">
          <button className="danger" onClick={() => void decide("END")} disabled={busy}>
            {busy ? "Ending…" : "Confirm: end pact"}
          </button>
          <button className="secondary" onClick={() => setConfirmEnd(false)}>
            Keep going
          </button>
        </div>
      ) : (
        <div className="row">
          <button onClick={() => void decide("CONTINUE")} disabled={busy}>
            Keep going into week {review.weekIndex + 1}
          </button>
          <button className="ghost" onClick={() => setConfirmEnd(true)}>
            End the pact
          </button>
        </div>
      )}
      <p className="muted" style={{ marginBottom: 0, fontSize: "0.82rem" }}>
        Choosing to keep going is private. If you don't choose, the pact simply continues.
      </p>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
