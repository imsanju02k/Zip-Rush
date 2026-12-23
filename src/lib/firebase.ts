import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  LeaderboardEntry,
  PlayerProgress,
  SharedChallenge,
} from '../types/game';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function isVerifiedAuthUser(u: User | null): boolean {
  if (!u) return false;
  return Boolean(u.emailVerified || (u.phoneNumber && u.phoneNumber.length >= 7));
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Auth. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Allow popups or sign in using Phone Number.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid phone number with country code (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
      return 'Incorrect verification code. Please check the SMS and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    default:
      return error instanceof Error
        ? error.message
        : 'Sign-in failed. Please try again.';
  }
}

export async function signInWithGoogle(): Promise<{
  user: User | null;
  error: string | null;
}> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user, error: null };
  } catch (error) {
    console.warn('Google sign-in error:', error);
    return { user: null, error: mapAuthError(error) };
  }
}

let activeRecaptcha: RecaptchaVerifier | null = null;

export function clearRecaptcha(): void {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore
    }
    activeRecaptcha = null;
  }
}

export async function sendPhoneOtp(
  phoneNumber: string,
  containerId: string
): Promise<{ confirmation: ConfirmationResult | null; error: string | null }> {
  try {
    clearRecaptcha();
    activeRecaptcha = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
    });
    const confirmation = await signInWithPhoneNumber(
      auth,
      phoneNumber.trim(),
      activeRecaptcha
    );
    return { confirmation, error: null };
  } catch (error) {
    clearRecaptcha();
    console.warn('Phone OTP error:', error);
    return { confirmation: null, error: mapAuthError(error) };
  }
}

export async function confirmPhoneOtp(
  confirmation: ConfirmationResult,
  code: string
): Promise<{ user: User | null; error: string | null }> {
  try {
    const result = await confirmation.confirm(code.trim());
    clearRecaptcha();
    return { user: result.user, error: null };
  } catch (error) {
    console.warn('Phone OTP verify error:', error);
    return { user: null, error: mapAuthError(error) };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

const VALID_THEMES = ['aurora', 'berry', 'citrus', 'ocean', 'sunset', 'mint'];

function clampInt(val: number, min: number, max: number): number {
  const n = Math.floor(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

function sanitizeDisplayName(raw: string): string {
  const cleaned = raw.trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeHexColor(raw: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(raw) ? raw : '#3B82F6';
}

function sanitizeTheme(raw: string): string {
  return VALID_THEMES.includes(raw) ? raw : 'aurora';
}

function sanitizeUnlockedThemes(list: string[]): string[] {
  const valid = Array.from(
    new Set(['aurora', ...list.filter((t) => VALID_THEMES.includes(t))])
  );
  return valid.slice(0, 10);
}

export async function loadCloudUserProfile(
  uid: string
): Promise<Partial<PlayerProgress> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
      avatarColor: typeof d.avatarColor === 'string' ? d.avatarColor : undefined,
      currentLevel: typeof d.currentLevel === 'number' ? d.currentLevel : undefined,
      highestLevel: typeof d.highestLevel === 'number' ? d.highestLevel : undefined,
      totalScore: typeof d.totalScore === 'number' ? d.totalScore : undefined,
      totalStars: typeof d.totalStars === 'number' ? d.totalStars : undefined,
      coins: typeof d.coins === 'number' ? d.coins : undefined,
      hints: typeof d.hints === 'number' ? d.hints : undefined,
      streakCount: typeof d.streakCount === 'number' ? d.streakCount : undefined,
      bestStreak: typeof d.bestStreak === 'number' ? d.bestStreak : undefined,
      adFreeUnlocked:
        typeof d.adFreeUnlocked === 'boolean' ? d.adFreeUnlocked : undefined,
      selectedTheme:
        typeof d.selectedTheme === 'string' ? d.selectedTheme : undefined,
      unlockedThemes: Array.isArray(d.unlockedThemes)
        ? d.unlockedThemes
        : undefined,
      chestProgress:
        typeof d.chestProgress === 'number' ? d.chestProgress : undefined,
      chestsOpened:
        typeof d.chestsOpened === 'number' ? d.chestsOpened : undefined,
      personalizedAdsConsent:
        typeof d.personalizedAdsConsent === 'boolean'
          ? d.personalizedAdsConsent
          : undefined,
      privacyAcceptedAt: d.privacyAccepted ? Date.now() : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserAndLeaderboard(
  uid: string,
  progress: PlayerProgress
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  const displayName = sanitizeDisplayName(progress.displayName);
  const avatarColor = sanitizeHexColor(progress.avatarColor);
  const selectedTheme = sanitizeTheme(progress.selectedTheme);
  const unlockedThemes = sanitizeUnlockedThemes(progress.unlockedThemes);
  const currentLevel = clampInt(progress.currentLevel, 1, 100000);
  const highestLevel = clampInt(progress.highestLevel, 1, 100000);
  const totalScore = clampInt(progress.totalScore, 0, 100000000);
  const totalStars = clampInt(progress.totalStars, 0, 300000);
  const coins = clampInt(progress.coins, 0, 10000000);
  const hints = clampInt(progress.hints, 0, 10000);
  const streakCount = clampInt(progress.streakCount, 0, 100000);
  const bestStreak = clampInt(progress.bestStreak, 0, 100000);
  const chestProgress = clampInt(progress.chestProgress, 0, 4);
  const chestsOpened = clampInt(progress.chestsOpened, 0, 100000);

  try {
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid,
        displayName,
        avatarColor,
        currentLevel,
        highestLevel,
        totalScore,
        totalStars,
        coins,
        hints,
        streakCount,
        bestStreak,
        adFreeUnlocked: Boolean(progress.adFreeUnlocked),
        selectedTheme,
        unlockedThemes,
        chestProgress,
        chestsOpened,
        personalizedAdsConsent: Boolean(progress.personalizedAdsConsent),
        privacyAccepted: progress.privacyAcceptedAt !== null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        avatarColor,
        currentLevel,
        highestLevel,
        totalScore,
        totalStars,
        coins,
        hints,
        streakCount,
        bestStreak,
        adFreeUnlocked: Boolean(progress.adFreeUnlocked),
        selectedTheme,
        unlockedThemes,
        chestProgress,
        chestsOpened,
        personalizedAdsConsent: Boolean(progress.personalizedAdsConsent),
        privacyAccepted: progress.privacyAcceptedAt !== null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const existingLb = await getDoc(lbRef);
    if (!existingLb.exists()) {
      await setDoc(lbRef, {
        uid,
        displayName,
        avatarColor,
        totalScore,
        highestLevel,
        totalStars,
        bestStreak,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(lbRef, {
        displayName,
        avatarColor,
        totalScore,
        highestLevel,
        totalStars,
        bestStreak,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }
}

export async function fetchLeaderboard(
  metric: 'totalScore' | 'highestLevel' | 'bestStreak' = 'totalScore',
  maxEntries = 30
): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  const minBound = metric === 'highestLevel' ? 1 : 0;
  try {
    const q = query(
      collection(db, path),
      where(metric, '>=', minBound),
      orderBy(metric, 'desc'),
      orderBy(documentId(), 'asc'),
      limit(Math.min(50, maxEntries))
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid ?? docSnap.id),
        displayName: String(d.displayName ?? 'Player'),
        avatarColor: String(d.avatarColor ?? '#3B82F6'),
        totalScore: Number(d.totalScore ?? 0),
        highestLevel: Number(d.highestLevel ?? 1),
        totalStars: Number(d.totalStars ?? 0),
        bestStreak: Number(d.bestStreak ?? 0),
        updatedAt: d.updatedAt ?? null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSharedChallenge(
  uid: string,
  creatorName: string,
  levelNumber: number,
  bestTimeMs: number,
  stars: number
): Promise<string> {
  const challengeId = `ch_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const path = `sharedChallenges/${challengeId}`;
  try {
    await setDoc(doc(db, 'sharedChallenges', challengeId), {
      creatorUid: uid,
      creatorName: sanitizeDisplayName(creatorName),
      levelNumber: clampInt(levelNumber, 0, 100000),
      bestTimeMs: clampInt(bestTimeMs, 100, 3600000),
      stars: clampInt(stars, 1, 3),
      createdAt: serverTimestamp(),
    });
    return challengeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSharedChallenge(
  challengeId: string
): Promise<SharedChallenge | null> {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(challengeId)) return null;
  const path = `sharedChallenges/${challengeId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedChallenges', challengeId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      creatorUid: String(d.creatorUid),
      creatorName: String(d.creatorName),
      levelNumber: Number(d.levelNumber),
      bestTimeMs: Number(d.bestTimeMs),
      stars: Number(d.stars),
      createdAt: d.createdAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteCloudUserData(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
  try {
    await deleteDoc(doc(db, 'leaderboard', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leaderboard/${uid}`);
  }
}
