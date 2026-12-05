import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BoxMark from "../components/BoxMark";
import AnonymousMark from "../components/AnonymousMark";
import ThemeToggle from "../components/ThemeToggle";

/** Large version of the box mark for the hero — anonymous box over proven box. */
function HeroBoxes() {
  return (
    <div className="box-diagram" aria-hidden>
      <svg width="260" height="290" viewBox="0 0 260 290" fill="none">
        {/* dashed connectors */}
        <path
          d="M40 96 V150 M220 96 V150 M130 120 V176"
          stroke="var(--rule-strong)"
          strokeWidth="1.4"
          strokeDasharray="3 4"
        />
        {/* top box — open wireframe (anonymous) */}
        <path
          d="M130 14 L242 66 L130 118 L18 66 Z"
          stroke="var(--text-dim)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M18 66 V86 L130 138 V118 Z M242 66 V86 L130 138 V118 Z"
          stroke="var(--text-dim)"
          strokeWidth="1.4"
          strokeLinejoin="round"
          opacity="0.5"
        />
        {/* bottom box — solid ink (revealed / proof of effort) */}
        <path
          d="M130 150 L242 202 L130 254 L18 202 Z"
          fill="var(--ink)"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M18 202 V226 L130 278 V254 Z"
          fill="var(--ink-strong)"
          stroke="var(--ink-strong)"
          strokeWidth="1.6"
          strokeLinejoin="round"
          opacity="0.85"
        />
        <path
          d="M242 202 V226 L130 278 V254 Z"
          fill="var(--ink)"
          stroke="var(--ink)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="landing">
      <nav className="landing-nav">
        <span className="brand">
          <BoxMark />
          Blue-Box
        </span>
        <div className="row">
          <ThemeToggle />
          {user ? (
            <Link to="/dashboard" style={{ borderBottom: "none" }}>
              <button>Go to dashboard</button>
            </Link>
          ) : (
            <Link to="/login" style={{ borderBottom: "none" }}>
              <button className="secondary">Log in</button>
            </Link>
          )}
        </div>
      </nav>

      {/* ── Hero ── */}
      <header className="hero">
        <div>
          <span className="eyebrow">Anonymous study accountability</span>
          <h1>
            Prove the work.
            <br />
            <span className="ink">Earn the face.</span>
          </h1>
          <p className="lede">
            Studying is easy to skip when nobody notices. Blue-Box pairs you with one anonymous
            student preparing for something just as hard — JEE, NEET, UPSC, GATE, placements — and
            every day you both see whether the other showed up. No photos, no chat, no browsing.
            Names stay hidden until your pact reaches 30 days and you both choose to reveal.
          </p>
          <div className="hero-cta">
            {user ? (
              <Link to="/dashboard" style={{ borderBottom: "none" }}>
                <button>Open your ledger</button>
              </Link>
            ) : (
              <>
                <Link to="/register" style={{ borderBottom: "none" }}>
                  <button>Start your first pact</button>
                </Link>
                <Link to="/login" style={{ borderBottom: "none" }}>
                  <button className="secondary">I already have an account</button>
                </Link>
              </>
            )}
          </div>
          <div className="count-row">
            <div className="metric">
              <div className="n">1</div>
              <div className="l">partner at a time</div>
            </div>
            <div className="metric">
              <div className="n">0</div>
              <div className="l">photos, ever</div>
            </div>
            <div className="metric">
              <div className="n">30d</div>
              <div className="l">to earn a reveal</div>
            </div>
          </div>
        </div>
        <HeroBoxes />
      </header>

      {/* ── How matching actually works ── */}
      <section className="section">
        <h2 className="section-title">How a pact works</h2>
        <p className="section-sub">
          You never browse or pick. You're matched once, then the only thing that moves the
          relationship forward is showing up.
        </p>
        <div className="beforeafter">
          <div className="ba-col before">
            <span className="eyebrow">Before you're matched</span>
            <div className="partner-head" style={{ marginBottom: "0.9rem" }}>
              <AnonymousMark seed="preview-you" size={44} />
              <div className="who">
                <span className="code">You</span>
                <span className="muted">Anonymous · a study goal · a schedule</span>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              You verify once with a live selfie that stays private, then join a queue with a goal,
              a study window, and a daily target. Matching weighs timezone, schedule overlap, goal
              similarity, and reliability — then hands you exactly one person.
            </p>
          </div>

          <div className="arrow" aria-hidden>
            →
          </div>

          <div className="ba-col after">
            <span className="eyebrow">After you're matched</span>
            <div className="partner-head" style={{ marginBottom: "0.9rem" }}>
              <AnonymousMark seed="R7-CEDAR-92" size={44} />
              <div className="who">
                <span className="code">R7-CEDAR-92</span>
                <span className="tag good" style={{ marginTop: "0.2rem" }}>
                  Checked in today
                </span>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              You see their streak, reliability, and whether they showed up — never their name or
              face. Send a fixed reaction, keep your own streak, and after enough consistent days
              you may both choose to reveal.
            </p>
          </div>
        </div>
      </section>

      {/* ── Daily loop ── */}
      <section className="section">
        <h2 className="section-title">Your daily loop</h2>
        <p className="section-sub">
          There's no camera and no screenshots. The proof is a record your partner sees every day,
          and a reliability score that follows you to every future pact.
        </p>
        <ol className="loop">
          <li className="loop-step">
            <span className="loop-n">1</span>
            <h3>Set your bar</h3>
            <p>
              When you sign up you choose a daily study target and the hours you usually study.
              That's the standard you're held to.
            </p>
          </li>
          <li className="loop-step">
            <span className="loop-n">2</span>
            <h3>Run a focus session</h3>
            <p>
              Start a timer for the block you're about to study. While it runs, your partner can see
              you're studying right now.
            </p>
          </li>
          <li className="loop-step">
            <span className="loop-n">3</span>
            <h3>Check in</h3>
            <p>
              When the day's work is done, check in. Your partner sees it, along with how many
              minutes you studied today.
            </p>
          </li>
          <li className="loop-step">
            <span className="loop-n">4</span>
            <h3>Show up for them</h3>
            <p>
              You see their day the same way. Send a fixed reaction like "Keep going" or "Proud of
              you". There's no chat to get lost in.
            </p>
          </li>
        </ol>
        <p className="loop-note">
          <strong>Skipping has a cost.</strong> Miss two days in a row and the pact is marked at
          risk. Miss five and it ends, and your reliability score drops where every future partner
          will see it.
        </p>
      </section>

      {/* ── Manifesto ── */}
      <section className="section">
        <h2 className="section-title">What Blue-Box is built on</h2>
        <p className="section-sub">
          Four choices that make this a discipline tool instead of a social app.
        </p>
        <div className="manifesto">
          <div className="tenet">
            <div className="over">
              Discipline <em>over</em> appearance
            </div>
            <p className="gloss">
              No photos, no bios about looks. The only thing partners see is whether you did the
              work.
            </p>
          </div>
          <div className="tenet">
            <div className="over">
              Consistency <em>over</em> motivation
            </div>
            <p className="gloss">
              Streaks and reliability reward showing up on the flat days, not just the inspired
              ones.
            </p>
          </div>
          <div className="tenet">
            <div className="over">
              Trust <em>over</em> identity
            </div>
            <p className="gloss">
              You stay anonymous until trust is earned. Reveal is mutual, optional, and never
              automatic.
            </p>
          </div>
          <div className="tenet">
            <div className="over">
              Accountability <em>over</em> social media
            </div>
            <p className="gloss">
              No feed, no likes, no followers, no chat. One partner, one pact, one honest record.
            </p>
          </div>
        </div>
      </section>

      <footer className="landing-foot">
        <p style={{ margin: 0 }}>
          Blue-Box is not a dating app, a social feed, or a chat app. Every member is 18+ and
          verified as a real person. No profile photos, real names before reveal, social handles, or
          unrestricted messaging.
        </p>
      </footer>
    </div>
  );
}
