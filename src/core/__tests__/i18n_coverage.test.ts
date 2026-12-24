import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { ALL_TRANSLATION_KEYS, EXTRA_UI_COPY } from '../i18n';

function walkTsxFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

const SRC_ROOT = path.resolve(process.cwd(), 'src');
const UI_FILES = [
  ...walkTsxFiles(path.join(SRC_ROOT, 'screens')),
  ...walkTsxFiles(path.join(SRC_ROOT, 'components')),
];

describe('Component-level i18n usage & RTL safety audit', () => {
  it('uses centralized i18n formatting helpers instead of direct toLocale* calls in all screens and components', () => {
    const offenders: string[] = [];
    for (const file of UI_FILES) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (/\.toLocale(Date|Time)?String\(/.test(line)) {
          offenders.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders, `Direct locale calls remaining:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('uses only RTL-safe logical directional Tailwind classes (no asymmetric left/right padding, margin, or text alignment)', () => {
    const offenders: string[] = [];
    const asymmetricRe = /\b(text-left|text-right|pl-|pr-|ml-|mr-|-ml-|-mr-|rounded-l-|rounded-r-|lg:left-auto|lg:right-)\S*/;
    for (const file of UI_FILES) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        const match = line.match(asymmetricRe);
        if (match) {
          offenders.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${match[0]}`);
        }
      });
    }
    expect(offenders, `Non-logical directional classes found:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('ensures every static t(...) and tx(...) key referenced in src/ exists in the translation catalogs', () => {
    const allMainKeys = new Set<string>(ALL_TRANSLATION_KEYS);
    const allExtraKeys = new Set<string>(Object.keys(EXTRA_UI_COPY));
    const missingMain: string[] = [];
    const missingExtra: string[] = [];

    const allSrcFiles = [
      ...UI_FILES,
      ...walkTsxFiles(path.join(SRC_ROOT, 'context')),
    ];

    for (const file of allSrcFiles) {
      const rel = path.relative(process.cwd(), file);
      const src = fs.readFileSync(file, 'utf-8');

      const tMatches = src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)['"]/g);
      for (const m of tMatches) {
        if (!allMainKeys.has(m[1])) {
          missingMain.push(`${rel}: t('${m[1]}')`);
        }
      }

      const txMatches = src.matchAll(/\btx\(\s*['"]([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)['"]/g);
      for (const m of txMatches) {
        if (!allExtraKeys.has(m[1])) {
          missingExtra.push(`${rel}: tx('${m[1]}')`);
        }
      }
    }

    expect(missingMain, `Unknown t() keys:\n${missingMain.join('\n')}`).toEqual([]);
    expect(missingExtra, `Unknown tx() keys:\n${missingExtra.join('\n')}`).toEqual([]);
  });

  it('connects all priority feature screens and secondary views to useI18n()', () => {
    const required = [
      'src/components/AdminDashboardSheet.tsx',
      'src/components/UsernameAuthForm.tsx',
      'src/screens/AICoachScreen.tsx',
      'src/screens/TodayScreen.tsx',
      'src/screens/InsightsScreen.tsx',
      'src/screens/GroupsScreen.tsx',
      'src/screens/SettingsScreen.tsx',
      'src/screens/ActivityScreen.tsx',
      'src/components/SpacesView.tsx',
      'src/components/JournalView.tsx',
      'src/components/GoalsView.tsx',
      'src/components/RoutinesView.tsx',
      'src/components/FocusView.tsx',
      'src/components/HealthVaultSheet.tsx',
      'src/components/LegalDocumentModal.tsx',
    ];
    for (const rel of required) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
      expect(content, `${rel} must use useI18n()`).toContain('useI18n()');
    }
  });
});
