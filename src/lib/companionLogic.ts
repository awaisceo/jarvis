export type AvatarVoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type CompanionAction =
  | 'start'
  | 'reset'
  | 'memories'
  | 'profile'
  | 'chat'
  | 'auth'
  | 'lock';

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
}

export const LOCK_STATE_KEY = 'jarvis_awais_lock_state_v1';
export const CHAT_HISTORY_KEY = 'jarvis_awais_chat_history_v1';
export const MAX_HISTORY_MESSAGES = 500;

const LOCK_PASSCODE = 'admin45';

export function verifyLockPassword(input: string): boolean {
  if (typeof input !== 'string') return false;
  return input.trim() === LOCK_PASSCODE;
}

export function canPerformAction(
  action: CompanionAction,
  isLocked: boolean,
): boolean {
  if (!isLocked) return true;
  return action === 'start' || action === 'reset';
}

export function loadLockState(
  storage?: Pick<Storage, 'getItem'>,
): boolean {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return true;
    const raw = store.getItem(LOCK_STATE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveLockState(
  isLocked: boolean,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.setItem(LOCK_STATE_KEY, isLocked ? 'true' : 'false');
  } catch {}
}

export function isValidChatMessage(val: unknown): val is StoredChatMessage {
  if (!val || typeof val !== 'object') return false;
  const msg = val as Record<string, unknown>;
  const roleOk =
    msg.role === 'user' || msg.role === 'assistant' || msg.role === 'system';
  return (
    roleOk &&
    typeof msg.id === 'string' &&
    typeof msg.text === 'string' &&
    typeof msg.timestamp === 'string'
  );
}

export function loadChatHistory(
  storage?: Pick<Storage, 'getItem'>,
): StoredChatMessage[] {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(CHAT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidChatMessage).slice(-MAX_HISTORY_MESSAGES);
  } catch {
    return [];
  }
}

export function saveChatHistory(
  messages: StoredChatMessage[],
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    const bounded = messages.slice(-MAX_HISTORY_MESSAGES);
    store.setItem(CHAT_HISTORY_KEY, JSON.stringify(bounded));
  } catch {}
}

export function appendChatHistory(
  history: StoredChatMessage[],
  message: StoredChatMessage,
): StoredChatMessage[] {
  return [...history, message].slice(-MAX_HISTORY_MESSAGES);
}

export interface AvatarFrameInput {
  timeSec: number;
  state: AvatarVoiceState;
  outBass: number; // 0..1
  outMid: number; // 0..1
  outTreble: number; // 0..1
  inEnergy: number; // 0..1
  blink: number; // 0 (open) .. 1 (closed)
  prevMouthOpen: number;
  prevMouthWidth: number;
  prevMouthRound: number;
}

export interface AvatarPose {
  mouthOpen: number; // 0..1
  mouthWidth: number; // 0.72..1.25
  mouthRound: number; // 0..1
  smile: number; // 0..1
  browLift: number; // -0.4..1
  blink: number; // 0..1
  eyeGazeX: number; // -1..1
  eyeGazeY: number; // -1..1
  headTiltRad: number;
  headNodPx: number;
  breathPx: number;
  auraLevel: number; // 0..1
  earGlow: number; // 0..1
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export function computeAvatarPose(input: AvatarFrameInput): AvatarPose {
  const { timeSec, state } = input;
  const outEnergy = clamp(
    input.outBass * 0.45 + input.outMid * 0.4 + input.outTreble * 0.15,
    0,
    1,
  );
  const inEnergy = clamp(input.inEnergy, 0, 1);
  const speakingActive = state === 'speaking' || outEnergy > 0.04;

  // Natural rhythmic speech modulation layered with real FFT audio levels
  const syllableWave =
    0.5 +
    0.32 * Math.sin(timeSec * 14.5) +
    0.18 * Math.sin(timeSec * 23.1 + 1.2);

  let targetOpen = 0;
  let targetWidth = 0.96;
  let targetRound = 0.12;
  let smile = 0.38;
  let browLift = 0.05;
  let eyeGazeX = Math.sin(timeSec * 0.55) * 0.16;
  let eyeGazeY = Math.cos(timeSec * 0.42) * 0.08;
  let headTiltRad = Math.sin(timeSec * 0.65) * 0.022;
  let headNodPx = Math.sin(timeSec * 0.85) * 1.6;
  let auraLevel = 0.22 + 0.06 * Math.sin(timeSec * 1.6);
  let earGlow = 0.25 + 0.1 * Math.sin(timeSec * 2.2);

  if (speakingActive) {
    const waveOpen = 0.34 + 0.34 * Math.abs(Math.sin(timeSec * 7.8)) + 0.14 * Math.sin(timeSec * 15.2);
    const driver = outEnergy > 0.04 ? Math.max(outEnergy, 0.25) : waveOpen;
    targetOpen = clamp(
      driver * 0.95 + input.outBass * 0.28,
      0.16,
      1,
    );
    targetWidth = clamp(
      0.9 + input.outTreble * 0.32 - input.outBass * 0.12 + Math.sin(timeSec * 9.5) * 0.06,
      0.78,
      1.24,
    );
    targetRound = clamp(
      input.outBass * 0.65 + (1 - input.outTreble) * 0.22,
      0.08,
      0.95,
    );
    smile = clamp(0.48 + input.outTreble * 0.24, 0.32, 0.74);
    browLift = clamp(0.24 + driver * 0.44 + Math.sin(timeSec * 3.8) * 0.09, 0.14, 0.88);
    eyeGazeX = Math.sin(timeSec * 0.95) * 0.14;
    eyeGazeY = Math.sin(timeSec * 1.2) * 0.06;
    headTiltRad = Math.sin(timeSec * 1.6) * 0.036;
    headNodPx = Math.sin(timeSec * 4.4) * (2.5 + driver * 3.8);
    auraLevel = clamp(0.5 + driver * 0.5, 0.45, 1);
    earGlow = clamp(0.65 + driver * 0.35, 0.6, 1);
  } else if (state === 'listening') {
    targetOpen = 0.02;
    targetWidth = 1.02;
    targetRound = 0.08;
    smile = 0.52;
    browLift = clamp(0.28 + inEnergy * 0.42, 0.22, 0.72);
    eyeGazeX = Math.sin(timeSec * 0.7) * 0.08;
    eyeGazeY = -0.04;
    headTiltRad = 0.035 + Math.sin(timeSec * 1.1) * 0.015;
    headNodPx = 2.0 + inEnergy * 3.5;
    auraLevel = clamp(0.38 + inEnergy * 0.55, 0.35, 0.95);
    earGlow = clamp(0.55 + inEnergy * 0.45, 0.5, 1);
  } else if (state === 'thinking') {
    targetOpen = 0.0;
    targetWidth = 0.9;
    targetRound = 0.2;
    smile = 0.2;
    browLift = 0.34;
    eyeGazeX = 0.38 + Math.sin(timeSec * 1.2) * 0.12;
    eyeGazeY = -0.32;
    headTiltRad = -0.042 + Math.sin(timeSec * 0.9) * 0.012;
    headNodPx = Math.sin(timeSec * 1.3) * 1.2;
    auraLevel = 0.46 + 0.16 * Math.sin(timeSec * 3.2);
    earGlow = 0.55 + 0.3 * Math.sin(timeSec * 4.5);
  }

  return {
    mouthOpen: lerp(input.prevMouthOpen, targetOpen, 0.42),
    mouthWidth: lerp(input.prevMouthWidth, targetWidth, 0.32),
    mouthRound: lerp(input.prevMouthRound, targetRound, 0.3),
    smile,
    browLift,
    blink: clamp(input.blink, 0, 1),
    eyeGazeX: clamp(eyeGazeX, -1, 1),
    eyeGazeY: clamp(eyeGazeY, -1, 1),
    headTiltRad,
    headNodPx,
    breathPx: Math.sin(timeSec * 1.55) * 3.2,
    auraLevel,
    earGlow,
  };
}
