import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import { useAuth } from "../context/AuthContext";
import type { MyVerification } from "../lib/types";
import Icon from "../components/Icon";

/** Longest edge of the uploaded selfie; enough to review, small to store. */
const MAX_EDGE = 720;

type Stage = "intro" | "camera" | "preview" | "submitting";

function formatGender(g?: string) {
  return g === "FEMALE" ? "female" : g === "MALE" ? "male" : "—";
}

/** Seconds left until an ISO timestamp, floored at zero. */
function secondsUntil(iso?: string | null) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

export default function VerifyPage() {
  const { profile } = useAuth();
  const [me, setMe] = useState<MyVerification | null>(null);
  const [stage, setStage] = useState<Stage>("intro");
  const [gesture, setGesture] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const load = useCallback(async () => {
    try {
      setMe(await api<MyVerification>("/verification/me"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load verification");
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    void load();
    const socket = getSocket();
    const onUpdate = () => void load();
    socket?.on("verification:updated", onUpdate);
    return () => {
      socket?.off("verification:updated", onUpdate);
      stopCamera();
    };
  }, [load, stopCamera]);

  // Countdown for the gesture challenge.
  useEffect(() => {
    if (!expiresAt) return;
    setSecondsLeft(secondsUntil(expiresAt));
    const id = window.setInterval(() => setSecondsLeft(secondsUntil(expiresAt)), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  async function openCamera() {
    stopCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    streamRef.current = stream;
    setStage("camera");
    // The <video> mounts with the "camera" stage; attach on the next frame.
    requestAnimationFrame(() => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play();
      }
    });
  }

  async function start() {
    setError("");
    try {
      const challenge = await api<{ gesture: string; challengeExpiresAt: string }>(
        "/verification/challenge",
        { method: "POST" }
      );
      setGesture(challenge.gesture);
      setExpiresAt(challenge.challengeExpiresAt);
      await openCamera();
    } catch (err) {
      if (err instanceof DOMException) {
        setError(
          err.name === "NotAllowedError"
            ? "Camera access was blocked. Allow the camera for this site and try again."
            : "No camera was found. Verification needs a live photo from a camera."
        );
      } else {
        setError(err instanceof Error ? err.message : "Could not start verification");
      }
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setPhoto(blob);
        setPhotoUrl(URL.createObjectURL(blob));
        setStage("preview");
        stopCamera();
      },
      "image/jpeg",
      0.85
    );
  }

  async function retake() {
    setPhoto(null);
    setPhotoUrl(null);
    setError("");
    try {
      await openCamera();
    } catch {
      setError("Could not reopen the camera.");
    }
  }

  async function submit() {
    if (!photo) return;
    setError("");
    setStage("submitting");
    try {
      await api("/verification/selfie", { method: "POST", raw: photo });
      setStage("intro");
      setPhoto(null);
      setPhotoUrl(null);
      setGesture(null);
      setExpiresAt(null);
      await load();
    } catch (err) {
      setStage("preview");
      setError(err instanceof Error ? err.message : "Could not submit your selfie");
    }
  }

  function cancel() {
    stopCamera();
    setStage("intro");
    setPhoto(null);
    setPhotoUrl(null);
  }

  if (!me) {
    return (
      <div className="narrow" style={{ paddingTop: "4vh" }}>
        <p className="muted">{error || "Loading…"}</p>
      </div>
    );
  }

  const expired = !!expiresAt && secondsLeft === 0;
  const mmss = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="narrow" style={{ paddingTop: "4vh" }}>
      <div className="verify-card">
        <span className="eyebrow">Identity verification</span>

        {me.status === "APPROVED" && (
          <>
            <h1>You're verified</h1>
            <p className="muted">
              A reviewer confirmed you're a real person. Partners see a verified badge, and your
              selfie stays private unless you both choose to reveal.
            </p>
            <Link to="/matching" className="btn lg">
              Find a partner
            </Link>
          </>
        )}

        {me.status === "PENDING" && (
          <>
            <h1>Your selfie is being reviewed</h1>
            <p className="muted">
              A Blue-Box reviewer will check it, usually within a day. This page updates on its own
              when there's a decision.
            </p>
            <span className="status idle">Under review</span>
          </>
        )}

        {me.status !== "APPROVED" && me.status !== "PENDING" && stage === "intro" && (
          <>
            <h1>Prove you're a real person</h1>
            <p className="muted">
              Before you're matched, take a live selfie while doing a gesture we pick at random. A
              reviewer checks it once, so every partner on Blue-Box is a real, verified person.
            </p>

            {me.status === "REJECTED" && me.rejectionReason && (
              <div className="verify-reject">
                <strong>Your last selfie wasn't approved.</strong> {me.rejectionReason}
              </div>
            )}

            <ul className="factor-list assure">
              <li>
                <Icon name="check" size={18} />
                <div>
                  <strong>Private</strong>
                  Your selfie is encrypted. Only a reviewer sees it, and your partner sees it only
                  if you both choose to reveal.
                </div>
              </li>
              <li>
                <Icon name="check" size={18} />
                <div>
                  <strong>Deleted if rejected</strong>A selfie that isn't approved is deleted
                  straight away.
                </div>
              </li>
              <li>
                <Icon name="check" size={18} />
                <div>
                  <strong>Checked against your profile</strong>
                  The reviewer confirms you look like your profile: {profile?.age ?? "—"},{" "}
                  {formatGender(profile?.gender)}. These lock once you submit, so fix them in{" "}
                  <Link to="/profile">Profile</Link> first if needed.
                </div>
              </li>
            </ul>

            <button className="lg" onClick={() => void start()} disabled={me.attemptsLeft === 0}>
              {me.status === "REJECTED" ? "Try again" : "Start verification"}
            </button>
            {me.attemptsLeft < 5 && (
              <p className="field-hint" style={{ marginTop: "0.6rem" }}>
                {me.attemptsLeft} attempt{me.attemptsLeft === 1 ? "" : "s"} left
              </p>
            )}
          </>
        )}

        {(stage === "camera" || stage === "preview" || stage === "submitting") && gesture && (
          <>
            <div className="verify-gesture">
              <div>
                <span className="eyebrow">Do this in your selfie</span>
                <p>{gesture}</p>
              </div>
              <span className={`verify-timer${expired ? " expired" : ""}`} aria-live="polite">
                {expired ? "Expired" : `${mmss} left`}
              </span>
            </div>

            {stage === "camera" && (
              <>
                <div className="verify-frame">
                  {/* Mirrored like a mirror; the captured photo is not. */}
                  <video ref={videoRef} playsInline muted className="mirror" />
                </div>
                <div className="row" style={{ justifyContent: "center", marginTop: "1rem" }}>
                  <button onClick={capture} disabled={expired}>
                    Take photo
                  </button>
                  <button className="secondary" onClick={cancel}>
                    Cancel
                  </button>
                </div>
              </>
            )}

            {(stage === "preview" || stage === "submitting") && photoUrl && (
              <>
                <div className="verify-frame">
                  <img src={photoUrl} alt="Your selfie" />
                </div>
                <p className="field-hint" style={{ marginTop: "0.6rem" }}>
                  Check that your face and the gesture are both clearly visible.
                </p>
                <div className="row" style={{ justifyContent: "center", marginTop: "0.6rem" }}>
                  <button
                    onClick={() => void submit()}
                    disabled={expired || stage === "submitting"}
                  >
                    {stage === "submitting" ? "Submitting…" : "Submit for review"}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => void retake()}
                    disabled={stage === "submitting"}
                  >
                    Retake
                  </button>
                </div>
              </>
            )}

            {expired && (
              <button
                className="secondary"
                style={{ marginTop: "0.8rem" }}
                onClick={() => void start()}
              >
                Get a new gesture
              </button>
            )}
          </>
        )}

        {error && (
          <p className="error-text" style={{ marginTop: "0.8rem" }}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
