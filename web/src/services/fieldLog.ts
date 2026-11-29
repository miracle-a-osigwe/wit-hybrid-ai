import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase/client";
import type { IdentificationRecord } from "../types";

const LOCAL_CACHE_KEY = "wit_field_log_cache_v1";

export function loadLocalCache(): IdentificationRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCache(records: IdentificationRecord[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(records.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalCache(): void {
  try {
    localStorage.removeItem(LOCAL_CACHE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Subscribes to real-time Firestore updates for the user's Field Log.
 * Real-time onSnapshot + persistentLocalCache is used here so offline scans
 * appear immediately and sync seamlessly across Web and Android.
 */
export function subscribeFieldLog(
  uid: string,
  onRecords: (records: IdentificationRecord[]) => void
): () => void {
  const colRef = collection(db, "users", uid, "identifications");
  const q = query(colRef, orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: IdentificationRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as IdentificationRecord;
        return { ...data, id: d.id };
      });
      saveLocalCache(items);
      onRecords(items);
    },
    (err) => {
      console.warn("Firestore Field Log snapshot warning:", err.message);
    }
  );
}

export async function saveIdentificationRecord(
  record: IdentificationRecord
): Promise<void> {
  const docRef = doc(db, "users", record.uid, "identifications", record.id);
  await setDoc(docRef, record, { merge: true });
}

export async function updateIdentificationRecord(
  uid: string,
  id: string,
  patch: Partial<IdentificationRecord>
): Promise<void> {
  const docRef = doc(db, "users", uid, "identifications", id);
  await updateDoc(docRef, { ...patch, updatedAt: Date.now() });
}

export async function deleteIdentificationRecord(
  uid: string,
  id: string
): Promise<void> {
  const docRef = doc(db, "users", uid, "identifications", id);
  await deleteDoc(docRef);
}
