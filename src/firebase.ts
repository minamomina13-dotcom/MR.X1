import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { DifficultyLevel, LeaderboardEntry, PlayerProgress, SupportTicket } from './types/game';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function loadCloudProfile(uid: string): Promise<Partial<PlayerProgress> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      displayName: typeof d.displayName === 'string' ? d.displayName : 'Runner',
      bones: Number.isFinite(d.bones) ? Math.floor(d.bones) : 0,
      bestScore: Number.isFinite(d.bestScore) ? Math.floor(d.bestScore) : 0,
      bestDistance: Number.isFinite(d.bestDistance) ? Math.floor(d.bestDistance) : 0,
      totalRuns: Number.isFinite(d.totalRuns) ? Math.floor(d.totalRuns) : 0,
      totalJumps: Number.isFinite(d.totalJumps) ? Math.floor(d.totalJumps) : 0,
      totalObstaclesCleared: Number.isFinite(d.totalObstaclesCleared) ? Math.floor(d.totalObstaclesCleared) : 0,
      selectedBreed: d.selectedBreed || 'golden',
      selectedCollar: d.selectedCollar || 'collar_red',
      selectedAccessory: d.selectedAccessory || 'acc_none',
      selectedTrail: d.selectedTrail || 'trail_dust',
      unlockedItems: Array.isArray(d.unlockedItems) ? d.unlockedItems : ['golden', 'collar_red', 'acc_none', 'trail_dust'],
      achievements: Array.isArray(d.achievements) ? d.achievements : [],
      completedMissions: Array.isArray(d.completedMissions) ? d.completedMissions : [],
      dailyStreak: Number.isFinite(d.dailyStreak) ? Math.floor(d.dailyStreak) : 0,
      lastDailyClaimDate: typeof d.lastDailyClaimDate === 'string' ? d.lastDailyClaimDate : '',
      adFreeUnlocked: Boolean(d.adFreeUnlocked),
      supporterTier: typeof d.supporterTier === 'string' ? d.supporterTier : 'free',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudProfile(uid: string, progress: PlayerProgress): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    const basePayload = {
      uid,
      displayName: (progress.displayName || 'Runner').slice(0, 40),
      bones: Math.max(0, Math.floor(progress.bones)),
      bestScore: Math.max(0, Math.floor(progress.bestScore)),
      bestDistance: Math.max(0, Math.floor(progress.bestDistance)),
      totalRuns: Math.max(0, Math.floor(progress.totalRuns)),
      totalJumps: Math.max(0, Math.floor(progress.totalJumps)),
      totalObstaclesCleared: Math.max(0, Math.floor(progress.totalObstaclesCleared)),
      selectedBreed: progress.selectedBreed,
      selectedCollar: progress.selectedCollar.slice(0, 32),
      selectedAccessory: progress.selectedAccessory.slice(0, 32),
      selectedTrail: progress.selectedTrail.slice(0, 32),
      unlockedItems: progress.unlockedItems.slice(0, 40),
      achievements: progress.achievements.slice(0, 40),
      completedMissions: progress.completedMissions.slice(0, 40),
      dailyStreak: Math.max(0, Math.floor(progress.dailyStreak)),
      lastDailyClaimDate: progress.lastDailyClaimDate.slice(0, 16),
      adFreeUnlocked: Boolean(progress.adFreeUnlocked),
      supporterTier: (progress.supporterTier || 'free').slice(0, 24),
      updatedAt: serverTimestamp(),
    };

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          ...basePayload,
          createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboardEntries(difficultyFilter: DifficultyLevel | 'all'): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const colRef = collection(db, 'leaderboard');
    const q =
      difficultyFilter === 'all'
        ? query(colRef, orderBy('score', 'desc'), limit(25))
        : query(colRef, where('difficulty', '==', difficultyFilter), orderBy('score', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid ?? d.id),
        playerName: String(data.playerName ?? 'Runner'),
        score: Number(data.score ?? 0),
        distance: Number(data.distance ?? 0),
        difficulty: (data.difficulty as DifficultyLevel) ?? 'normal',
        breed: String(data.breed ?? 'golden'),
        accessory: String(data.accessory ?? 'acc_none'),
        shareQuote: String(data.shareQuote ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishLeaderboardEntry(
  uid: string,
  entry: {
    playerName: string;
    score: number;
    distance: number;
    difficulty: DifficultyLevel;
    breed: string;
    accessory: string;
    shareQuote: string;
  }
): Promise<void> {
  const path = `leaderboard/${uid}`;
  try {
    const ref = doc(db, 'leaderboard', uid);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      playerName: entry.playerName.trim().slice(0, 32) || 'Runner',
      score: Math.max(0, Math.min(1000000, Math.floor(entry.score))),
      distance: Math.max(0, Math.min(500000, Math.floor(entry.distance))),
      difficulty: entry.difficulty,
      breed: entry.breed.slice(0, 32),
      accessory: entry.accessory.slice(0, 32),
      shareQuote: entry.shareQuote.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMySupportTickets(uid: string): Promise<SupportTicket[]> {
  const path = 'supportTickets';
  try {
    const q = query(
      collection(db, 'supportTickets'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        subject: String(data.subject),
        message: String(data.message),
        category: data.category,
        severity: data.severity,
        urgentEscalation: Boolean(data.urgentEscalation),
        status: data.status,
        triageSummary: String(data.triageSummary ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSupportTicketDoc(
  uid: string,
  ticket: {
    subject: string;
    message: string;
    category: 'billing' | 'technical' | 'sync' | 'gameplay' | 'other';
    severity: 'low' | 'medium' | 'high' | 'critical';
    urgentEscalation: boolean;
    triageSummary: string;
  }
): Promise<string> {
  const path = 'supportTickets';
  try {
    const docRef = await addDoc(collection(db, 'supportTickets'), {
      uid,
      subject: ticket.subject.slice(0, 120),
      message: ticket.message.slice(0, 1000),
      category: ticket.category,
      severity: ticket.severity,
      urgentEscalation: Boolean(ticket.urgentEscalation),
      status: 'auto_triaged',
      triageSummary: ticket.triageSummary.slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordPurchaseReceiptDoc(
  uid: string,
  receipt: {
    packId: string;
    amountUsd: number;
    bonesGranted: number;
    paymentMethod: string;
  }
): Promise<void> {
  const path = 'purchases';
  try {
    await addDoc(collection(db, 'purchases'), {
      uid,
      packId: receipt.packId.slice(0, 40),
      amountUsd: Number(receipt.amountUsd),
      bonesGranted: Math.max(0, Math.floor(receipt.bonesGranted)),
      paymentMethod: receipt.paymentMethod.slice(0, 32),
      status: 'completed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
