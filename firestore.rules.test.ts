/**
 * Payload-first security test spec covering the Dirty Dozen attack vectors.
 * Run against Firebase Local Emulator Suite when verifying rules locally:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated profile read', op: 'GET', path: '/users/alice', expect: 'DENY' },
  { name: 'Cross-user profile read', op: 'GET', path: '/users/bob', actor: 'alice', expect: 'DENY' },
  { name: 'Shadow field on user create', op: 'CREATE', path: '/users/alice', actor: 'alice', extra: { isAdmin: true }, expect: 'DENY' },
  { name: 'UID spoofing on leaderboard create', op: 'CREATE', path: '/leaderboard/bob', actor: 'alice', expect: 'DENY' },
  { name: 'Unverified email write', op: 'CREATE', path: '/leaderboard/alice', actor: 'alice_unverified', expect: 'DENY' },
  { name: 'Negative score poisoning', op: 'UPDATE', path: '/leaderboard/alice', actor: 'alice', patch: { totalScore: -500 }, expect: 'DENY' },
  { name: 'Overflow level poisoning', op: 'UPDATE', path: '/users/alice', actor: 'alice', patch: { highestLevel: 999999 }, expect: 'DENY' },
  { name: 'Type confusion on theme', op: 'UPDATE', path: '/users/alice', actor: 'alice', patch: { selectedTheme: 12345 }, expect: 'DENY' },
  { name: 'Client-forged timestamp', op: 'CREATE', path: '/leaderboard/alice', actor: 'alice', patch: { createdAt: '2020-01-01T00:00:00Z' }, expect: 'DENY' },
  { name: 'Immutable challenge mutation', op: 'UPDATE', path: '/sharedChallenges/ch_01', actor: 'alice', expect: 'DENY' },
  { name: 'Oversized document ID', op: 'CREATE', path: `/sharedChallenges/${'a'.repeat(200)}`, actor: 'alice', expect: 'DENY' },
  { name: 'Cross-user challenge list', op: 'LIST', path: '/sharedChallenges', actor: 'alice', expect: 'DENY' },
] as const;
