import { describe, expect, it } from 'vitest';
import {
  calculateGoalProgress,
  calculateYearlyRecap,
  computeConnectionMatches,
  createActionLock,
  filterSpaceItems,
  type Goal,
  type Habit,
  type HabitEntry,
  type PublicProfile,
  type SpaceItem,
} from '../index';

describe('ActionLock (double-click prevention)', () => {
  it('executes only the first call when invoked concurrently with the same key', async () => {
    const lock = createActionLock();
    let count = 0;
    const task = async () => {
      count += 1;
      await new Promise((r) => setTimeout(r, 25));
      return 'done';
    };

    const [a, b, c] = await Promise.all([
      lock.run('create_habit', task),
      lock.run('create_habit', task),
      lock.run('create_habit', task),
    ]);

    expect(count).toBe(1);
    expect(a.executed).toBe(true);
    expect(b.executed).toBe(false);
    expect(c.executed).toBe(false);

    // Released after completion
    const next = await lock.run('create_habit', task);
    expect(next.executed).toBe(true);
    expect(count).toBe(2);
  });
});

describe('My Spaces search', () => {
  const items: SpaceItem[] = [
    {
      id: '1',
      userId: 'u1',
      name: 'Passport',
      room: 'Bedroom',
      location: 'Top dresser drawer',
      category: 'Documents',
      notes: 'Blue pouch',
      imageUrl: null,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-02T00:00:00Z',
    },
    {
      id: '2',
      userId: 'u1',
      name: 'Spare House Key',
      room: 'Hallway / Entry',
      location: 'Ceramic bowl',
      category: 'Keys & Cards',
      notes: 'Brass tag',
      imageUrl: null,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-03T00:00:00Z',
    },
  ];

  it('matches multi-word queries across name, room, location, and notes', () => {
    expect(filterSpaceItems(items, 'blue passport')).toHaveLength(1);
    expect(filterSpaceItems(items, 'blue passport')[0].id).toBe('1');
    expect(filterSpaceItems(items, '', 'Hallway / Entry')).toHaveLength(1);
  });
});

describe('Goals, Connections & Yearly Recap', () => {
  it('computes milestone and measurable goal progress accurately', () => {
    const milestoneGoal: Goal = {
      id: 'g1',
      userId: 'u1',
      name: 'Finish thesis',
      description: '',
      categoryId: 'school',
      goalType: 'milestone',
      targetValue: 1,
      currentValue: 0,
      unit: '',
      deadline: null,
      milestones: [
        { id: 'm1', title: 'Outline', completed: true },
        { id: 'm2', title: 'Draft', completed: true },
        { id: 'm3', title: 'Review', completed: false },
        { id: 'm4', title: 'Submit', completed: false },
      ],
      linkedHabitIds: [],
      status: 'active',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    expect(calculateGoalProgress(milestoneGoal)).toBe(50);
  });

  it('ranks habit connections while excluding self and blocked users', () => {
    const myHabits = [{ id: 'h1', name: 'reading', status: 'active' }] as Habit[];
    const candidates: PublicProfile[] = [
      { userId: 'u1', displayName: 'Me', bio: '', sharedHabits: ['reading'], goals: ['focus'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
      { userId: 'u2', displayName: 'Blocked', bio: '', sharedHabits: ['reading'], goals: ['focus'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
      { userId: 'u3', displayName: 'Maya', bio: '', sharedHabits: ['reading'], goals: ['focus'], ageGroup: 'adult', discoverable: true, updatedAt: '' },
      { userId: 'u4', displayName: 'Hidden', bio: '', sharedHabits: ['reading'], goals: ['focus'], ageGroup: 'adult', discoverable: false, updatedAt: '' },
    ];
    const matches = computeConnectionMatches(myHabits, ['focus'], candidates, 'u1', new Set(['u2']));
    expect(matches).toHaveLength(1);
    expect(matches[0].profile.userId).toBe('u3');
    expect(matches[0].sharedHabitMatches).toEqual(['reading']);
  });

  it('aggregates yearly recap stats without fabricating values', () => {
    const habits = [{ id: 'h1', name: 'reading', status: 'active' }] as Habit[];
    const entries: HabitEntry[] = [
      { id: 'h1_2026-05-01', userId: 'u1', habitId: 'h1', entryDate: '2026-05-01', recordedValue: 20, targetValueSnapshot: 20, completionStatus: 'completed', completedAt: '', note: '', updatedAt: '' },
      { id: 'h1_2026-05-02', userId: 'u1', habitId: 'h1', entryDate: '2026-05-02', recordedValue: 20, targetValueSnapshot: 20, completionStatus: 'completed', completedAt: '', note: '', updatedAt: '' },
    ];
    const recap = calculateYearlyRecap('2026', habits, entries, [], [], 2);
    expect(recap.totalCompletions).toBe(2);
    expect(recap.activeDays).toBe(2);
    expect(recap.mostConsistentMonth).toBe('May');
    expect(recap.mostCompletedHabit?.name).toBe('reading');
  });
});
