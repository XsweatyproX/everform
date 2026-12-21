/**
 * Portable single-flight action guard to prevent double-clicks and rapid duplicate submissions.
 * Works identically in React Web and React Native / Expo.
 */

export class ActionLock {
  private activeKeys = new Set<string>();

  isLocked(key: string): boolean {
    return this.activeKeys.has(key);
  }

  async run<T>(key: string, fn: () => Promise<T>): Promise<{ executed: boolean; value?: T }> {
    if (this.activeKeys.has(key)) {
      return { executed: false };
    }
    this.activeKeys.add(key);
    try {
      const value = await fn();
      return { executed: true, value };
    } finally {
      this.activeKeys.delete(key);
    }
  }

  releaseAll(): void {
    this.activeKeys.clear();
  }
}

export function createActionLock(): ActionLock {
  return new ActionLock();
}
