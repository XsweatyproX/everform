import { describe, expect, it } from 'vitest';
import {
  computeConnectionMatches,
  createActionLock,
  generateInviteCode,
  generateSafeId,
  isValidEntityId,
  sanitizeText,
  validateHabitInput,
  type Habit,
  type PublicProfile,
} from '../index';

describe('Security regression checks', () => {
  it('generates unique, rule-safe entity IDs with prefix sanitization', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const id = generateSafeId('hab');
      expect(isValidEntityId(id)).toBe(true);
      expect(id.startsWith('hab_')).toBe(true);
      ids.add(id);
    }
    expect(ids.size).toBe(50);

    const sanitized = generateSafeId('../evil$prefix');
    expect(isValidEntityId(sanitized)).toBe(true);
    expect(sanitized.includes('/')).toBe(false);
    expect(sanitized.includes('$')).toBe(false);
  });

  it('generates unbiased 8-character alphanumeric invite codes from allowed alphabet', () => {
    const pattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const code = generateInviteCode();
      expect(pattern.test(code)).toBe(true);
      seen.add(code);
    }
    expect(seen.size).toBe(40);
  });

  it('prevents concurrent duplicate submissions via ActionLock and recovers after errors', async () => {
    const lock = createActionLock();
    let invocations = 0;

    const first = lock.run('sub_change', async () => {
      invocations += 1;
      await new Promise((r) => setTimeout(r, 20));
      return 'ok';
    });
    const duplicate = lock.run('sub_change', async () => {
      invocations += 1;
      return 'dup';
    });

    const [r1, r2] = await Promise.all([first, duplicate]);
    expect(invocations).toBe(1);
    expect(r1.executed).toBe(true);
    expect(r2.executed).toBe(false);

    // Lock must release cleanly even when an operation throws
    await expect(
      lock.run('failing_op', async () => {
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    expect(lock.isLocked('failing_op')).toBe(false);
  });

  it('rejects oversized, empty, out-of-range, and malformed habit inputs', () => {
    expect(
      validateHabitInput({ name: '   ', targetValue: 1, targetUnit: '' })
    ).not.toBeNull();
    expect(
      validateHabitInput({ name: 'a'.repeat(81), targetValue: 1, targetUnit: '' })
    ).not.toBeNull();
    expect(
      validateHabitInput({ name: 'Walk', targetValue: 0, targetUnit: 'min' })
    ).not.toBeNull();
    expect(
      validateHabitInput({ name: 'Walk', targetValue: 10001, targetUnit: 'min' })
    ).not.toBeNull();
    expect(
      validateHabitInput({ name: 'Walk', targetValue: Number.NaN, targetUnit: 'min' })
    ).not.toBeNull();
    expect(
      validateHabitInput({
        name: 'Walk',
        targetValue: 20,
        targetUnit: 'min',
        reminderTime: '99:99',
      })
    ).not.toBeNull();
    expect(
      validateHabitInput({
        name: 'Walk',
        targetValue: 20,
        targetUnit: 'min',
        description: 'd'.repeat(321),
      })
    ).not.toBeNull();
    expect(
      validateHabitInput({
        name: 'Walk',
        targetValue: 20,
        targetUnit: 'min',
        reason: 'r'.repeat(241),
      })
    ).not.toBeNull();
    expect(
      validateHabitInput({
        name: 'Walk',
        targetValue: 20,
        targetUnit: 'min',
        reminderTime: '08:30',
      })
    ).toBeNull();
  });

  it('trims and bounds untrusted text and blocks unsafe entity IDs', () => {
    expect(sanitizeText('   hello world   ', 5)).toBe('hello');
    expect(isValidEntityId('')).toBe(false);
    expect(isValidEntityId('../users/other')).toBe(false);
    expect(isValidEntityId('a'.repeat(129))).toBe(false);
    expect(isValidEntityId('valid_id-123')).toBe(true);
  });

  it('filters out self, blocked, and non-discoverable accounts in social matching', () => {
    const myHabits = [{ id: 'h1', name: 'Meditation', status: 'active' }] as Habit[];
    const profiles: PublicProfile[] = [
      { userId: 'self', displayName: 'Self', bio: '', sharedHabits: ['Meditation'], goals: ['calm'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
      { userId: 'blocked_u', displayName: 'Blocked', bio: '', sharedHabits: ['Meditation'], goals: ['calm'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
      { userId: 'private_u', displayName: 'Private', bio: '', sharedHabits: ['Meditation'], goals: ['calm'], ageGroup: 'adult', discoverable: false, updatedAt: '' },
      { userId: 'allowed_u', displayName: 'Allowed', bio: '', sharedHabits: ['Meditation'], goals: ['calm'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
    ];
    const results = computeConnectionMatches(myHabits, ['calm'], profiles, 'self', new Set(['blocked_u']));
    expect(results.map((r) => r.profile.userId)).toEqual(['allowed_u']);
  });
});
