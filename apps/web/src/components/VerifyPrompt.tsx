import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { MyVerification } from "../lib/types";

/** Nudges unverified users toward verification; renders nothing once approved. */
export default function VerifyPrompt() {
  const [me, setMe] = useState<MyVerification | null>(null);

  useEffect(() => {
    api<MyVerification>("/verification/me")
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  if (!me || me.status === "APPROVED") return null;

  const pending = me.status === "PENDING";
  return (
    <div className="card verify-prompt">
      <div>
        <strong>{pending ? "Your selfie is being reviewed" : "Verify to get matched"}</strong>
        <p className="muted" style={{ margin: "0.2rem 0 0" }}>
          {pending
            ? "You can join the matching queue once it's approved."
            : me.status === "REJECTED"
              ? "Your last selfie wasn't approved. It only takes a minute to retake."
              : "One live selfie proves you're a real person. It stays private unless you both reveal."}
        </p>
      </div>
      <Link to="/verify" style={{ borderBottom: "none" }}>
        <button className={pending ? "secondary" : undefined}>
          {pending ? "View status" : "Verify now"}
        </button>
      </Link>
    </div>
  );
}
