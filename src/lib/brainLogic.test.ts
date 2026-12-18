import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileBrainSystemPrompt,
  computeBrainRevision,
  createDefaultMemories,
  createDefaultProfile,
  filterMemories,
  validateMemoryInput,
  validateProfile,
} from './brainLogic';

test('default seed includes Awais Yousaf Sahib, AWAIS IT SERVICES, fee 500, contact, and greeting', () => {
  const profile = createDefaultProfile();
  const memories = createDefaultMemories();

  assert.match(profile.ownerName, /Awais Yousaf Sahib/);
  assert.equal(profile.companyName, 'AWAIS IT SERVICES');
  assert.equal(profile.minimumFeePkr, 500);
  assert.equal(profile.contactEmail, 'ceo@aitspk.com');
  assert.equal(profile.contactPhone, '03261754350');
  assert.match(profile.officeHours, /8:00 AM to 8:00 PM/);
  assert.match(profile.greetingMessage, /Aslam o Alaikum/);
  assert.ok(memories.length >= 6);
});

test('compileBrainSystemPrompt reflects live database changes immediately', () => {
  const profile = createDefaultProfile();
  const memories = createDefaultMemories();
  const initialPrompt = compileBrainSystemPrompt(profile, memories);

  assert.match(initialPrompt, /500 PKR/);
  assert.match(initialPrompt, /FBR Filer/);
  assert.match(initialPrompt, /Karobari Qarza/);

  const updatedProfile = { ...profile, minimumFeePkr: 1000 };
  const extraMemory = {
    id: 'mem-nadra',
    title: 'NADRA FRC',
    category: 'Services' as const,
    content: 'NADRA Family Registration Certificate consultation available.',
    active: true,
    source: 'manual' as const,
    createdAtIso: '2026-12-18T00:00:00.000Z',
    updatedAtIso: '2026-12-18T00:00:00.000Z',
  };

  const nextPrompt = compileBrainSystemPrompt(updatedProfile, [
    ...memories,
    extraMemory,
  ]);
  assert.match(nextPrompt, /1000 PKR/);
  assert.match(nextPrompt, /NADRA Family Registration Certificate/);
  assert.notEqual(
    computeBrainRevision(profile, memories),
    computeBrainRevision(updatedProfile, [...memories, extraMemory]),
  );
});

test('compileBrainSystemPrompt excludes inactive memories', () => {
  const profile = createDefaultProfile();
  const memories = createDefaultMemories().map((m) =>
    m.id === 'seed-fbr-filer' ? { ...m, active: false } : m,
  );
  const prompt = compileBrainSystemPrompt(profile, memories);
  assert.doesNotMatch(prompt, /Active Taxpayer List \(ATL\)/);
});

test('filterMemories filters by category and search query', () => {
  const memories = createDefaultMemories();
  const feesOnly = filterMemories(memories, '', 'Fees');
  assert.equal(feesOnly.length, 1);
  assert.equal(feesOnly[0].id, 'seed-gov-consultation-fee');

  const fbrSearch = filterMemories(memories, 'FBR', 'All');
  assert.equal(fbrSearch.length, 1);
  assert.equal(fbrSearch[0].id, 'seed-fbr-filer');
});

test('validateProfile rejects invalid email, negative fee, and empty fields', () => {
  const badEmail = validateProfile({ contactEmail: 'invalid-email' });
  assert.equal(badEmail.ok, false);

  const negativeFee = validateProfile({ minimumFeePkr: -50 });
  assert.equal(negativeFee.ok, false);

  const emptyOwner = validateProfile({ ownerName: '   ' });
  assert.equal(emptyOwner.ok, false);

  const valid = validateProfile({ minimumFeePkr: 750 });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.minimumFeePkr, 750);
  }
});

test('validateMemoryInput validates required fields and bounds', () => {
  const missingTitle = validateMemoryInput({ title: '', content: 'Valid content' });
  assert.equal(missingTitle.ok, false);

  const valid = validateMemoryInput({
    title: 'SECP Registration',
    category: 'Services',
    content: 'Private limited company registration consultation.',
  });
  assert.equal(valid.ok, true);
});
