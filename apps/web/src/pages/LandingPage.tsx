import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BoxMark from "../components/BoxMark";
import AnonymousMark from "../components/AnonymousMark";
import ThemeToggle from "../components/ThemeToggle";
import Icon from "../components/Icon";
import { STOIC_URL } from "../lib/companion";

// Two weeks of a pact, for the specimen: f = target met, p = part, x = missed, r = rest, t = today.
const YOU = "ffpfffrffpffft";
const THEM = "fpffxffrfffpft";

function MiniStrip({ days, label }: { days: string; label: string }) {
  const cls: Record<string, string> = { f: "", p: "l2", x: "x", r: "r", t: "t" };
  return (
    <div className="mini-strip" role="img" aria-label={label}>
      {days.split("").map((d, i) => (
        <i key={i} className={cls[d]} />
      ))}
    </div>
  );
}

/** The product itself, drawn with its own parts: what a pact looks like on day 17. */
function Specimen() {
  return (
    <figure className="specimen" style={{ margin: 0 }} aria-label="Example of a Blue-Box pact">
      <header>
        <div className="partner-head">
          <AnonymousMark seed="R7-CEDAR-92" size={36} />
          <div className="who">
            <span className="code" style={{ fontSize: "0.95rem" }}>
              R7-CEDAR-92
            </span>
            <span className="muted small">GATE CS 2027 · studies 19:00–23:00</span>
          </div>
        </div>
        <span className="muted small tnum">Day 17 of 30</span>
      </header>
      <div className="person">
        <div className="spread">
          <strong>You</strong>
          <span className="status done">Checked in · 2h 40m</span>
        </div>
        <MiniStrip days={YOU} label="Your last 14 days: one rest day, no misses" />
      </div>
      <div className="person">
        <div className="spread">
          <strong>Your partner</strong>
          <span className="status live">Studying now · 23 min</span>
        </div>
        <MiniStrip days={THEM} label="Your partner's last 14 days: one missed day, one rest day" />
      </div>
      <footer>
        <span>
          They sent you <strong style={{ color: "var(--text)" }}>“Keep going”</strong>
        </span>
        <span className="small">8:12 pm</span>
      </footer>
    </figure>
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
        <div className="end">
          <ThemeToggle />
          {user ? (
            <Link to="/dashboard" className="btn">
              Open Blue-Box
            </Link>
          ) : (
            <Link to="/login" className="btn secondary">
              Log in
            </Link>
          )}
        </div>
      </nav>

      <header className="hero">
        <div>
          <h1>
            Prove the work.
            <br />
            <span className="ink">Earn the face.</span>
          </h1>
          <p className="lede">
            Studying is easy to skip when nobody notices. Blue-Box pairs you with{" "}
            <strong>one anonymous student</strong> preparing for something just as hard (JEE, NEET,
            UPSC, GATE, CAT, placements), and every day you both see whether the other showed up. No
            photos, no chat, no browsing. Names stay hidden until your pact reaches 30 days and you
            both choose to reveal.
          </p>
          <div className="hero-cta">
            {user ? (
              <Link to="/dashboard" className="btn lg">
                Go to today
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn lg">
                  Start your first pact
                </Link>
                <Link to="/login" className="btn lg ghost">
                  I have an account
                </Link>
              </>
            )}
          </div>
          <p className="hero-fine">
            For students 18 to 30. Every member is verified as a real person.
          </p>
        </div>
        <Specimen />
      </header>

      <section className="section">
        <div className="section-grid">
          <div>
            <h2 className="section-title">How a pact works</h2>
            <p className="section-sub">
              You never browse or pick. You're matched once, and the only thing that moves the pact
              forward is showing up.
            </p>
          </div>
          <div>
            <ol className="steps-lg">
              <li>
                <div>
                  <h3>Verify once and set your bar</h3>
                  <p>
                    Take one live selfie that stays private. Choose a study goal, the hours you
                    usually study and a daily target. That's the standard you're held to.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Get matched with one person</h3>
                  <p>
                    Matching weighs time zone, schedule overlap, goal and reliability, then gives
                    you exactly one partner. You see their goal, streak and reliability, never their
                    name or face.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Study, then check in</h3>
                  <p>
                    Start a focus session and your partner sees you're studying right now. When the
                    day's work is done, check in. They see it, with the minutes you put in.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <h3>Show up for them</h3>
                  <p>
                    You see their day the same way. Send one of six fixed reactions like "Keep
                    going" or "Proud of you". After 30 days, you may both choose to reveal.
                  </p>
                </div>
              </li>
            </ol>
            <p className="cost">
              <strong>Skipping has a cost.</strong> Miss two days in a row and the pact is marked at
              risk. Miss five and it ends, and your reliability score drops where every future
              partner will see it.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-grid">
          <div>
            <h2 className="section-title">What you won't find</h2>
          </div>
          <div>
            <ul className="nots">
              <li>
                <s>Profile photos</s>
              </li>
              <li>
                <s>Chat</s>
              </li>
              <li>
                <s>A feed</s>
              </li>
              <li>
                <s>Likes</s>
              </li>
              <li>
                <s>Followers</s>
              </li>
              <li>
                <s>Browsing people</s>
              </li>
            </ul>
            <p className="nots-gloss">
              Blue-Box is a discipline tool, not a social app. Partners see whether you did the work
              and nothing else. You stay anonymous until trust is earned, and a reveal only happens
              if you both say yes.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-grid">
          <div>
            <span className="eyebrow">From the same maker</span>
            <h2 className="section-title">For the phone in your hand</h2>
          </div>
          <div>
            <p className="companion-lede">
              Blue-Box keeps you showing up for someone. <strong>STOIC</strong> deals with what
              pulls you away: a free Android app that puts pauses and daily limits on distracting
              apps, keeps them closed at bedtime, and can block apps or switch the internet off
              while you focus. Everything stays on your phone.
            </p>
            <a className="btn secondary" href={STOIC_URL} target="_blank" rel="noopener">
              Get STOIC for Android <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </section>

      <footer className="landing-foot">
        <p>
          Blue-Box is not a dating app, a social feed or a chat app. Every member is 18+ and
          verified as a real person. No profile photos, real names before reveal, social handles or
          unrestricted messaging.
        </p>
        <span className="brand" style={{ fontSize: "1rem" }}>
          <BoxMark size={20} />
          Blue-Box
        </span>
      </footer>
    </div>
  );
}
