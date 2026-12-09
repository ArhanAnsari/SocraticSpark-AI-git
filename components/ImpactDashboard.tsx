"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Copy, Sparkles } from "lucide-react";
import { onSnapshot, collection, query, type Unsubscribe } from "firebase/firestore";
import { ensureAnonymousUser, getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase";

type ImpactStats = {
  total: number;
  before: number;
  after: number;
  subjects: Record<string, number>;
};

const emptyStats: ImpactStats = { total: 0, before: 0, after: 0, subjects: {} };

export default function ImpactDashboard({ streak, confidenceJump }: { streak: number; confidenceJump: number }) {
  const [stats, setStats] = useState<ImpactStats>(emptyStats);
  const [notice, setNotice] = useState("");
  const [copyDone, setCopyDone] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    let unsubscribe: Unsubscribe | undefined;
    let active = true;
    void ensureAnonymousUser()
      .then(() => {
        if (!active) return;
        const db = getFirebaseDb();
        unsubscribe = onSnapshot(query(collection(db, "impactEvents")), (snapshot) => {
          const next = { ...emptyStats, subjects: {} as Record<string, number> };
          snapshot.forEach((item) => {
            const data = item.data();
            if (typeof data.beforeConfidence !== "number" || typeof data.afterConfidence !== "number") return;
            next.total += 1;
            next.before += data.beforeConfidence;
            next.after += data.afterConfidence;
            const subject = typeof data.subject === "string" ? data.subject : "Other";
            next.subjects[subject] = (next.subjects[subject] ?? 0) + 1;
          });
          setStats(next);
          setNotice("");
        }, (error) => {
          setNotice(`Live impact stats unavailable: ${error.message}`);
        });
      })
      .catch((error: unknown) => setNotice(error instanceof Error ? `Live impact stats unavailable: ${error.message}` : "Live impact stats unavailable."));
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const avgBefore = stats.total ? stats.before / stats.total : 0;
  const avgAfter = stats.total ? stats.after / stats.total : 0;
  const uplift = avgBefore > 0 ? Math.round(((avgAfter - avgBefore) / avgBefore) * 100) : 0;
  const subjects = ["Physics", "Chemistry", "Math"];
  const maxSubject = Math.max(1, ...subjects.map((subject) => stats.subjects[subject] ?? 0));

  async function downloadCard() {
    if (!cardRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, backgroundColor: "#111827" });
      const anchor = document.createElement("a");
      anchor.download = "socraticspark-impact-card.png";
      anchor.href = dataUrl;
      anchor.click();
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? `Could not export card: ${error.message}` : "Could not export card.");
    }
  }

  async function copyPost() {
    const text = `Just turned a concept gap into a confidence boost with SocraticSpark AI! 📚✨\n\n${confidenceJump >= 0 ? "+" : ""}${confidenceJump} confidence points · ${streak}-day learning streak · #SolversLeague\n\nProud to be learning at [Your School Name]. Thanks @NIAT for inspiring the next generation of problem-solvers!`;
    try {
      await navigator.clipboard.writeText(text);
      setCopyDone(true);
      window.setTimeout(() => setCopyDone(false), 1800);
    } catch {
      setNotice("Clipboard access was blocked. Please copy the post manually.");
    }
  }

  return (
    <section className="impact-section" aria-labelledby="impact-title">
      <div className="impact-heading">
        <div><span className="eyebrow">LEARNING, IN REAL TIME</span><h2 id="impact-title">The ripple effect</h2></div>
        <span className="impact-live"><i /> LIVE</span>
      </div>
      <div className="impact-stats">
        <div className="impact-stat primary-stat"><span className="stat-icon">✦</span><strong>{stats.total}</strong><span>concept gaps fixed</span></div>
        <div className="impact-stat"><strong>{stats.total ? `${avgBefore.toFixed(1)}/5 → ${avgAfter.toFixed(1)}/5` : "—"}</strong><span>average confidence <b>{stats.total ? `(${uplift >= 0 ? "+" : ""}${uplift}%)` : "your journey starts here"}</b></span></div>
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
        <div className="share-metrics"><div><strong>{streak}</strong><span>DAY STREAK</span></div><div><strong>{confidenceJump >= 0 ? "+" : ""}{confidenceJump}</strong><span>CONFIDENCE</span></div><div><strong>+50</strong><span>XP EARNED</span></div></div>
        <div className="share-card-bottom"><span>#SolversLeague</span><span>Keep asking why.</span></div>
      </div>
      <div className="share-actions">
        <button className="download-button" onClick={() => void downloadCard()}><ArrowDownToLine size={15} /> Download PNG Card</button>
        <button className="copy-button" onClick={() => void copyPost()}>{copyDone ? <Sparkles size={15} /> : <Copy size={15} />}{copyDone ? "Copied!" : "Copy LinkedIn Post"}</button>
      </div>
    </section>
  );
}
