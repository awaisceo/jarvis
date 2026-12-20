import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_HISTORY_KEY,
  LOCK_STATE_KEY,
  MAX_HISTORY_MESSAGES,
  appendChatHistory,
  canPerformAction,
  computeAvatarPose,
  loadChatHistory,
  loadLockState,
  saveChatHistory,
  saveLockState,
  verifyLockPassword,
  type StoredChatMessage,
} from './companionLogic';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('verifyLockPassword accepts exact passcode and rejects wrong input', () => {
  assert.equal(verifyLockPassword('admin45'), true);
  assert.equal(verifyLockPassword(' admin45 '), true);
  assert.equal(verifyLockPassword('ADMIN45'), false);
  assert.equal(verifyLockPassword('admin'), false);
  assert.equal(verifyLockPassword(''), false);
});

test('canPerformAction allows only start and reset while locked', () => {
  assert.equal(canPerformAction('start', true), true);
  assert.equal(canPerformAction('reset', true), true);
  assert.equal(canPerformAction('memories', true), false);
  assert.equal(canPerformAction('profile', true), false);
  assert.equal(canPerformAction('chat', true), false);
  assert.equal(canPerformAction('auth', true), false);
  assert.equal(canPerformAction('lock', true), false);

  assert.equal(canPerformAction('memories', false), true);
  assert.equal(canPerformAction('profile', false), true);
  assert.equal(canPerformAction('chat', false), true);
  assert.equal(canPerformAction('auth', false), true);
});

test('loadLockState defaults to locked and persists changes', () => {
  const storage = createMemoryStorage();
  assert.equal(loadLockState(storage), true);
  saveLockState(false, storage);
  assert.equal(storage.getItem(LOCK_STATE_KEY), 'false');
  assert.equal(loadLockState(storage), false);
  saveLockState(true, storage);
  assert.equal(loadLockState(storage), true);
});

test('chat history persists intact across reloads and caps safely', () => {
  const storage = createMemoryStorage();
  const sample: StoredChatMessage[] = [
    { id: 'm1', role: 'user', text: 'Aslam o Alaikum', timestamp: '09:00 AM' },
    {
      id: 'm2',
      role: 'assistant',
      text: 'Aslam o Alaikum, Ma Jarvis hu Awais Sahib ka AI assistant.',
      timestamp: '09:00 AM',
    },
  ];
  saveChatHistory(sample, storage);
  assert.ok(storage.getItem(CHAT_HISTORY_KEY));
  const reloaded = loadChatHistory(storage);
  assert.deepEqual(reloaded, sample);

  let big = reloaded;
  for (let i = 0; i < MAX_HISTORY_MESSAGES + 10; i++) {
    big = appendChatHistory(big, {
      id: `x-${i}`,
      role: 'user',
      text: `msg ${i}`,
      timestamp: '09:01 AM',
    });
  }
  assert.equal(big.length, MAX_HISTORY_MESSAGES);
  assert.equal(big[big.length - 1].text, `msg ${MAX_HISTORY_MESSAGES + 9}`);
});

test('computeAvatarPose animates mouth open during speaking and closes when idle', () => {
  const idle = computeAvatarPose({
    timeSec: 1.0,
    state: 'idle',
    outBass: 0,
    outMid: 0,
    outTreble: 0,
    inEnergy: 0,
    blink: 0,
    prevMouthOpen: 0,
    prevMouthWidth: 0.96,
    prevMouthRound: 0.1,
  });
  assert.equal(idle.mouthOpen, 0);

  const speaking = computeAvatarPose({
    timeSec: 1.2,
    state: 'speaking',
    outBass: 0.7,
    outMid: 0.65,
    outTreble: 0.4,
    inEnergy: 0,
    blink: 0,
    prevMouthOpen: 0,
    prevMouthWidth: 0.96,
    prevMouthRound: 0.1,
  });
  assert.ok(speaking.mouthOpen > 0.2);
  assert.ok(speaking.auraLevel > idle.auraLevel);

  const thinking = computeAvatarPose({
    timeSec: 2.0,
    state: 'thinking',
    outBass: 0,
    outMid: 0,
    outTreble: 0,
    inEnergy: 0,
    blink: 0,
    prevMouthOpen: 0,
    prevMouthWidth: 0.96,
    prevMouthRound: 0.1,
  });
  assert.ok(thinking.eyeGazeY < 0);
  assert.ok(thinking.eyeGazeX > 0.2);
});
