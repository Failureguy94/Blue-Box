import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { PLAN_TASK_KINDS, type PlanTaskKind, type TodayPlan as TodayPlanData } from "../lib/types";

interface Draft {
  subject: string;
  kind: PlanTaskKind;
  quantity: string;
}

const MAX_TASKS = 3;
const emptyDraft = (): Draft => ({ subject: "", kind: "QUESTIONS", quantity: "" });

/**
 * Up to 3 concrete tasks for today ("30 questions · Thermodynamics").
 * Your partner sees them and the ticks. Editable until you check in.
 */
export default function TodayPlan() {
  const [plan, setPlan] = useState<TodayPlanData | null>(null);
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([emptyDraft()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const next = await api<TodayPlanData>("/study/plan/today");
      setPlan(next);
      if (next.tasks.length === 0 && !next.locked) setEditing(true);
    } catch {
      setPlan(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!plan) return null;

  function startEditing() {
    if (!plan) return;
    setDrafts(
      plan.tasks.length > 0
        ? plan.tasks.map((t) => ({
            subject: t.subject,
            kind: t.kind,
            quantity: String(t.quantity)
          }))
        : [emptyDraft()]
    );
    setError("");
    setEditing(true);
  }

  function updateDraft(i: number, patch: Partial<Draft>) {
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }

  async function save() {
    const tasks = drafts
      .filter((d) => d.subject.trim() || d.quantity)
      .map((d) => ({ subject: d.subject.trim(), kind: d.kind, quantity: Number(d.quantity) }));
    if (tasks.some((t) => !t.subject || !Number.isInteger(t.quantity) || t.quantity < 1)) {
      setError("Each task needs a subject and an amount (1–500).");
      return;
    }
    setError("");
    setBusy(true);
    try {
      setPlan(await api<TodayPlanData>("/study/plan/today", { method: "PUT", body: { tasks } }));
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your plan");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(taskId: string, done: boolean) {
    setError("");
    try {
      setPlan(
        await api<TodayPlanData>(`/study/plan/today/${taskId}/done`, {
          method: "POST",
          body: { done }
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the task");
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2>Today's plan</h2>
        {!editing && plan.tasks.length > 0 && (
          <span className="muted small tnum">
            {plan.tasks.filter((t) => t.done).length} of {plan.tasks.length} done
            {!plan.locked && (
              <>
                {" · "}
                <button className="link" onClick={startEditing}>
                  Edit
                </button>
              </>
            )}
          </span>
        )}
      </div>

      {editing ? (
        <div className="stack-sm">
          <p className="muted small" style={{ margin: 0 }}>
            Up to {MAX_TASKS} concrete tasks, like "30 questions · Thermodynamics". Your partner
            sees them and what you tick off.
          </p>
          {drafts.map((d, i) => (
            <div className="plan-row" key={i}>
              <input
                type="number"
                min={1}
                max={500}
                placeholder="30"
                value={d.quantity}
                onChange={(e) => updateDraft(i, { quantity: e.target.value })}
                aria-label={`Task ${i + 1} amount`}
              />
              <select
                value={d.kind}
                onChange={(e) => updateDraft(i, { kind: e.target.value as PlanTaskKind })}
                aria-label={`Task ${i + 1} kind`}
              >
                {(Object.keys(PLAN_TASK_KINDS) as PlanTaskKind[]).map((k) => (
                  <option key={k} value={k}>
                    {PLAN_TASK_KINDS[k].many}
                  </option>
                ))}
              </select>
              <input
                type="text"
                maxLength={30}
                placeholder="Subject, e.g. Thermodynamics"
                value={d.subject}
                onChange={(e) => updateDraft(i, { subject: e.target.value })}
                aria-label={`Task ${i + 1} subject`}
              />
              <button
                className="ghost"
                onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}
                aria-label={`Remove task ${i + 1}`}
              >
                ×
              </button>
            </div>
          ))}
          <div className="row">
            {drafts.length < MAX_TASKS && (
              <button
                className="secondary"
                onClick={() => setDrafts((ds) => [...ds, emptyDraft()])}
              >
                Add task
              </button>
            )}
            <button onClick={() => void save()} disabled={busy}>
              {busy ? "Saving…" : "Save plan"}
            </button>
            {plan.tasks.length > 0 && (
              <button className="ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : plan.tasks.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          No plan was set today.
        </p>
      ) : (
        <ul className="plan-list">
          {plan.tasks.map((t) => (
            <li key={t.id}>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={(e) => void toggle(t.id, e.target.checked)}
                />
                <span className={t.done ? "plan-done" : undefined}>
                  <span className="qty">
                    {t.quantity}{" "}
                    {t.quantity === 1 ? PLAN_TASK_KINDS[t.kind].one : PLAN_TASK_KINDS[t.kind].many}
                  </span>{" "}
                  · {t.subject}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {plan.locked && plan.tasks.length > 0 && (
        <p className="muted small" style={{ margin: "0.75rem 0 0" }}>
          You've checked in, so the plan is fixed for today. You can still tick tasks off.
        </p>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
