import { FirebaseApp, deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDoc,
  getFirestore,
  setDoc,
} from 'firebase/firestore';
import {
  Article,
  CloudUser,
  FirebaseWebConfig,
  UserProfile,
  VocabEntry,
  WordAnalysis,
} from '../types';

export interface CloudDataSnapshot {
  profile: UserProfile;
  articles: Article[];
  vocab: Record<string, VocabEntry>;
  wordCache: Record<string, WordAnalysis>;
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let activeConfigKey = '';

function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId,
  };
}

export function resolveFirebaseConfig(
  userConfig?: FirebaseWebConfig | null
): FirebaseWebConfig | null {
  if (userConfig?.apiKey && userConfig?.authDomain && userConfig?.projectId && userConfig?.appId) {
    return userConfig;
  }
  return getEnvFirebaseConfig();
}

export async function initFirebase(
  config: FirebaseWebConfig | null
): Promise<{ auth: Auth; db: Firestore } | null> {
  if (!config) return null;
  const key = `${config.projectId}:${config.appId}:${config.apiKey}`;
  if (appInstance && authInstance && dbInstance && activeConfigKey === key) {
    return { auth: authInstance, db: dbInstance };
  }

  // 若先前初始化過不同設定，先釋放舊實例
  for (const existing of getApps()) {
    await deleteApp(existing).catch(() => undefined);
  }

  appInstance = initializeApp(config);
  authInstance = getAuth(appInstance);
  dbInstance = getFirestore(appInstance);
  activeConfigKey = key;
  return { auth: authInstance, db: dbInstance };
}

function toCloudUser(u: User | null): CloudUser | null {
  if (!u) return null;
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
  };
}

export function subscribeAuthState(
  config: FirebaseWebConfig | null,
  callback: (user: CloudUser | null) => void
): () => void {
  let unsubscribe = () => {};
  let cancelled = false;

  initFirebase(config)
    .then((res) => {
      if (cancelled || !res) {
        if (!cancelled) callback(null);
        return;
      }
      unsubscribe = onAuthStateChanged(res.auth, (user) => {
        callback(toCloudUser(user));
      });
    })
    .catch(() => {
      if (!cancelled) callback(null);
    });

  return () => {
    cancelled = true;
    unsubscribe();
  };
}

export async function signInWithGoogle(config: FirebaseWebConfig): Promise<CloudUser> {
  const res = await initFirebase(config);
  if (!res) throw new Error('尚未設定 Firebase 連線資訊。');
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(res.auth, provider);
  const user = toCloudUser(credential.user);
  if (!user) throw new Error('Google 登入未取得使用者資訊。');
  return user;
}

export async function signOutGoogle(): Promise<void> {
  if (authInstance) {
    await signOut(authInstance);
  }
}

/** 合併本機與雲端資料（以較新的時間戳與聯集為準，避免離線紀錄遺失） */
export function mergeCloudAndLocal(
  local: CloudDataSnapshot,
  cloud: Partial<CloudDataSnapshot>
): CloudDataSnapshot {
  const profile: UserProfile =
    cloud.profile && (cloud.profile.updatedAt ?? 0) > (local.profile.updatedAt ?? 0)
      ? cloud.profile
      : local.profile;

  const articleMap = new Map<string, Article>();
  for (const a of cloud.articles ?? []) {
    articleMap.set(a.id, a);
  }
  for (const a of local.articles) {
    const existing = articleMap.get(a.id);
    if (!existing || (a.updatedAt ?? a.createdAt) >= (existing.updatedAt ?? existing.createdAt)) {
      articleMap.set(a.id, a);
    }
  }

  const vocab: Record<string, VocabEntry> = { ...(cloud.vocab ?? {}) };
  for (const [k, v] of Object.entries(local.vocab)) {
    const existing = vocab[k];
    if (!existing) {
      vocab[k] = v;
    } else {
      const localTs = Math.max(v.lastLookedUpAt ?? 0, v.lastReviewedAt ?? 0);
      const cloudTs = Math.max(existing.lastLookedUpAt ?? 0, existing.lastReviewedAt ?? 0);
      vocab[k] = {
        ...(localTs >= cloudTs ? v : existing),
        lookupCount: Math.max(v.lookupCount, existing.lookupCount),
      };
    }
  }

  const wordCache: Record<string, WordAnalysis> = {
    ...(cloud.wordCache ?? {}),
    ...local.wordCache,
  };

  return {
    profile,
    articles: Array.from(articleMap.values()).sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    ),
    vocab,
    wordCache,
  };
}

export async function pullCloudData(
  config: FirebaseWebConfig,
  uid: string
): Promise<Partial<CloudDataSnapshot>> {
  const res = await initFirebase(config);
  if (!res) throw new Error('Firebase 尚未初始化。');
  const { db } = res;

  const [profileSnap, articlesSnap, vocabSnap, cacheSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid, 'data', 'profile')),
    getDoc(doc(db, 'users', uid, 'data', 'articles')),
    getDoc(doc(db, 'users', uid, 'data', 'vocab')),
    getDoc(doc(db, 'users', uid, 'data', 'wordCache')),
  ]);

  return {
    profile: profileSnap.exists() ? (profileSnap.data() as UserProfile) : undefined,
    articles: articlesSnap.exists()
      ? ((articlesSnap.data()?.items as Article[]) ?? [])
      : undefined,
    vocab: vocabSnap.exists()
      ? ((vocabSnap.data()?.items as Record<string, VocabEntry>) ?? {})
      : undefined,
    wordCache: cacheSnap.exists()
      ? ((cacheSnap.data()?.items as Record<string, WordAnalysis>) ?? {})
      : undefined,
  };
}

export async function pushCloudData(
  config: FirebaseWebConfig,
  uid: string,
  data: Partial<CloudDataSnapshot>
): Promise<void> {
  const res = await initFirebase(config);
  if (!res) return;
  const { db } = res;

  const tasks: Promise<void>[] = [];
  if (data.profile) {
    tasks.push(setDoc(doc(db, 'users', uid, 'data', 'profile'), data.profile));
  }
  if (data.articles) {
    tasks.push(
      setDoc(doc(db, 'users', uid, 'data', 'articles'), {
        items: data.articles,
        updatedAt: Date.now(),
      })
    );
  }
  if (data.vocab) {
    tasks.push(
      setDoc(doc(db, 'users', uid, 'data', 'vocab'), {
        items: data.vocab,
        updatedAt: Date.now(),
      })
    );
  }
  if (data.wordCache) {
    tasks.push(
      setDoc(doc(db, 'users', uid, 'data', 'wordCache'), {
        items: data.wordCache,
        updatedAt: Date.now(),
      })
    );
  }
  await Promise.all(tasks);
}
