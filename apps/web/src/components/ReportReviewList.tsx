import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { ReportAction, ReportForReview } from "../lib/types";

const ACTIONS: { action: ReportAction; label: string; className?: string; confirm?: string }[] = [
  { action: "DISMISS", label: "Dismiss", className: "secondary" },
  { action: "WARN", label: "Warn" },
  {
    action: "END_PACT",
    label: "End pact",
    className: "danger",
    confirm: "End this pact for both people?"
  },
  {
    action: "SUSPEND",
    label: "Suspend user",
    className: "danger",
    confirm: "Suspend the reported user? They'll be signed out of everything."
  }
];

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const who = (by: "reporter" | "reported" | null) =>
  by === "reporter" ? "Reporter" : by === "reported" ? "Reported" : "System";

function ReportItem({ report, onDone }: { report: ReportForReview; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<ReportAction | null>(null);

  async function act(action: ReportAction) {
    setBusy(true);
    setError("");
    try {
      await api(`/reports/review/${report.id}`, { method: "POST", body: { action } });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the decision");
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2>{report.reason.replace("_", " ").toLowerCase()}</h2>
        <span className="muted">{when(report.createdAt)}</span>
      </div>
      {report.details && <blockquote className="report-details">{report.details}</blockquote>}

      <div className="grid-2">
        <div>
          <span className="eyebrow">Reporter · {report.reporter?.anonymousCode ?? "?"}</span>
          <p className="muted" style={{ margin: "0.3rem 0" }}>
            Goal: {report.reporter?.studyGoal || "—"}
            <br />
            Bio: {report.reporter?.bio || "—"}
          </p>
        </div>
        <div>
          <span className="eyebrow">
            Reported · {report.reported.anonymousCode ?? "?"}
            {report.reported.status && report.reported.status !== "ACTIVE"
              ? ` · ${report.reported.status.toLowerCase()}`
              : ""}
          </span>
          <p className="muted" style={{ margin: "0.3rem 0" }}>
            Goal: {report.reported.studyGoal || "—"}
            <br />
            Bio: {report.reported.bio || "—"}
            <br />
            Reported {report.priorReports} other time{report.priorReports === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <details style={{ marginTop: "0.6rem" }}>
        <summary>
          Pact {report.pact ? `(${report.pact.status.toLowerCase()})` : "(none)"} · last{" "}
          {report.events.length} events, {report.reactions.length} reactions,{" "}
          {report.planSubjects.length} plan subjects
        </summary>
        <ul className="event-feed">
          {report.events.map((e, i) => (
            <li key={`e${i}`}>
              <span>
                {who(e.by)}: {e.type.toLowerCase().replace(/_/g, " ")}
              </span>
              <span className="when">{when(e.createdAt)}</span>
            </li>
          ))}
          {report.reactions.map((r, i) => (
            <li key={`r${i}`}>
              <span>
                {who(r.by)} reacted: {r.type.toLowerCase().replace(/_/g, " ")}
              </span>
              <span className="when">{when(r.createdAt)}</span>
            </li>
          ))}
          {report.planSubjects.map((t, i) => (
            <li key={`t${i}`}>
              <span>
                {who(t.by)} planned: “{t.subject}”
              </span>
              <span className="when">{t.date}</span>
            </li>
          ))}
        </ul>
      </details>

      {pending ? (
        <div className="row" style={{ marginTop: "0.8rem" }}>
          <span>{ACTIONS.find((a) => a.action === pending)?.confirm}</span>
          <button className="danger" onClick={() => void act(pending)} disabled={busy}>
            Confirm
          </button>
          <button className="ghost" onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="row" style={{ marginTop: "0.8rem" }}>
          {ACTIONS.map((a) => (
            <button
              key={a.action}
              className={a.className}
              disabled={busy}
              onClick={() => (a.confirm ? setPending(a.action) : void act(a.action))}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

/** Open reports for moderators, oldest first. */
export default function ReportReviewList() {
  const [reports, setReports] = useState<ReportForReview[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setReports(await api<ReportForReview[]>("/reports/review"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <p className="muted" style={{ maxWidth: "60ch" }}>
        Warn for a first, minor problem. End the pact when the reporter shouldn't stay with this
        person. Suspend for harassment, pressure to reveal, or repeat reports.
      </p>
      {error && <p className="error-text">{error}</p>}
      {reports && reports.length === 0 && <p className="muted">No open reports.</p>}
      <div className="review-list">
        {reports?.map((r) => (
          <ReportItem key={r.id} report={r} onDone={() => void load()} />
        ))}
      </div>
    </>
  );
}
