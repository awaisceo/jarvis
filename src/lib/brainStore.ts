import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  compileBrainSystemPrompt,
  computeBrainRevision,
  createDefaultMemories,
  createDefaultProfile,
  generateSafeId,
  validateMemoryInput,
  validateProfile,
  type BrainMemory,
  type BrainProfile,
  type MemoryInput,
} from './brainLogic';
import { auth, db, logOut, signInWithGoogle } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const LOCAL_PROFILE_KEY = 'jarvis_awais_brain_profile_v1';
const LOCAL_MEMORIES_KEY = 'jarvis_awais_brain_memories_v1';

export interface BrainState {
  profile: BrainProfile;
  memories: BrainMemory[];
  revision: string;
  systemPrompt: string;
  user: User | null;
  authReady: boolean;
  storageMode: 'cloud' | 'local';
  syncing: boolean;
  lastSyncedAt: string;
  error: string;
}

type Listener = (state: BrainState) => void;

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function loadLocalProfile(): BrainProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw);
    const validated = validateProfile(parsed);
    return validated.ok ? validated.data : createDefaultProfile();
  } catch {
    return createDefaultProfile();
  }
}

function saveLocalProfile(profile: BrainProfile) {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
  } catch {}
}

function loadLocalMemories(): BrainMemory[] {
  try {
    const raw = localStorage.getItem(LOCAL_MEMORIES_KEY);
    if (!raw) {
      const defaults = createDefaultMemories();
      saveLocalMemories(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const defaults = createDefaultMemories();
      saveLocalMemories(defaults);
      return defaults;
    }
    return parsed;
  } catch {
    return createDefaultMemories();
  }
}

function saveLocalMemories(memories: BrainMemory[]) {
  try {
    localStorage.setItem(LOCAL_MEMORIES_KEY, JSON.stringify(memories));
  } catch {}
}

class BrainStore {
  private state: BrainState;
  private listeners = new Set<Listener>();
  private unsubProfile: (() => void) | null = null;
  private unsubMemories: (() => void) | null = null;
  private seededUids = new Set<string>();

  constructor() {
    const profile = loadLocalProfile();
    const memories = loadLocalMemories();
    this.state = {
      profile,
      memories,
      revision: computeBrainRevision(profile, memories),
      systemPrompt: compileBrainSystemPrompt(profile, memories),
      user: null,
      authReady: false,
      storageMode: 'local',
      syncing: false,
      lastSyncedAt: new Date().toISOString(),
      error: '',
    };

    if (typeof window !== 'undefined') {
      onAuthStateChanged(auth, (user) => {
        this.handleAuthChange(user);
      });
    }
  }

  getSnapshot(): BrainState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<BrainState>) {
    const nextProfile = partial.profile ?? this.state.profile;
    const nextMemories = partial.memories ?? this.state.memories;
    this.state = {
      ...this.state,
      ...partial,
      profile: nextProfile,
      memories: nextMemories,
      revision: computeBrainRevision(nextProfile, nextMemories),
      systemPrompt: compileBrainSystemPrompt(nextProfile, nextMemories),
    };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private detachCloudListeners() {
    if (this.unsubProfile) {
      this.unsubProfile();
      this.unsubProfile = null;
    }
    if (this.unsubMemories) {
      this.unsubMemories();
      this.unsubMemories = null;
    }
  }

  private async handleAuthChange(user: User | null) {
    this.detachCloudListeners();

    if (!user) {
      const profile = loadLocalProfile();
      const memories = loadLocalMemories();
      this.emit({
        user: null,
        authReady: true,
        storageMode: 'local',
        profile,
        memories,
        syncing: false,
        error: '',
      });
      return;
    }

    this.emit({
      user,
      authReady: true,
      storageMode: 'cloud',
      syncing: true,
      error: '',
    });

    try {
      await this.ensureCloudSeeded(user.uid);
      this.attachCloudListeners(user.uid);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to connect to Cloud Firestore.';
      this.emit({ syncing: false, error: message });
    }
  }

  private async ensureCloudSeeded(uid: string) {
    if (this.seededUids.has(uid)) return;
    this.seededUids.add(uid);

    const profilePath = `users/${uid}/brain_profile/main`;
    const profileRef = doc(db, 'users', uid, 'brain_profile', 'main');
    let profileExists = false;
    try {
      const snap = await getDoc(profileRef);
      profileExists = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, profilePath);
    }

    if (!profileExists) {
      const localProfile = loadLocalProfile();
      try {
        await setDoc(profileRef, {
          ownerId: uid,
          assistantName: localProfile.assistantName,
          ownerName: localProfile.ownerName,
          companyName: localProfile.companyName,
          greetingMessage: localProfile.greetingMessage,
          creatorStory: localProfile.creatorStory,
          servicesSummary: localProfile.servicesSummary,
          minimumFeePkr: localProfile.minimumFeePkr,
          feePolicy: localProfile.feePolicy,
          contactEmail: localProfile.contactEmail,
          contactPhone: localProfile.contactPhone,
          officeHours: localProfile.officeHours,
          languageStyle: localProfile.languageStyle,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, profilePath);
      }
    }

    const memoriesPath = `users/${uid}/brain_memories`;
    const memoriesCol = collection(db, 'users', uid, 'brain_memories');
    let hasMemories = false;
    try {
      const snap = await getDocs(query(memoriesCol, limit(1)));
      hasMemories = !snap.empty;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, memoriesPath);
    }

    if (!hasMemories) {
      const seedList = loadLocalMemories().slice(0, 10);
      const batch = writeBatch(db);
      for (const item of seedList) {
        const memRef = doc(db, 'users', uid, 'brain_memories', item.id);
        batch.set(memRef, {
          ownerId: uid,
          title: item.title,
          category: item.category,
          content: item.content,
          active: item.active,
          source: item.source,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, memoriesPath);
      }
    }
  }

  private attachCloudListeners(uid: string) {
    const profilePath = `users/${uid}/brain_profile/main`;
    const profileRef = doc(db, 'users', uid, 'brain_profile', 'main');

    this.unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const validated = validateProfile({
            assistantName: data.assistantName,
            ownerName: data.ownerName,
            companyName: data.companyName,
            greetingMessage: data.greetingMessage,
            creatorStory: data.creatorStory,
            servicesSummary: data.servicesSummary,
            minimumFeePkr: data.minimumFeePkr,
            feePolicy: data.feePolicy,
            contactEmail: data.contactEmail,
            contactPhone: data.contactPhone,
            officeHours: data.officeHours,
            languageStyle: data.languageStyle,
          });
          if (validated.ok) {
            validated.data.updatedAtIso = tsToIso(data.updatedAt);
            saveLocalProfile(validated.data);
            this.emit({
              profile: validated.data,
              syncing: false,
              lastSyncedAt: new Date().toISOString(),
              error: '',
            });
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, profilePath);
      },
    );

    const memoriesPath = `users/${uid}/brain_memories`;
    const memoriesQuery = query(
      collection(db, 'users', uid, 'brain_memories'),
      orderBy('updatedAt', 'desc'),
      limit(100),
    );

    this.unsubMemories = onSnapshot(
      memoriesQuery,
      (snap) => {
        const list: BrainMemory[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            category: data.category || 'Custom',
            content: String(data.content || ''),
            active: Boolean(data.active),
            source: data.source || 'manual',
            createdAtIso: tsToIso(data.createdAt),
            updatedAtIso: tsToIso(data.updatedAt),
          };
        });
        saveLocalMemories(list);
        this.emit({
          memories: list,
          syncing: false,
          lastSyncedAt: new Date().toISOString(),
          error: '',
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, memoriesPath);
      },
    );
  }

  async signIn(): Promise<void> {
    this.emit({ error: '' });
    await signInWithGoogle();
  }

  async signOut(): Promise<void> {
    this.emit({ error: '' });
    await logOut();
  }

  async updateProfile(partial: Partial<BrainProfile>): Promise<BrainProfile> {
    const validated = validateProfile(partial, this.state.profile);
    if (validated.ok === false) {
      this.emit({ error: validated.error });
      throw new Error(validated.error);
    }

    const nextProfile = validated.data;
    saveLocalProfile(nextProfile);
    this.emit({
      profile: nextProfile,
      lastSyncedAt: new Date().toISOString(),
      error: '',
    });

    const uid = this.state.user?.uid;
    if (uid) {
      const profilePath = `users/${uid}/brain_profile/main`;
      const profileRef = doc(db, 'users', uid, 'brain_profile', 'main');
      try {
        await updateDoc(profileRef, {
          assistantName: nextProfile.assistantName,
          ownerName: nextProfile.ownerName,
          companyName: nextProfile.companyName,
          greetingMessage: nextProfile.greetingMessage,
          creatorStory: nextProfile.creatorStory,
          servicesSummary: nextProfile.servicesSummary,
          minimumFeePkr: nextProfile.minimumFeePkr,
          feePolicy: nextProfile.feePolicy,
          contactEmail: nextProfile.contactEmail,
          contactPhone: nextProfile.contactPhone,
          officeHours: nextProfile.officeHours,
          languageStyle: nextProfile.languageStyle,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, profilePath);
      }
    }

    return nextProfile;
  }

  async addMemory(input: MemoryInput): Promise<BrainMemory> {
    const validated = validateMemoryInput(input);
    if (validated.ok === false) {
      this.emit({ error: validated.error });
      throw new Error(validated.error);
    }

    const id = generateSafeId('mem');
    const now = new Date().toISOString();
    const record: BrainMemory = {
      id,
      title: validated.data.title,
      category: validated.data.category,
      content: validated.data.content,
      active: validated.data.active,
      source: validated.data.source,
      createdAtIso: now,
      updatedAtIso: now,
    };

    const nextMemories = [record, ...this.state.memories];
    saveLocalMemories(nextMemories);
    this.emit({
      memories: nextMemories,
      lastSyncedAt: now,
      error: '',
    });

    const uid = this.state.user?.uid;
    if (uid) {
      const docPath = `users/${uid}/brain_memories/${id}`;
      try {
        await setDoc(doc(db, 'users', uid, 'brain_memories', id), {
          ownerId: uid,
          title: record.title,
          category: record.category,
          content: record.content,
          active: record.active,
          source: record.source,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }
    }

    return record;
  }

  async updateMemory(
    id: string,
    patch: Partial<MemoryInput>,
  ): Promise<BrainMemory> {
    const existing = this.state.memories.find((m) => m.id === id);
    if (!existing) {
      throw new Error('Memory record not found.');
    }

    const validated = validateMemoryInput({
      title: patch.title ?? existing.title,
      category: patch.category ?? existing.category,
      content: patch.content ?? existing.content,
      active: patch.active ?? existing.active,
      source: patch.source ?? existing.source,
    });
    if (validated.ok === false) {
      this.emit({ error: validated.error });
      throw new Error(validated.error);
    }

    const now = new Date().toISOString();
    const updated: BrainMemory = {
      ...existing,
      ...validated.data,
      updatedAtIso: now,
    };

    const nextMemories = this.state.memories.map((m) =>
      m.id === id ? updated : m,
    );
    saveLocalMemories(nextMemories);
    this.emit({
      memories: nextMemories,
      lastSyncedAt: now,
      error: '',
    });

    const uid = this.state.user?.uid;
    if (uid) {
      const docPath = `users/${uid}/brain_memories/${id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'brain_memories', id), {
          title: updated.title,
          category: updated.category,
          content: updated.content,
          active: updated.active,
          source: updated.source,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }

    return updated;
  }

  async deleteMemory(id: string): Promise<void> {
    const nextMemories = this.state.memories.filter((m) => m.id !== id);
    saveLocalMemories(nextMemories);
    this.emit({
      memories: nextMemories,
      lastSyncedAt: new Date().toISOString(),
      error: '',
    });

    const uid = this.state.user?.uid;
    if (uid) {
      const docPath = `users/${uid}/brain_memories/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'brain_memories', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  }

  async deleteMemoryByTitle(queryTitle: string): Promise<BrainMemory | null> {
    const q = queryTitle.trim().toLowerCase();
    if (!q) return null;
    const match = this.state.memories.find(
      (m) =>
        m.title.toLowerCase() === q ||
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q),
    );
    if (!match) return null;
    await this.deleteMemory(match.id);
    return match;
  }

  async resetToDefaults(): Promise<void> {
    const defaultProfile = createDefaultProfile();
    const defaultMemories = createDefaultMemories();

    saveLocalProfile(defaultProfile);
    saveLocalMemories(defaultMemories);
    this.emit({
      profile: defaultProfile,
      memories: defaultMemories,
      lastSyncedAt: new Date().toISOString(),
      error: '',
    });

    const uid = this.state.user?.uid;
    if (uid) {
      const profilePath = `users/${uid}/brain_profile/main`;
      try {
        await updateDoc(doc(db, 'users', uid, 'brain_profile', 'main'), {
          assistantName: defaultProfile.assistantName,
          ownerName: defaultProfile.ownerName,
          companyName: defaultProfile.companyName,
          greetingMessage: defaultProfile.greetingMessage,
          creatorStory: defaultProfile.creatorStory,
          servicesSummary: defaultProfile.servicesSummary,
          minimumFeePkr: defaultProfile.minimumFeePkr,
          feePolicy: defaultProfile.feePolicy,
          contactEmail: defaultProfile.contactEmail,
          contactPhone: defaultProfile.contactPhone,
          officeHours: defaultProfile.officeHours,
          languageStyle: defaultProfile.languageStyle,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, profilePath);
      }
    }
  }
}

export const brainStore = new BrainStore();
