import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, type User } from "firebase/auth";
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const LOCAL_STATE_KEY = "socraticspark.localState";
const LOCAL_DATA_EVENT = "socraticspark:data-changed";
let anonymousSignIn: Promise<User> | null = null;
let firebaseAuthUnavailable = false;

export type UserStats = {
  streak: number;
  xp: number;
  solvedCount: number;
  lastActivityDate: string | null;
};

export type StudySession = {
  subject: string;
  prompt: string;
  beforeConfidence: number;
  afterConfidence: number;
  conceptGap: string;
};

export type ImpactSession = Pick<StudySession, "subject" | "beforeConfidence" | "afterConfidence">;
type LocalState = { stats: UserStats; sessions: Array<ImpactSession & StudySession> };

const emptyUserStats: UserStats = {
  streak: 0,
  xp: 0,
  solvedCount: 0,
  lastActivityDate: null,
};

export function isFirebaseConfigured(): boolean {
  if (firebaseAuthUnavailable) return false;
  const requiredValues = [
    firebaseConfig.apiKey,
    firebaseConfig.authDomain,
    firebaseConfig.projectId,
    firebaseConfig.appId,
  ];
  return requiredValues.every((value) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    !/^(your_|placeholder|replace)/i.test(value.trim()),
  );
}

function getFirebaseSetupError(error: unknown): Error | null {
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "";
  if (!["auth/configuration-not-found", "auth/operation-not-allowed", "auth/api-key-not-valid", "auth/invalid-api-key"].includes(code)) {
    return null;
  }
  firebaseAuthUnavailable = true;
  return new Error("Firebase Authentication is unavailable. Learning progress is being stored on this device.");
}

function getFirebaseApp() {
  if (!isFirebaseConfigured()) throw new Error("Firebase is not configured. Add the NEXT_PUBLIC_FIREBASE_* values to your environment.");
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseDb() {
  return getFirestore(getFirebaseApp());
}

export async function ensureAnonymousUser(): Promise<User> {
  const auth = getAuth(getFirebaseApp());
  if (auth.currentUser) return auth.currentUser;
  if (!anonymousSignIn) {
    anonymousSignIn = signInAnonymously(auth)
      .then((credential) => credential.user)
      .finally(() => {
        anonymousSignIn = null;
      });
  }
  return anonymousSignIn;
}

function asUserStats(data: Record<string, unknown> | undefined): UserStats {
  return {
    streak: typeof data?.streak === "number" && Number.isInteger(data.streak) && data.streak >= 0 ? data.streak : 0,
    xp: typeof data?.xp === "number" && Number.isInteger(data.xp) && data.xp >= 0 ? data.xp : 0,
    solvedCount: typeof data?.solvedCount === "number" && Number.isInteger(data.solvedCount) && data.solvedCount >= 0 ? data.solvedCount : 0,
    lastActivityDate: typeof data?.lastActivityDate === "string" ? data.lastActivityDate : null,
  };
}

function readLocalState(): LocalState {
  const value = window.localStorage.getItem(LOCAL_STATE_KEY);
  if (!value) return { stats: { ...emptyUserStats }, sessions: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Saved learning data could not be read from this browser.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Saved learning data has an invalid format.");
  const data = parsed as Record<string, unknown>;
  if (!Array.isArray(data.sessions)) throw new Error("Saved learning sessions have an invalid format.");
  const sessions = data.sessions.filter((item): item is ImpactSession & StudySession =>
    Boolean(item && typeof item === "object" &&
      typeof item.subject === "string" &&
      typeof item.prompt === "string" &&
      typeof item.conceptGap === "string" &&
      typeof item.beforeConfidence === "number" &&
      typeof item.afterConfidence === "number"),
  );
  const stats = data.stats && typeof data.stats === "object"
    ? asUserStats(data.stats as Record<string, unknown>)
    : { ...emptyUserStats };
  return { stats, sessions };
}

function readLocalUserStats(): UserStats {
  return readLocalState().stats;
}

function readLocalSessions(): Array<ImpactSession & StudySession> {
  return readLocalState().sessions;
}

function activityStats(stats: UserStats): UserStats {
  const asLocalDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const now = new Date();
  const today = asLocalDate(now);
  if (stats.lastActivityDate === today) return { ...stats, xp: stats.xp + 50, solvedCount: stats.solvedCount + 1 };
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  const yesterday = asLocalDate(yesterdayDate);
  return {
    xp: stats.xp + 50,
    solvedCount: stats.solvedCount + 1,
    streak: stats.lastActivityDate === yesterday ? stats.streak + 1 : 1,
    lastActivityDate: today,
  };
}

function publishLocalDataChange() {
  window.dispatchEvent(new Event(LOCAL_DATA_EVENT));
}

export function subscribeUserStats(
  onChange: (stats: UserStats) => void,
  onError: (error: Error) => void,
  onLocalFallback?: (message: string) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  let active = true;
  let unsubscribe: Unsubscribe | undefined;
  let unsubscribeLocal: (() => void) | undefined;

  const subscribeLocal = () => {
    const update = () => {
      try {
        onChange(readLocalUserStats());
      } catch (error) {
        onError(error instanceof Error ? error : new Error("Could not read saved learning stats."));
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_STATE_KEY) update();
    };
    window.addEventListener(LOCAL_DATA_EVENT, update);
    window.addEventListener("storage", onStorage);
    update();
    return () => {
      window.removeEventListener(LOCAL_DATA_EVENT, update);
      window.removeEventListener("storage", onStorage);
    };
  };

  if (!isFirebaseConfigured()) {
    unsubscribeLocal = subscribeLocal();
    return () => unsubscribeLocal?.();
  }

  void ensureAnonymousUser()
    .then((user) => {
      if (!active) return;
      unsubscribe = onSnapshot(doc(getFirebaseDb(), "users", user.uid), (snapshot) => {
        onChange(asUserStats(snapshot.data()));
      }, onError);
    })
    .catch((error: unknown) => {
      const setupError = getFirebaseSetupError(error);
      if (setupError) {
        onLocalFallback?.(setupError.message);
        if (active) unsubscribeLocal = subscribeLocal();
      } else {
        onError(error instanceof Error ? error : new Error("Could not connect to your learning profile."));
      }
    });

  return () => {
    active = false;
    unsubscribe?.();
    unsubscribeLocal?.();
  };
}

export function subscribeImpactSessions(
  onChange: (sessions: ImpactSession[]) => void,
  onError: (error: Error) => void,
  onLocalFallback?: (message: string) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  let active = true;
  let unsubscribe: Unsubscribe | undefined;
  let unsubscribeLocal: (() => void) | undefined;

  const subscribeLocal = () => {
    const update = () => {
      try {
        onChange(readLocalSessions());
      } catch (error) {
        onError(error instanceof Error ? error : new Error("Could not read saved learning sessions."));
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_STATE_KEY) update();
    };
    window.addEventListener(LOCAL_DATA_EVENT, update);
    window.addEventListener("storage", onStorage);
    update();
    return () => {
      window.removeEventListener(LOCAL_DATA_EVENT, update);
      window.removeEventListener("storage", onStorage);
    };
  };

  if (!isFirebaseConfigured()) {
    unsubscribeLocal = subscribeLocal();
    return () => unsubscribeLocal?.();
  }

  void ensureAnonymousUser()
    .then(() => {
      if (!active) return;
      unsubscribe = onSnapshot(query(collection(getFirebaseDb(), "sessions")), (snapshot) => {
        const sessions: ImpactSession[] = [];
        snapshot.forEach((item) => {
          const data = item.data();
          if (typeof data.subject === "string" &&
            typeof data.beforeConfidence === "number" &&
            typeof data.afterConfidence === "number") {
            sessions.push({
              subject: data.subject,
              beforeConfidence: data.beforeConfidence,
              afterConfidence: data.afterConfidence,
            });
          }
        });
        onChange(sessions);
      }, onError);
    })
    .catch((error: unknown) => {
      const setupError = getFirebaseSetupError(error);
      if (setupError) {
        onLocalFallback?.(setupError.message);
        if (active) unsubscribeLocal = subscribeLocal();
      } else {
        onError(error instanceof Error ? error : new Error("Could not connect to live community sessions."));
      }
    });

  return () => {
    active = false;
    unsubscribe?.();
    unsubscribeLocal?.();
  };
}

export async function saveStudySession(session: StudySession): Promise<UserStats> {
  if (!isFirebaseConfigured()) {
    const state = readLocalState();
    const nextStats = activityStats(state.stats);
    state.sessions.push(session);
    state.stats = nextStats;
    window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
    publishLocalDataChange();
    return nextStats;
  }

  let user: User;
  try {
    user = await ensureAnonymousUser();
  } catch (error) {
    if (!getFirebaseSetupError(error)) throw error;
    const state = readLocalState();
    const nextStats = activityStats(state.stats);
    state.sessions.push(session);
    state.stats = nextStats;
    window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
    publishLocalDataChange();
    return nextStats;
  }
  const db = getFirebaseDb();
  const userRef = doc(db, "users", user.uid);
  const publicSessionRef = doc(collection(db, "sessions"));
  const privateSessionRef = doc(collection(db, "solvedSessions"));
  const conceptGapRef = doc(collection(db, "conceptGaps"));

  return runTransaction(db, async (transaction) => {
    const profile = await transaction.get(userRef);
    const nextStats = activityStats(asUserStats(profile.data()));
    const createdAt = serverTimestamp();

    transaction.set(userRef, { uid: user.uid, ...nextStats, updatedAt: createdAt }, { merge: true });
    transaction.set(publicSessionRef, {
      uid: user.uid,
      subject: session.subject,
      beforeConfidence: session.beforeConfidence,
      afterConfidence: session.afterConfidence,
      createdAt,
    });
    transaction.set(privateSessionRef, { ...session, uid: user.uid, xpEarned: 50, createdAt });
    transaction.set(conceptGapRef, {
      uid: user.uid,
      subject: session.subject,
      description: session.conceptGap,
      createdAt,
    });
    return nextStats;
  });
}
