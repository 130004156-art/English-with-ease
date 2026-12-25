/**
 * Dirty Dozen security rule verification payloads for English With Ease.
 * Run against Firebase Local Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */
export interface DirtyCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyCase[] = [
  {
    id: 1,
    name: 'Cross-user profile read',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user vocabulary list',
    operation: 'list',
    path: '/users/userA/vocabulary',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Spoofed userId on create',
    operation: 'create',
    path: '/users/userA/vocabulary/word1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      userId: 'userB',
      word: 'Calm',
      tamilMeaning: 'அமைதி',
      exampleSentence: 'Please stay calm.',
      topic: 'Feelings',
      learnedDate: '2026-12-24',
      revisionCount: 0,
      status: 'learning',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email write',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: { userId: 'userA', displayName: 'Meena' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection on profile',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userA', displayName: 'Meena', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field update on vocabulary',
    operation: 'update',
    path: '/users/userA/vocabulary/word1',
    auth: { uid: 'userA', email_verified: true },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable userId hijack',
    operation: 'update',
    path: '/users/userA/mistakes/m1',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt tamper',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Spoofed client timestamp',
    operation: 'create',
    path: '/users/userA/dailyProgress/2026-12-24',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      userId: 'userA',
      date: '2026-12-24',
      practiceMinutes: 5,
      practiceSeconds: 300,
      completedLessons: 1,
      wordsLearned: 5,
      sentencesPractised: 5,
      conversationsCompleted: 0,
      goalCompleted: true,
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized string poisoning',
    operation: 'create',
    path: '/users/userA/savedSentences/s1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      userId: 'userA',
      sourceText: 'Hello',
      englishText: 'A'.repeat(501),
      tamilExplanation: '',
      kind: 'translation',
      practiceDate: '2026-12-24',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized array poisoning',
    operation: 'create',
    path: '/users/userA/conversations/c1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      userId: 'userA',
      sessionDate: '2026-12-24',
      topic: 'Cooking',
      mode: 'tamil_supported',
      learningSummary: 'Good practice.',
      messageCount: 61,
      durationMinutes: 5,
      transcript: Array.from({ length: 61 }, () => ({ role: 'user', text: 'hi' })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Invalid document ID injection',
    operation: 'create',
    path: '/users/userA/vocabulary/bad id!@#',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userA', word: 'Hello' },
    expected: 'PERMISSION_DENIED',
  },
];
