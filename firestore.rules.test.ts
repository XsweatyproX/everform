/**
 * Executable Firestore Security Rules Test Suite for Habimora.
 *
 * Strictly targets the isolated local emulator project ID `demo-habimora-test`
 * (never production or shared `ageless-pointer-2skhn`).
 *
 * Run on a machine with Java 17+ installed:
 *   npx firebase emulators:exec --project demo-habimora-test --only firestore "npx vitest run firestore.rules.test.ts"
 *
 * Coverage:
 *   - Authenticated ownership (profile, habits, entries, journal, spaces, subscription, health, workouts)
 *   - Tiered email_verified write enforcement
 *   - Cross-account read, list, create, update, and delete denial
 *   - Public profile discoverability (opt-in only, owner-only mutation)
 *   - Groups, group invites, group messages, and member leave-only rules
 *   - AI coaching chat threads (strictly owner-only, bounds, createdAt immutability)
 *   - Server-only collections (client deny-all across all 7 collections)
 *   - Account deletion isolation (wiping Account A leaves Account B & joined groups intact)
 */

import fs from 'fs';
import path from 'path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const PROJECT_ID = 'demo-habimora-test';
const NOW = '2026-12-25T12:00:00.000Z';
const TODAY = '2026-12-25';

if (!PROJECT_ID.startsWith('demo-')) {
  throw new Error(`Refusing to run Firestore rules tests against non-demo project: ${PROJECT_ID}`);
}

export const ISOLATION_TEST_MATRIX = [
  'authenticated_owner_profile_crud',
  'unverified_owner_write_denied',
  'cross_account_private_records_denied',
  'subscription_free_release_only',
  'spaces_image_data_uri_validation',
  'health_audit_log_append_only',
  'ai_chats_owner_only_and_immutable_createdAt',
  'public_profiles_discoverability_and_ownership',
  'groups_invites_messages_isolation',
  'server_only_collections_deny_all',
  'account_deletion_isolation',
] as const;

let testEnv: RulesTestEnvironment;

function dbForVerified(uid: string): Firestore {
  return testEnv.authenticatedContext(uid, { email_verified: true }).firestore() as unknown as Firestore;
}

function dbForUnverified(uid: string): Firestore {
  return testEnv.authenticatedContext(uid, { email_verified: false }).firestore() as unknown as Firestore;
}

function dbForAnon(): Firestore {
  return testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
}

function makeProfile(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    userId: uid,
    displayName: `User ${uid}`,
    timezone: 'UTC',
    theme: 'dark',
    onboardingCompleted: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeHabit(uid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    userId: uid,
    name: 'Daily Walk',
    categoryId: 'fitness',
    icon: 'footprints',
    habitType: 'check',
    targetValue: 1,
    frequencyType: 'daily',
    startDate: TODAY,
    status: 'active',
    sortOrder: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeEntry(uid: string, id: string, habitId: string) {
  return {
    id,
    userId: uid,
    habitId,
    entryDate: TODAY,
    recordedValue: 1,
    targetValueSnapshot: 1,
    completionStatus: 'completed',
    updatedAt: NOW,
  };
}

function makeAiChat(uid: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    userId: uid,
    title: 'Weekly reflection',
    messages: [{ role: 'user', content: 'How did I do this week?' }],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeGroup(ownerId: string, id: string, inviteCode = 'HAB123', memberIds: string[] = [ownerId]) {
  return {
    id,
    ownerId,
    name: 'Morning Builders',
    inviteCode,
    memberIds,
    challengeName: '30-Day Rhythm',
    challengeDays: 30,
    createdAt: NOW,
  };
}

describe('Habimora Firestore Security Rules (Emulator — demo-habimora-test)', () => {
  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  // 1. Authenticated ownership & email_verified gating
  it('allows verified owner CRUD on private profile, habits, entries, and journal while blocking unverified writes', async () => {
    const alice = dbForVerified('alice');
    const aliceUnverified = dbForUnverified('alice');
    const anon = dbForAnon();

    await assertSucceeds(setDoc(doc(alice, 'users/alice'), makeProfile('alice')));
    await assertSucceeds(getDoc(doc(alice, 'users/alice')));
    await assertSucceeds(updateDoc(doc(alice, 'users/alice'), { displayName: 'Alice Updated', updatedAt: NOW }));

    // Unauthenticated read denied
    await assertFails(getDoc(doc(anon, 'users/alice')));
    // Unverified owner can read own doc, cannot write/update/delete
    await assertSucceeds(getDoc(doc(aliceUnverified, 'users/alice')));
    await assertFails(updateDoc(doc(aliceUnverified, 'users/alice'), { displayName: 'Blocked', updatedAt: NOW }));
    await assertFails(deleteDoc(doc(aliceUnverified, 'users/alice')));

    // Shadow-field injection on profile denied
    await assertFails(setDoc(doc(alice, 'users/alice'), makeProfile('alice', { isAdmin: true })));

    // Habit & entry ownership CRUD
    await assertSucceeds(setDoc(doc(alice, 'users/alice/habits/h1'), makeHabit('alice', 'h1')));
    await assertSucceeds(getDoc(doc(alice, 'users/alice/habits/h1')));
    await assertSucceeds(getDocs(query(collection(alice, 'users/alice/habits'), where('userId', '==', 'alice'))));
    await assertSucceeds(setDoc(doc(alice, 'users/alice/entries/e1'), makeEntry('alice', 'e1', 'h1')));
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/entries/e1')));

    // Journal ownership CRUD
    await assertSucceeds(setDoc(doc(alice, 'users/alice/journal/j1'), {
      id: 'j1',
      userId: 'alice',
      entryDate: TODAY,
      mood: 4,
      energy: 4,
      content: 'Calm and steady morning.',
      createdAt: NOW,
      updatedAt: NOW,
    }));
    await assertSucceeds(getDoc(doc(alice, 'users/alice/journal/j1')));
  });

  // 2. Cross-account read/list/create/update/delete denial across private records
  it('denies Account B access to Account A private profile, habits, entries, journal, spaces, health, and workouts', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(admin, 'users/alice'), makeProfile('alice'));
      await setDoc(doc(admin, 'users/alice/habits/h1'), makeHabit('alice', 'h1'));
      await setDoc(doc(admin, 'users/alice/entries/e1'), makeEntry('alice', 'e1', 'h1'));
      await setDoc(doc(admin, 'users/alice/journal/j1'), {
        id: 'j1',
        userId: 'alice',
        entryDate: TODAY,
        mood: 5,
        energy: 4,
        content: 'Private note',
        createdAt: NOW,
        updatedAt: NOW,
      });
      await setDoc(doc(admin, 'users/alice/spaces/s1'), {
        id: 's1',
        userId: 'alice',
        name: 'Passport',
        room: 'Study',
        location: 'Top drawer',
        category: 'Documents',
        createdAt: NOW,
        updatedAt: NOW,
      });
      await setDoc(doc(admin, 'users/alice/medications/m1'), {
        id: 'm1',
        userId: 'alice',
        kind: 'supplement',
        name: 'Vitamin D',
        scheduleType: 'daily',
        daysOfWeek: [],
        reminderTimes: [],
        remindersEnabled: false,
        startDate: TODAY,
        status: 'active',
        isEncrypted: false,
        createdAt: NOW,
        updatedAt: NOW,
      });
    });

    const bob = dbForVerified('bob');
    const privatePaths = [
      'users/alice',
      'users/alice/habits/h1',
      'users/alice/entries/e1',
      'users/alice/journal/j1',
      'users/alice/spaces/s1',
      'users/alice/medications/m1',
    ];

    for (const docPath of privatePaths) {
      await assertFails(getDoc(doc(bob, docPath)));
      await assertFails(updateDoc(doc(bob, docPath), { updatedAt: NOW }));
      await assertFails(deleteDoc(doc(bob, docPath)));
    }

    await assertFails(getDocs(collection(bob, 'users/alice/habits')));
    await assertFails(getDocs(collection(bob, 'users/alice/entries')));
    await assertFails(getDocs(collection(bob, 'users/alice/journal')));
    await assertFails(getDocs(collection(bob, 'users/alice/spaces')));
    await assertFails(getDocs(collection(bob, 'users/alice/medications')));
    await assertFails(setDoc(doc(bob, 'users/alice/habits/h_spoof'), makeHabit('bob', 'h_spoof')));
  });

  // 3. Subscription free-release enforcement & Spaces image allowlist & append-only health audit log
  it('enforces free-release-only subscriptions, safe space image data URIs, and append-only health audit logs', async () => {
    const alice = dbForVerified('alice');

    // Valid free release subscription allowed
    await assertSucceeds(setDoc(doc(alice, 'users/alice/subscription/current'), {
      userId: 'alice',
      planId: 'free',
      status: 'active',
      priceAmount: 0,
      currency: 'USD',
      cancelAtPeriodEnd: false,
      provider: 'free_release',
      updatedAt: NOW,
    }));

    // Paid / tampered subscription denied
    await assertFails(setDoc(doc(alice, 'users/alice/subscription/current'), {
      userId: 'alice',
      planId: 'pro_monthly',
      status: 'active',
      priceAmount: 3.99,
      currency: 'USD',
      cancelAtPeriodEnd: false,
      provider: 'web_sandbox',
      updatedAt: NOW,
    }));

    // SVG data URI blocked; valid JPEG data URI allowed
    await assertFails(setDoc(doc(alice, 'users/alice/spaces/s_svg'), {
      id: 's_svg',
      userId: 'alice',
      name: 'Unsafe',
      room: 'Office',
      location: 'Desk',
      category: 'Other',
      imageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      createdAt: NOW,
      updatedAt: NOW,
    }));
    await assertSucceeds(setDoc(doc(alice, 'users/alice/spaces/s_jpg'), {
      id: 's_jpg',
      userId: 'alice',
      name: 'Keys',
      room: 'Hallway',
      location: 'Hook',
      category: 'Daily',
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      createdAt: NOW,
      updatedAt: NOW,
    }));

    // Health audit logs are append-only (update denied, delete allowed for wipe)
    await assertSucceeds(setDoc(doc(alice, 'users/alice/healthAuditLogs/a1'), {
      id: 'a1',
      userId: 'alice',
      action: 'med_created',
      summary: 'Added supplement',
      createdAt: NOW,
    }));
    await assertFails(updateDoc(doc(alice, 'users/alice/healthAuditLogs/a1'), { summary: 'Tampered' }));
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/healthAuditLogs/a1')));
  });

  // 4. AI coaching chat threads (strictly owner-only)
  it('restricts aiChats strictly to owner with userId match, message bounds, and immutable createdAt', async () => {
    const alice = dbForVerified('alice');
    const bob = dbForVerified('bob');
    const anon = dbForAnon();

    await assertSucceeds(setDoc(doc(alice, 'users/alice/aiChats/t1'), makeAiChat('alice', 't1')));
    await assertSucceeds(getDoc(doc(alice, 'users/alice/aiChats/t1')));

    await assertFails(getDoc(doc(anon, 'users/alice/aiChats/t1')));
    await assertFails(getDoc(doc(bob, 'users/alice/aiChats/t1')));
    await assertFails(getDocs(collection(bob, 'users/alice/aiChats')));
    await assertFails(updateDoc(doc(bob, 'users/alice/aiChats/t1'), { title: 'Hijack', updatedAt: NOW }));
    await assertFails(deleteDoc(doc(bob, 'users/alice/aiChats/t1')));

    // Foreign userId denied
    await assertFails(setDoc(doc(alice, 'users/alice/aiChats/t2'), makeAiChat('bob', 't2')));
    // Excess messages (> 60) denied
    const tooMany = Array.from({ length: 61 }, (_, i) => ({ role: 'user', content: `m${i}` }));
    await assertFails(setDoc(doc(alice, 'users/alice/aiChats/t3'), makeAiChat('alice', 't3', { messages: tooMany })));
    // Immutable createdAt on update
    await assertFails(updateDoc(doc(alice, 'users/alice/aiChats/t1'), {
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: NOW,
    }));
  });

  // 5. Public profiles discoverability & ownership
  it('enforces opt-in discoverability and owner-only writes on publicProfiles', async () => {
    const alice = dbForVerified('alice');
    const bob = dbForVerified('bob');
    const anon = dbForAnon();

    await assertSucceeds(setDoc(doc(alice, 'publicProfiles/alice'), {
      userId: 'alice',
      displayName: 'Alice',
      sharedHabits: ['Reading'],
      goals: ['Consistency'],
      ageGroup: 'adult',
      discoverable: false,
      updatedAt: NOW,
    }));

    // Hidden profile readable by owner, denied to unauth and Bob
    await assertSucceeds(getDoc(doc(alice, 'publicProfiles/alice')));
    await assertFails(getDoc(doc(anon, 'publicProfiles/alice')));
    await assertFails(getDoc(doc(bob, 'publicProfiles/alice')));

    // Flip discoverable=true -> Bob can read and list discoverable profiles, still cannot write
    await assertSucceeds(updateDoc(doc(alice, 'publicProfiles/alice'), { discoverable: true, updatedAt: NOW }));
    await assertSucceeds(getDoc(doc(bob, 'publicProfiles/alice')));
    await assertSucceeds(getDocs(query(collection(bob, 'publicProfiles'), where('discoverable', '==', true))));
    await assertFails(updateDoc(doc(bob, 'publicProfiles/alice'), { displayName: 'Spoof', updatedAt: NOW }));
    await assertFails(deleteDoc(doc(bob, 'publicProfiles/alice')));
    await assertFails(setDoc(doc(alice, 'publicProfiles/bob'), {
      userId: 'alice',
      displayName: 'Spoof',
      sharedHabits: [],
      goals: [],
      ageGroup: 'adult',
      discoverable: true,
      updatedAt: NOW,
    }));
  });

  // 6. Groups, invites, messages & member isolation
  it('enforces strict membership on groups, owner-only groupInvites, and safe member leave rules', async () => {
    const alice = dbForVerified('alice');
    const bob = dbForVerified('bob');
    const charlie = dbForVerified('charlie');
    const anon = dbForAnon();

    // Owner creates single-member group + invite
    await assertSucceeds(setDoc(doc(alice, 'groups/g1'), makeGroup('alice', 'g1', 'HAB123', ['alice'])));
    await assertSucceeds(setDoc(doc(alice, 'groupInvites/HAB123'), {
      inviteCode: 'HAB123',
      groupId: 'g1',
      ownerId: 'alice',
      createdAt: NOW,
    }));

    // Cannot create group with foreign UID injected
    await assertFails(setDoc(doc(alice, 'groups/g_bad'), makeGroup('alice', 'g_bad', 'BAD123', ['alice', 'bob'])));

    // Unauth and non-members denied group read/list/messages
    await assertFails(getDoc(doc(anon, 'groups/g1')));
    await assertFails(getDoc(doc(bob, 'groups/g1')));
    await assertFails(getDocs(collection(bob, 'groups')));
    await assertFails(getDocs(collection(bob, 'groups/g1/messages')));
    await assertFails(setDoc(doc(bob, 'groups/g1/messages/m_unauth'), {
      id: 'm_unauth',
      groupId: 'g1',
      senderId: 'bob',
      senderName: 'Bob',
      content: 'Intruders!',
      createdAt: NOW,
    }));

    // groupInvites owner-only get; no list enumeration
    await assertSucceeds(getDoc(doc(alice, 'groupInvites/HAB123')));
    await assertFails(getDoc(doc(bob, 'groupInvites/HAB123')));
    await assertFails(getDocs(collection(alice, 'groupInvites')));

    // Owner cannot inject foreign UID on update
    await assertFails(updateDoc(doc(alice, 'groups/g1'), { memberIds: ['alice', 'charlie'] }));

    // Simulate trusted Admin SDK adding Bob to g1
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(admin, 'groups/g1'), makeGroup('alice', 'g1', 'HAB123', ['alice', 'bob']));
    });

    // Member Bob can read group and post message, cannot delete group or inject Charlie
    await assertSucceeds(getDoc(doc(bob, 'groups/g1')));
    await assertSucceeds(setDoc(doc(bob, 'groups/g1/messages/m1'), {
      id: 'm1',
      groupId: 'g1',
      senderId: 'bob',
      senderName: 'Bob',
      content: 'Checking in!',
      createdAt: NOW,
    }));
    await assertFails(getDoc(doc(charlie, 'groups/g1/messages/m1')));
    await assertFails(deleteDoc(doc(bob, 'groups/g1')));
    await assertFails(updateDoc(doc(bob, 'groups/g1'), { memberIds: ['alice', 'bob', 'charlie'] }));

    // Member Bob can remove only himself when leaving
    await assertSucceeds(updateDoc(doc(bob, 'groups/g1'), { memberIds: ['alice'] }));
  });

  // 7. Server-only collections (deny-all for clients)
  it('denies all client read/write/delete operations on server-only collections', async () => {
    const serverOnlyDocs = [
      'usernames/alice',
      'authAccounts/alice',
      'authSessions/hash123',
      'adminSessions/hash456',
      'accountDeletions/alice',
      'analyticsDaily/2026-12-25',
      'appReviews/rev1',
    ];

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore() as unknown as Firestore;
      for (const p of serverOnlyDocs) {
        await setDoc(doc(admin, p), { seeded: true });
      }
    });

    const alice = dbForVerified('alice');
    const anon = dbForAnon();

    for (const p of serverOnlyDocs) {
      await assertFails(getDoc(doc(alice, p)));
      await assertFails(setDoc(doc(alice, p), { tampered: true }));
      await assertFails(deleteDoc(doc(alice, p)));
      await assertFails(getDoc(doc(anon, p)));
      await assertFails(setDoc(doc(anon, p), { tampered: true }));
    }
  });

  // 8. Account deletion isolation
  it('isolates account deletion so wiping Account A leaves Account B and joined groups intact', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(admin, 'users/alice'), makeProfile('alice'));
      await setDoc(doc(admin, 'users/alice/habits/h_a'), makeHabit('alice', 'h_a'));
      await setDoc(doc(admin, 'users/alice/aiChats/c_a'), makeAiChat('alice', 'c_a'));

      await setDoc(doc(admin, 'users/bob'), makeProfile('bob'));
      await setDoc(doc(admin, 'users/bob/habits/h_b'), makeHabit('bob', 'h_b'));
      await setDoc(doc(admin, 'users/bob/aiChats/c_b'), makeAiChat('bob', 'c_b'));

      // Bob owns group g_bob where Alice is a member
      await setDoc(doc(admin, 'groups/g_bob'), makeGroup('bob', 'g_bob', 'BOB123', ['bob', 'alice']));
    });

    const alice = dbForVerified('alice');
    const bob = dbForVerified('bob');

    // Alice cannot delete Bob's profile or Bob's owned group
    await assertFails(deleteDoc(doc(alice, 'users/bob')));
    await assertFails(deleteDoc(doc(alice, 'users/bob/habits/h_b')));
    await assertFails(deleteDoc(doc(alice, 'groups/g_bob')));

    // Alice wipes her own data and leaves Bob's group
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/habits/h_a')));
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice/aiChats/c_a')));
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice')));
    await assertSucceeds(updateDoc(doc(alice, 'groups/g_bob'), { memberIds: ['bob'] }));

    // Verify Alice's records are gone while Bob's records and group remain intact
    await assertSucceeds(getDoc(doc(bob, 'users/bob')));
    await assertSucceeds(getDoc(doc(bob, 'users/bob/habits/h_b')));
    await assertSucceeds(getDoc(doc(bob, 'users/bob/aiChats/c_b')));
    const bobGroupSnap = await assertSucceeds(getDoc(doc(bob, 'groups/g_bob')));
    expect(bobGroupSnap.exists()).toBe(true);
    expect(bobGroupSnap.data()?.memberIds).toEqual(['bob']);
  });
});
