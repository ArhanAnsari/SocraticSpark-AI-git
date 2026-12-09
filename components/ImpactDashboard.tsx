"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Copy, Sparkles } from "lucide-react";
import { isFirebaseConfigured, subscribeImpactSessions, type ImpactSession } from "@/lib/firebase";

type ImpactStats = {
  total: number;
  before: number;
  after: number;
  subjects: Record<string, number>;
};

const emptyStats: ImpactStats = { total: 0, before: 0, after: 0, subjects: {} };

function summarizeSessions(sessions: ImpactSession[]): ImpactStats {
  return sessions.reduce<ImpactStats>((stats, session) => {
    stats.total += 1;
    stats.before += session.beforeConfidence;
    stats.after += session.afterConfidence;
    stats.subjects[session.subject] = (stats.subjects[session.subject] ?? 0) + 1;
    return stats;
  }, { ...emptyStats, subjects: {} });
}

export default function ImpactDashboard({
  streak,
  confidenceJump,
  xp,
  solvedCount,
}: {
  streak: number;
  confidenceJump: number;
  xp: number;
  solvedCount: number;
}) {
  const [stats, setStats] = useState<ImpactStats>(emptyStats);
  const [notice, setNotice] = useState("");
  const [copyDone, setCopyDone] = useState(false);
  const [live, setLive] = useState(isFirebaseConfigured());
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeImpactSessions(
    (sessions) => {
      setStats(summarizeSessions(sessions));
      setLive(isFirebaseConfigured());
      setNotice("");
    },
    (error) => setNotice(`Live impact stats unavailable: ${error.message}`),
    (message) => {
      setLive(false);
      setNotice(message);
    },
  ), []);

  const avgBefore = stats.total ? stats.before / stats.total : 0;
  const avgAfter = stats.total ? stats.after / stats.total : 0;
  const averageJump = avgAfter - avgBefore;
  const subjects = ["Physics", "Chemistry", "Math"];
  const maxSubject = Math.max(1, ...subjects.map((subject) => stats.subjects[subject] ?? 0));

  async function downloadCard() {
    if (!cardRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        backgroundColor: "#111827",
        cacheBust: true,
      });
      if (!dataUrl.startsWith("data:image/png;base64,") || dataUrl.length < 100) {
        throw new Error("The generated image was empty.");
      }
      const anchor = document.createElement("a");
      anchor.download = "socraticspark-impact-card.png";
      anchor.href = dataUrl;
      if ("download" in anchor) anchor.click();
      else window.open(dataUrl, "_blank", "noopener,noreferrer");
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? `Could not export card: ${error.message}` : "Could not export card.");
    }
  }

  async function copyPost() {
    const text = `Just turned a concept gap into a confidence boost with SocraticSpark AI! 📚✨\n\n${confidenceJump >= 0 ? "+" : ""}${confidenceJump} confidence points · ${streak}-day learning streak · #SolversLeague\n\nProud to be learning at [Your School Name]. Thanks @NIAT for inspiring the next generation of problem-solvers!`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("Clipboard access was blocked.");
      }
      setCopyDone(true);
      setNotice("");
      window.setTimeout(() => setCopyDone(false), 1800);
    } catch {
      setNotice("Clipboard access was blocked. Please copy the post manually.");
    }
  }

  return (
    <section className="impact-section" aria-labelledby="impact-title">
      <div className="impact-heading">
        <div><span className="eyebrow">LEARNING, IN REAL TIME</span><h2 id="impact-title">The ripple effect</h2></div>
        <span className={live ? "impact-live" : "impact-live local-impact"}><i /> {live ? "LIVE" : "LOCAL"}</span>
      </div>
      <div className="impact-stats">
        <div className="impact-stat primary-stat"><span className="stat-icon">✦</span><strong>{stats.total}</strong><span>concept gaps fixed</span></div>
        <div className="impact-stat"><strong>{stats.total ? `${averageJump >= 0 ? "+" : ""}${averageJump.toFixed(1)} pts` : "—"}</strong><span>average confidence jump <b>{stats.total ? `(${avgBefore.toFixed(1)} → ${avgAfter.toFixed(1)} / 5)` : "your journey starts here"}</b></span></div>
      </div>
      <div className="subject-chart">
        <div className="chart-title"><span>SUBJECT BREAKDOWN</span><span>community sessions</span></div>
        {subjects.map((subject) => {
          const amount = stats.subjects[subject] ?? 0;
          return <div key={subject} className="chart-row"><span>{subject}</span><div className="chart-track"><i style={{ width: `${(amount / maxSubject) * 100}%` }} /></div><b>{amount}</b></div>;
        })}
      </div>
      {notice && <p className="dashboard-notice" role="status">{notice}</p>}

      <div className="share-card" ref={cardRef}>
        <div className="share-card-top"><span className="share-logo"><Sparkles size={16} fill="currentColor" /> SocraticSpark</span><span className="share-label">MY LEARNING IMPACT</span></div>
        <div className="share-main"><span className="share-orbit">✦</span><div><h3>Small steps.<br />Bright sparks.</h3><p>Every concept clicked is a win.</p></div></div>
        <div className="share-metrics">
          <div><strong>{streak}</strong><span>DAY STREAK</span></div>
          <div><strong>{confidenceJump >= 0 ? "+" : ""}{confidenceJump}</strong><span>LAST CONFIDENCE</span></div>
          <div><strong>{xp}</strong><span>TOTAL XP</span></div>
          <div><strong>{solvedCount}</strong><span>SOLVED</span></div>
        </div>
        <div className="share-card-bottom"><span>#SolversLeague</span><span>Keep asking why.</span></div>
      </div>
      <div className="share-actions">
        <button className="download-button" onClick={() => void downloadCard()}><ArrowDownToLine size={15} /> Download PNG Card</button>
        <button className="copy-button" onClick={() => void copyPost()}>{copyDone ? <Sparkles size={15} /> : <Copy size={15} />}{copyDone ? "Copied!" : "Copy LinkedIn Post"}</button>
      </div>
    </section>
  );
}
