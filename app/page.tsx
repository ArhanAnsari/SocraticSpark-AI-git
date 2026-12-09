"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";
import katex from "katex";
import NextImage from "next/image";
import ImpactDashboard from "@/components/ImpactDashboard";
import { getDemoFallback } from "@/lib/demo-fallback";
import {
  saveStudySession,
  subscribeUserStats,
  type UserStats,
} from "@/lib/firebase";

function InlineMath({ math }: { math: string }) {
  const html = katex.renderToString(math, {
    throwOnError: false,
    displayMode: false,
  });
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

type Subject = "Physics" | "Chemistry" | "Math";
type Language = "English" | "Hinglish" | "Hindi" | "Marathi";
type ChatMessage = { role: "user" | "assistant"; content: string; language?: Language; practiceQuestion?: string; practiceOptions?: string[] };
type TutorResponse = { reply: string; masteryComplete: boolean; practiceQuestion?: string; practiceOptions?: string[] };
type SliderStyle = CSSProperties & { "--range-progress": string };
type ImageAttachment = { imageBase64: string; mimeType: string; fileName: string; fileSize: number };

const demos: Array<{ subject: Subject; label: string; prompt: string; attempt: string }> = [
  {
    subject: "Physics",
    label: "Rotational torque",
    prompt: "A force of 10 N is applied perpendicular to a 2 m wrench. Find the torque.",
    attempt: "My attempt: torque = 10 / 2 = 5 N m.",
  },
  {
    subject: "Chemistry",
    label: "SN1 carbocation shift",
    prompt: "During an SN1 reaction, can a carbocation rearrange before the nucleophile attacks?",
    attempt: "My attempt: no, the nucleophile attacks immediately so rearrangement cannot happen.",
  },
  {
    subject: "Math",
    label: "Definite integral property",
    prompt: "Evaluate the integral from 0 to pi of x sin(x) dx.",
    attempt: "My attempt: since sin(x) is symmetric, the integral is zero.",
  },
];

const languages: Language[] = ["English", "Hinglish", "Hindi", "Marathi"];

function initials(subject: Subject) {
  return subject === "Physics" ? "P" : subject === "Chemistry" ? "C" : "M";
}

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function renderRichLine(line: string): ReactNode {
  return line.split(/(\*\*.*?\*\*|\$[^$]+\$)/g).map((token, index) => {
    if (token.startsWith("$") && token.endsWith("$")) return <InlineMath key={index} math={token.slice(1, -1)} />;
    if (token.startsWith("**") && token.endsWith("**")) return <strong key={index}>{token.slice(2, -2)}</strong>;
    return token;
  });
}

async function compressImage(file: File): Promise<ImageAttachment> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  if (file.size > 4.5 * 1024 * 1024) {
    throw new Error("Images must be smaller than 4.5 MB.");
  }
  const image = new Image();
  const source = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not read that image."));
      image.src = source;
    });
    const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is not available in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    return {
      imageBase64: dataUrl.split(",")[1],
      mimeType: "image/jpeg",
      fileName: file.name,
      fileSize: file.size,
    };
  } finally {
    URL.revokeObjectURL(source);
  }
}

export default function Home() {
  const [subject, setSubject] = useState<Subject>("Physics");
  const [language, setLanguage] = useState<Language>("English");
  const [examMode, setExamMode] = useState("JEE");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [before, setBefore] = useState(3);
  const [after, setAfter] = useState(4);
  const [showAfter, setShowAfter] = useState(false);
  const [image, setImage] = useState<ImageAttachment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dark, setDark] = useState(false);
  const [stats, setStats] = useState<UserStats>({ streak: 0, xp: 0, solvedCount: 0, lastActivityDate: null });
  const [syncNotice, setSyncNotice] = useState("");
  const [savingProgress, setSavingProgress] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const threadEnd = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  useEffect(() => subscribeUserStats(
    setStats,
    (caught) => setError(`Learning stats unavailable: ${caught.message}`),
    setSyncNotice,
  ), []);
  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function askTutor(
    text: string,
    selectedImage = image,
    selectedSubject = subject,
    options: { resetHistory?: boolean; offlineFallback?: TutorResponse } = {},
  ) {
    if (busyRef.current || (!text.trim() && !selectedImage)) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const responseLanguage = language;
    const history = options.resetHistory ? [] : messages;
    const userMessage = text.trim() || "Can you help me understand this problem?";
    const nextMessages: ChatMessage[] = [...history, { role: "user", content: userMessage }];
    setMessages(nextMessages);
    setMessage("");
    setImage(null);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        signal: AbortSignal.timeout(20_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          imageBase64: selectedImage?.imageBase64,
          mimeType: selectedImage?.mimeType,
          subject: selectedSubject,
          examMode,
          language: responseLanguage,
          chatHistory: history.slice(-10).map((item) => ({
            ...item,
            content: item.practiceQuestion && item.practiceOptions
              ? `${item.content}\nPractice question: ${item.practiceQuestion}\nOptions: ${item.practiceOptions.join("; ")}`
              : item.content,
          })),
        }),
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => null);
        throw new Error(detail?.error || "The tutor could not respond. Please try again.");
      }
      const result = (await response.json()) as TutorResponse;
      setMessages([...nextMessages, {
        role: "assistant",
        content: result.reply,
        language: responseLanguage,
        ...(result.practiceQuestion ? { practiceQuestion: result.practiceQuestion } : {}),
        ...(result.practiceOptions ? { practiceOptions: result.practiceOptions } : {}),
      }]);
      if (result.masteryComplete) {
        setShowAfter(true);
      }
    } catch (caught) {
      if (options.offlineFallback) {
        setMessages([...nextMessages, {
          role: "assistant",
          content: options.offlineFallback.reply,
          language: responseLanguage,
        }]);
        setError("Connection unavailable. Showing the offline demo explanation.");
      } else {
        setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
        setMessages(history);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function startDemo(index: number) {
    const demo = demos[index];
    setSubject(demo.subject);
    setMessages([]);
    setBefore(3);
    setShowAfter(false);
    void askTutor(`${demo.prompt}\n\n${demo.attempt}`, null, demo.subject, {
      resetHistory: true,
      offlineFallback: {
        reply: getDemoFallback(language, demo.subject),
        masteryComplete: false,
      },
    });
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      setImage(await compressImage(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not process that image.");
    }
  }

  const latestAssistantIndex = messages.findLastIndex((item) => item.role === "assistant");

  async function finishSession() {
    setSavingProgress(true);
    try {
      const nextStats = await saveStudySession({
        subject,
        prompt: messages.findLast((item) => item.role === "user")?.content ?? "Tutor session",
        beforeConfidence: before,
        afterConfidence: after,
        conceptGap: messages.findLast((item) => item.role === "assistant")?.content.slice(0, 350) ?? "",
      });
      setStats(nextStats);
      setShowAfter(false);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? `Session couldn't be saved: ${caught.message}` : "Session couldn't be saved.");
    } finally {
      setSavingProgress(false);
    }
  }

  return (
    <main className={dark ? "app-shell dark-theme" : "app-shell"}>
      <div className="phone-frame">
        <header className="top-header">
          <a className="brand" href="#" aria-label="SocraticSpark home">
            <span className="brand-mark"><Sparkles size={18} fill="currentColor" /></span>
            <span>Socratic<span className="brand-accent">Spark</span><sup> AI</sup></span>
          </a>
          <div className="header-actions">
            <span className="streak-pill"><Flame size={15} fill="currentColor" /> {stats.streak} day streak</span>
            <button className="icon-button theme-toggle" onClick={() => setDark(!dark)} aria-label="Toggle color theme">
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>
        {syncNotice && <p className="sync-notice" role="status">{syncNotice}</p>}

        <section className="welcome">
          <div className="eyebrow"><span className="live-dot" /> YOUR PERSONAL CONCEPT COACH</div>
          <h1>Hey, ready to<br /><span>think it through?</span></h1>
          <p>Bring a question. Leave with the understanding.</p>
        </section>

        <section className="demo-section" aria-label="Judge demo problems">
          <div className="section-kicker"><span>⚡</span> 1-CLICK JUDGE DEMO <span className="demo-fast">~5 SEC</span></div>
          <div className="demo-list">
            {demos.map((demo, index) => (
              <button key={demo.label} className={`demo-card demo-${initials(demo.subject).toLowerCase()}`} onClick={() => startDemo(index)} disabled={busy}>
                <span className="demo-subject">{initials(demo.subject)}</span>
                <span className="demo-label">{demo.label}<small>{demo.subject}</small></span>
                <span className="demo-arrow">↗</span>
              </button>
            ))}
          </div>
        </section>

        <section className="setup-row">
          <label className="select-wrap">
            <BookOpen size={15} />
            <select value={subject} onChange={(event) => setSubject(event.target.value as Subject)} aria-label="Subject">
              <option>Physics</option><option>Chemistry</option><option>Math</option>
            </select>
            <ChevronDown size={13} />
          </label>
          <label className="select-wrap">
            <select value={examMode} onChange={(event) => setExamMode(event.target.value)} aria-label="Exam mode">
              <option>JEE</option><option>NEET</option><option>CBSE</option><option>State Boards</option>
            </select>
            <ChevronDown size={13} />
          </label>
          <label className="select-wrap language-select">
            <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label="Response language">
              {languages.map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={13} />
          </label>
        </section>

        <section className="confidence-card">
          <div className="confidence-top">
            <span className="confidence-label">BEFORE WE BEGIN</span>
            <span className="confidence-value">{before}<small>/5</small></span>
          </div>
          <div className="confidence-copy">How confident do you feel about this topic?</div>
          <input aria-label="Starting confidence" className="confidence-slider" type="range" min="1" max="5" value={before} onChange={(event) => setBefore(Number(event.target.value))} style={{ "--range-progress": `${((before - 1) / 4) * 100}%` } as SliderStyle} />
          <div className="range-labels"><span>Still learning</span><span>Got this</span></div>
        </section>

        <section className="conversation">
          <div className="conversation-heading">
            <span>YOUR THINKING SPACE</span>
            {stats.xp > 0 && <span className="xp-chip">✨ {stats.xp} XP · {stats.solvedCount} solved</span>}
          </div>
          {messages.length === 0 ? (
            <div className="empty-chat">
              <span className="empty-orbit"><Sparkles size={23} /></span>
              <strong>Curiosity is a superpower.</strong>
              <span>Ask about a tough step or try a demo above.</span>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((item, index) => (
                <article key={`${index}-${item.role}`} className={`chat-message ${item.role}`}>
                  {item.role === "assistant" && <div className="assistant-avatar"><Sparkles size={13} /></div>}
                  <div className="message-bubble">
                    {item.content.split("\n").map((line, lineIndex) => (
                      <p key={lineIndex} className={line.startsWith("🔍") || line.startsWith("💡") || line.startsWith("🎯") || line.startsWith("🏆") ? "response-heading" : ""}>{line ? renderRichLine(line) : "\u00a0"}</p>
                    ))}
                    {item.practiceQuestion && item.practiceOptions && !messages.slice(index + 1).some((later) => later.role === "user") && (
                      <div className="practice-quiz">
                        <strong>{item.practiceQuestion}</strong>
                        {item.practiceOptions.map((option, optionIndex) => (
                          <button key={`${optionIndex}-${option}`} disabled={busy} onClick={() => void askTutor(`For the practice question, I choose: ${option}`, null)}>
                            <span>{String.fromCharCode(65 + optionIndex)}</span>{option}
                          </button>
                        ))}
                      </div>
                    )}
                    {item.role === "assistant" && index === latestAssistantIndex && item.language && item.language !== language && (
                      <button
                        className="re-explain-button"
                        disabled={busy}
                        onClick={() => void askTutor(`Please re-explain your last answer in ${language}.`, null)}
                      >
                        Re-explain in {language}
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {busy && <div className="typing-indicator"><i /><i /><i /><span>Thinking alongside you...</span></div>}
              <div ref={threadEnd} />
            </div>
          )}
        </section>

        {error && <div role="alert" className="error-banner"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
        {showAfter && (
          <div className="modal-backdrop" role="presentation">
            <section className="confidence-modal" role="dialog" aria-modal="true" aria-labelledby="after-title">
              <button className="modal-close" onClick={() => setShowAfter(false)} aria-label="Close"><X size={18} /></button>
              <span className="modal-confetti">✦</span>
              <div className="eyebrow">CONCEPT UNLOCKED · +50 XP</div>
              <h2 id="after-title">Look at that growth.</h2>
              <p>How confident do you feel about this topic now?</p>
              <strong className="after-score">{after}<small>/5</small></strong>
              <input aria-label="Ending confidence" className="confidence-slider" type="range" min="1" max="5" value={after} onChange={(event) => setAfter(Number(event.target.value))} style={{ "--range-progress": `${((after - 1) / 4) * 100}%` } as SliderStyle} />
              <button className="primary-button modal-save" onClick={() => void finishSession()} disabled={savingProgress}>{savingProgress ? "Saving progress..." : "Save my progress"} {!savingProgress && <Check size={16} />}</button>
            </section>
          </div>
        )}

        <ImpactDashboard
          streak={stats.streak}
          confidenceJump={after - before}
          xp={stats.xp}
          solvedCount={stats.solvedCount}
        />

        <footer className="footer-note"><Sparkles size={12} /> Built for curious minds, one concept at a time.</footer>
      </div>

      <div className="composer-wrap">
        {image && (
          <div className="image-preview">
            <NextImage
              src={`data:${image.mimeType};base64,${image.imageBase64}`}
              alt="Selected problem"
              width={54}
              height={54}
              unoptimized
            />
            <button onClick={() => setImage(null)} aria-label="Remove image"><X size={15} /></button>
            <span>{image.fileName} · JPEG · {formatFileSize(image.fileSize)}</span>
          </div>
        )}
        <form className="composer" onSubmit={(event) => { event.preventDefault(); void askTutor(message); }}>
          <input
            ref={fileInput}
            className="visually-hidden"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(event) => {
              void handleUpload(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <button type="button" className="camera-button" onClick={() => fileInput.current?.click()} aria-label="Take or upload a problem photo"><Camera size={19} /><Upload size={10} className="upload-mark" /></button>
          <input className="composer-input" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask your doubt, or show your work..." aria-label="Your question" />
          <button className="send-button" type="submit" disabled={busy || (!message.trim() && !image)} aria-label="Send question"><ArrowUp size={19} /></button>
        </form>
        <div className="composer-footnote"><span><span className="privacy-dot" /> Your learning, your space</span><span>Enter to send</span></div>
      </div>
    </main>
  );
}
