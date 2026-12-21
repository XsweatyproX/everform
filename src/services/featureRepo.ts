import {
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccountabilityGroup,
  ConnectionRequest,
  FocusSession,
  Goal,
  GroupMessage,
  JournalEntry,
  PublicProfile,
  Routine,
  SafetyReport,
  SpaceItem,
  UserSubscription,
} from '../core';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] =
        v && typeof v === 'object' && !Array.isArray(v)
          ? stripUndefined(v as Record<string, unknown>)
          : v;
    }
  }
  return out as T;
}

export interface BlockedUserRecord {
  userId: string;
  blockedUserId: string;
  displayName: string;
  createdAt: string;
}

/* ---------- My Spaces ---------- */
export async function loadSpaceItems(userId: string): Promise<SpaceItem[]> {
  const path = `users/${userId}/spaces`;
  try {
    const q = query(collection(db, 'users', userId, 'spaces'), where('userId', '==', userId), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SpaceItem).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSpaceItem(item: SpaceItem): Promise<void> {
  const path = `users/${item.userId}/spaces/${item.id}`;
  try {
    await setDoc(doc(db, 'users', item.userId, 'spaces', item.id), stripUndefined(item as unknown as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSpaceItem(userId: string, itemId: string): Promise<void> {
  const path = `users/${userId}/spaces/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'spaces', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Routines ---------- */
export async function loadRoutines(userId: string): Promise<Routine[]> {
  const path = `users/${userId}/routines`;
  try {
    const q = query(collection(db, 'users', userId, 'routines'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Routine).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRoutine(routine: Routine): Promise<void> {
  const path = `users/${routine.userId}/routines/${routine.id}`;
  try {
    await setDoc(
      doc(db, 'users', routine.userId, 'routines', routine.id),
      stripUndefined(routine as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRoutine(userId: string, routineId: string): Promise<void> {
  const path = `users/${userId}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Goals ---------- */
export async function loadGoals(userId: string): Promise<Goal[]> {
  const path = `users/${userId}/goals`;
  try {
    const q = query(collection(db, 'users', userId, 'goals'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Goal).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGoal(goal: Goal): Promise<void> {
  const path = `users/${goal.userId}/goals/${goal.id}`;
  try {
    await setDoc(doc(db, 'users', goal.userId, 'goals', goal.id), stripUndefined(goal as unknown as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Focus Sessions ---------- */
export async function loadFocusSessions(userId: string): Promise<FocusSession[]> {
  const path = `users/${userId}/focusSessions`;
  try {
    const q = query(
      collection(db, 'users', userId, 'focusSessions'),
      where('userId', '==', userId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FocusSession)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, 150);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFocusSession(session: FocusSession): Promise<void> {
  const path = `users/${session.userId}/focusSessions/${session.id}`;
  try {
    await setDoc(
      doc(db, 'users', session.userId, 'focusSessions', session.id),
      stripUndefined(session as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------- Personal Journal (Strictly Private) ---------- */
export async function loadJournalEntries(userId: string): Promise<JournalEntry[]> {
  const path = `users/${userId}/journal`;
  try {
    const q = query(
      collection(db, 'users', userId, 'journal'),
      where('userId', '==', userId),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as JournalEntry)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .slice(0, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveJournalEntry(entry: JournalEntry): Promise<void> {
  const path = `users/${entry.userId}/journal/${entry.id}`;
  try {
    await setDoc(
      doc(db, 'users', entry.userId, 'journal', entry.id),
      stripUndefined(entry as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteJournalEntry(userId: string, entryId: string): Promise<void> {
  const path = `users/${userId}/journal/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'journal', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Subscription ---------- */
export async function loadSubscription(userId: string): Promise<UserSubscription | null> {
  const path = `users/${userId}/subscription/current`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'subscription', 'current'));
    return snap.exists() ? (snap.data() as UserSubscription) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSubscription(sub: UserSubscription): Promise<void> {
  const path = `users/${sub.userId}/subscription/current`;
  try {
    await setDoc(
      doc(db, 'users', sub.userId, 'subscription', 'current'),
      stripUndefined(sub as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------- Blocked Users & Safety Reports ---------- */
export async function loadBlockedUsers(userId: string): Promise<BlockedUserRecord[]> {
  const path = `users/${userId}/blocked`;
  try {
    const q = query(collection(db, 'users', userId, 'blocked'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BlockedUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function blockUser(userId: string, blockedUserId: string, displayName: string): Promise<BlockedUserRecord> {
  const path = `users/${userId}/blocked/${blockedUserId}`;
  const rec: BlockedUserRecord = {
    userId,
    blockedUserId,
    displayName: displayName.slice(0, 60),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'users', userId, 'blocked', blockedUserId), rec);
    return rec;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockUser(userId: string, blockedUserId: string): Promise<void> {
  const path = `users/${userId}/blocked/${blockedUserId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'blocked', blockedUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitSafetyReport(report: SafetyReport): Promise<void> {
  const path = `reports/${report.id}`;
  try {
    await setDoc(doc(db, 'reports', report.id), stripUndefined(report as unknown as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/* ---------- Public Discovery Profiles (Zero PII) ---------- */
export async function loadMyPublicProfile(userId: string): Promise<PublicProfile | null> {
  const path = `publicProfiles/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', userId));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePublicProfile(profile: PublicProfile): Promise<void> {
  const path = `publicProfiles/${profile.userId}`;
  try {
    await setDoc(doc(db, 'publicProfiles', profile.userId), stripUndefined(profile as unknown as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePublicProfile(userId: string): Promise<void> {
  const path = `publicProfiles/${userId}`;
  try {
    await deleteDoc(doc(db, 'publicProfiles', userId));
  } catch (error) {
    // Ignore missing profile
    if (error instanceof Error && error.message.includes('not-found')) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadDiscoverableProfiles(): Promise<PublicProfile[]> {
  const path = 'publicProfiles';
  try {
    const q = query(collection(db, 'publicProfiles'), where('discoverable', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/* ---------- Connection Requests ---------- */
export async function loadConnectionRequests(userId: string): Promise<ConnectionRequest[]> {
  const path = 'connectionRequests';
  try {
    const [incomingSnap, outgoingSnap] = await Promise.all([
      getDocs(query(collection(db, 'connectionRequests'), where('toUserId', '==', userId), limit(50))),
      getDocs(query(collection(db, 'connectionRequests'), where('fromUserId', '==', userId), limit(50))),
    ]);
    const map = new Map<string, ConnectionRequest>();
    for (const d of [...incomingSnap.docs, ...outgoingSnap.docs]) {
      const data = d.data() as ConnectionRequest;
      map.set(data.id, data);
    }
    return Array.from(map.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConnectionRequest(req: ConnectionRequest): Promise<void> {
  const path = `connectionRequests/${req.id}`;
  try {
    await setDoc(doc(db, 'connectionRequests', req.id), stripUndefined(req as unknown as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToConnectionRequest(
  requestId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const path = `connectionRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'connectionRequests', requestId), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConnectionRequest(requestId: string): Promise<void> {
  const path = `connectionRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'connectionRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Private Invite-Code Groups & Messages ---------- */
export async function loadMyGroups(userId: string): Promise<AccountabilityGroup[]> {
  const path = 'groups';
  try {
    const q = query(collection(db, 'groups'), where('memberIds', 'array-contains', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AccountabilityGroup).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGroupWithInvite(group: AccountabilityGroup): Promise<void> {
  const path = `groups/${group.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', group.id), stripUndefined(group as unknown as Record<string, unknown>));
    batch.set(doc(db, 'groupInvites', group.inviteCode), {
      inviteCode: group.inviteCode,
      groupId: group.id,
      ownerId: group.ownerId,
      createdAt: group.createdAt,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinGroupByInviteCode(
  inviteCodeRaw: string,
  _userId: string
): Promise<AccountabilityGroup> {
  const code = inviteCodeRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,10}$/.test(code)) {
    throw new Error('Invite codes are 6 to 10 letters or numbers.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to join a private group.');
  }
  const idToken = await currentUser.getIdToken();
  const resp = await fetch('/api/groups/join', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ inviteCode: code }),
  });
  const payload = (await resp.json().catch(() => ({}))) as { groupId?: string; error?: string };
  if (!resp.ok || !payload.groupId) {
    throw new Error(payload.error || 'No active private group matches that invite code.');
  }
  // Caller is now an authorized member — fetch their group doc
  const groupPath = `groups/${payload.groupId}`;
  try {
    const groupSnap = await getDoc(doc(db, 'groups', payload.groupId));
    if (!groupSnap.exists()) {
      throw new Error('This group no longer exists.');
    }
    return groupSnap.data() as AccountabilityGroup;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, groupPath);
  }
}

export async function leaveGroup(groupId: string, userId: string): Promise<void> {
  const path = `groups/${groupId}`;
  try {
    await updateDoc(doc(db, 'groups', groupId), { memberIds: arrayRemove(userId) });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGroupWithInvite(group: AccountabilityGroup): Promise<void> {
  const path = `groups/${group.id}`;
  try {
    for (let round = 0; round < 10; round += 1) {
      const msgsSnap = await getDocs(query(collection(db, 'groups', group.id, 'messages'), limit(350)));
      if (msgsSnap.empty) break;
      const batch = writeBatch(db);
      for (const d of msgsSnap.docs) batch.delete(d.ref);
      await batch.commit();
      if (msgsSnap.docs.length < 350) break;
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, 'groupInvites', group.inviteCode));
    batch.delete(doc(db, 'groups', group.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadGroupMessages(groupId: string): Promise<GroupMessage[]> {
  const path = `groups/${groupId}/messages`;
  try {
    const q = query(collection(db, 'groups', groupId, 'messages'), orderBy('createdAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GroupMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendGroupMessage(msg: GroupMessage): Promise<void> {
  const path = `groups/${msg.groupId}/messages/${msg.id}`;
  try {
    await setDoc(
      doc(db, 'groups', msg.groupId, 'messages', msg.id),
      stripUndefined(msg as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/* ---------- Full Private Feature Deletion ---------- */
export async function deleteAllFeatureUserData(userId: string): Promise<void> {
  const subcollections = ['spaces', 'routines', 'goals', 'focusSessions', 'journal', 'blocked'] as const;
  try {
    for (const sub of subcollections) {
      for (let round = 0; round < 10; round += 1) {
        const snap = await getDocs(query(collection(db, 'users', userId, sub), where('userId', '==', userId), limit(350)));
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) batch.delete(d.ref);
        await batch.commit();
        if (snap.docs.length < 350) break;
      }
    }

    await deleteDoc(doc(db, 'users', userId, 'subscription', 'current'));
    await deleteDoc(doc(db, 'publicProfiles', userId));

    // Delete owned groups (+ messages + invites) and leave groups owned by others
    for (let round = 0; round < 10; round += 1) {
      const ownedSnap = await getDocs(
        query(collection(db, 'groups'), where('ownerId', '==', userId), limit(50))
      );
      if (ownedSnap.empty) break;
      for (const gDoc of ownedSnap.docs) {
        await deleteGroupWithInvite(gDoc.data() as AccountabilityGroup);
      }
      if (ownedSnap.docs.length < 50) break;
    }

    for (let round = 0; round < 10; round += 1) {
      const memberSnap = await getDocs(
        query(collection(db, 'groups'), where('memberIds', 'array-contains', userId), limit(50))
      );
      if (memberSnap.empty) break;
      let progressed = false;
      for (const gDoc of memberSnap.docs) {
        const g = gDoc.data() as AccountabilityGroup;
        if (g.ownerId === userId) {
          await deleteGroupWithInvite(g);
          progressed = true;
        } else if (Array.isArray(g.memberIds) && g.memberIds.includes(userId)) {
          await leaveGroup(g.id, userId);
          progressed = true;
        }
      }
      if (!progressed || memberSnap.docs.length < 50) break;
    }

    for (let round = 0; round < 10; round += 1) {
      const [outReqs, inReqs] = await Promise.all([
        getDocs(query(collection(db, 'connectionRequests'), where('fromUserId', '==', userId), limit(150))),
        getDocs(query(collection(db, 'connectionRequests'), where('toUserId', '==', userId), limit(150))),
      ]);
      const uniq = new Map<string, (typeof outReqs.docs)[number]>();
      for (const d of [...outReqs.docs, ...inReqs.docs]) uniq.set(d.id, d);
      if (uniq.size === 0) break;
      const reqDocs = Array.from(uniq.values());
      for (let i = 0; i < reqDocs.length; i += 350) {
        const batch = writeBatch(db);
        for (const d of reqDocs.slice(i, i + 350)) batch.delete(d.ref);
        await batch.commit();
      }
      if (outReqs.docs.length < 150 && inReqs.docs.length < 150) break;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
  }
}
