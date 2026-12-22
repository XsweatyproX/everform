import { describe, expect, it } from 'vitest';
import {
  formatRecoveryKey,
  normalizeRecoveryKey,
  normalizeUsername,
  RESERVED_USERNAMES,
  validatePasswordStrength,
  validateUsername,
} from '../auth';
import { authStorage, hashPassword, hashRecoveryKey, verifyPassword } from '../../../serverAuth';

describe('Habimora Auth - Username Validation', () => {
  it('accepts valid usernames between 3 and 20 characters with letters, numbers, and underscores', () => {
    const validNames = ['alex', 'sarah_99', 'user_123', 'HabimoraUser', 'dev_alpha_01'];
    for (const name of validNames) {
      const result = validateUsername(name);
      expect(result.valid).toBe(true);
      expect(result.normalized).toBe(name.trim().toLowerCase());
      expect(result.error).toBeUndefined();
    }
  });

  it('rejects usernames that are too short (less than 3 characters)', () => {
    const shortNames = ['', 'a', 'ab', '  x  '];
    for (const name of shortNames) {
      const result = validateUsername(name);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('too_short');
    }
  });

  it('rejects usernames that are too long (more than 20 characters)', () => {
    const longName = 'this_username_is_way_too_long_to_be_allowed';
    const result = validateUsername(longName);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('too_long');
  });

  it('rejects usernames with invalid characters like spaces, hyphens, and symbols', () => {
    const invalidChars = ['alex name', 'alex-doe', 'alex@mail', 'alex.com', 'user#1'];
    for (const name of invalidChars) {
      const result = validateUsername(name);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('invalid_characters');
    }
  });

  it('rejects reserved system usernames in a case-insensitive manner', () => {
    const reservedSamples = ['admin', 'ADMIN', 'Support', 'oFfiCial', 'habimora', 'SYSTEM', 'root'];
    for (const name of reservedSamples) {
      const result = validateUsername(name);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('reserved');
    }
  });

  it('normalizes usernames to lowercase trimmed strings', () => {
    expect(normalizeUsername('  Aliyu123  ')).toBe('aliyu123');
    expect(normalizeUsername('HABIMORA_Fan')).toBe('habimora_fan');
  });
});

describe('Habimora Auth - Password Strength Validation', () => {
  it('rejects passwords shorter than 8 characters', () => {
    const res = validatePasswordStrength('short1!');
    expect(res.valid).toBe(false);
    expect(res.score).toBe(0);
    expect(res.feedback).toContain('Must be at least 8 characters long');
  });

  it('rejects passwords without digits or symbols even if long enough', () => {
    const res = validatePasswordStrength('onlyletterslong');
    expect(res.valid).toBe(false);
    expect(res.feedback).toContain('Add at least one number or symbol');
  });

  it('accepts passwords with 8+ chars and letters plus numbers or symbols', () => {
    const res = validatePasswordStrength('secret123');
    expect(res.valid).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(2);
  });

  it('rates complex passwords as strong with score 4', () => {
    const res = validatePasswordStrength('UltraSecure_Pass2026!');
    expect(res.valid).toBe(true);
    expect(res.score).toBe(4);
    expect(res.label).toBe('Strong');
  });
});

describe('Habimora Auth - Recovery Key Utilities', () => {
  it('formats recovery keys into HBM-XXXX-XXXX-XXXX format', () => {
    const formatted = formatRecoveryKey('8a9b2c3d4e5f');
    expect(formatted).toMatch(/^HBM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(formatted).toBe('HBM-8A9B-2C3D-4E5F');
  });

  it('normalizes recovery keys by removing hyphens and non-alphanumeric characters', () => {
    expect(normalizeRecoveryKey('hbm-8a9b-2c3d-4e5f')).toBe('HBM8A9B2C3D4E5F');
    expect(normalizeRecoveryKey('  HBM 8A9B 2C3D 4E5F  ')).toBe('HBM8A9B2C3D4E5F');
  });
});

describe('ServerAuth - Cryptographic Operations', () => {
  it('hashes passwords using scrypt with random salt and verifies correctly', async () => {
    const password = 'SuperSecretPassword_2026!';
    const hash1 = await hashPassword(password);
    const hash2 = await hashPassword(password);

    // Salting ensures hashes are different
    expect(hash1).not.toBe(hash2);
    expect(hash1).toMatch(/^\$scrypt\$/);

    // Verification succeeds with matching password
    expect(await verifyPassword(password, hash1)).toBe(true);
    expect(await verifyPassword(password, hash2)).toBe(true);

    // Verification fails with wrong password
    expect(await verifyPassword('WrongPassword123!', hash1)).toBe(false);
  });

  it('handles invalid or corrupted password hashes gracefully without throwing', async () => {
    expect(await verifyPassword('test', '')).toBe(false);
    expect(await verifyPassword('test', 'not-a-valid-scrypt-hash')).toBe(false);
    expect(await verifyPassword('test', '$scrypt$bad$parts')).toBe(false);
  });

  it('hashes recovery keys consistently with normalization', () => {
    const key1 = 'HBM-8A9B-2C3D-4E5F';
    const key2 = 'hbm-8a9b-2c3d-4e5f';
    const key3 = 'HBM8A9B2C3D4E5F';

    const hash1 = hashRecoveryKey(key1);
    const hash2 = hashRecoveryKey(key2);
    const hash3 = hashRecoveryKey(key3);

    expect(hash1).toBe(hash2);
    expect(hash2).toBe(hash3);

    const diffHash = hashRecoveryKey('HBM-9999-8888-7777');
    expect(diffHash).not.toBe(hash1);
  });

  it('links an existing OAuth UID to a unique username with a hashed password and isolates data per UID', async () => {
    const suffix = Date.now().toString(36);
    const uidA = `google_uid_a_${suffix}`;
    const uidB = `google_uid_b_${suffix}`;
    const uname = `GoogleUser_${suffix}`;
    const pwHash = await hashPassword('LinkSecret_2026!');
    const recHash = hashRecoveryKey('HBM-AAAA-BBBB-CCCC');

    const linked = await authStorage.registerUserWithExistingUid(uidA, uname, pwHash, recHash, null);
    expect(linked.uid).toBe(uidA);
    expect(linked.passwordHash).toMatch(/^\$scrypt\$/);
    expect(linked.passwordHash).not.toBe('LinkSecret_2026!');
    expect(await verifyPassword('LinkSecret_2026!', linked.passwordHash)).toBe(true);

    // Case-insensitive username uniqueness must block uidB from claiming the same username
    await expect(
      authStorage.registerUserWithExistingUid(uidB, uname.toUpperCase(), pwHash, recHash, null)
    ).rejects.toThrow('Username already taken.');

    // Same UID cannot register credentials twice
    await expect(
      authStorage.registerUserWithExistingUid(uidA, `other_${suffix}`, pwHash, recHash, null)
    ).rejects.toThrow('Account already has credentials configured.');

    // Data stored under uidA is isolated from uidB
    await authStorage.saveHabits(uidA, [{ id: 'h1', userId: uidA, name: 'Read' }]);
    const dataA = await authStorage.getUserData(uidA);
    const dataB = await authStorage.getUserData(uidB);
    expect(dataA.habits?.length).toBe(1);
    expect(dataB.habits?.length).toBe(0);

    // Clean up test records from disk cache
    await authStorage.deleteUserData(uidA);
  });
});
