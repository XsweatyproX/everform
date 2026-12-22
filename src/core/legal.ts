/**
 * Habimora Legal Foundation & Consent Versioning.
 * Zero DOM dependencies — shared across web and native layers.
 */

export const LEGAL_POLICY_VERSION = '2026-12-21-v1.1';
export const LEGAL_EFFECTIVE_DATE = 'December 21, 2026';

export type LegalDocId = 'terms' | 'privacy' | 'cookies';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  id: LegalDocId;
  title: string;
  shortTitle: string;
  version: string;
  effectiveDate: string;
  subtitle: string;
  reviewNotice: string;
  sections: LegalSection[];
}

export interface CookieConsentState {
  version: string;
  decidedAt: string | null;
  essential: true;
  preferences: boolean;
  analytics: boolean;
}

export const DEFAULT_COOKIE_CONSENT: CookieConsentState = {
  version: LEGAL_POLICY_VERSION,
  decidedAt: null,
  essential: true,
  preferences: true,
  analytics: false,
};

export function hasConsentDecision(consent: CookieConsentState | null | undefined): boolean {
  return Boolean(consent && consent.decidedAt && consent.version === LEGAL_POLICY_VERSION);
}

export function isAnalyticsConsented(
  consent: CookieConsentState | null | undefined,
  analyticsOptOut?: boolean
): boolean {
  if (analyticsOptOut === true) return false;
  return Boolean(consent && consent.version === LEGAL_POLICY_VERSION && consent.decidedAt && consent.analytics === true);
}

export function needsLegalReacceptance(acceptedTermsVersion?: string | null): boolean {
  if (!acceptedTermsVersion) return true;
  return acceptedTermsVersion !== LEGAL_POLICY_VERSION;
}

export const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocument> = {
  terms: {
    id: 'terms',
    title: 'Terms of Service (including Terms of Use)',
    shortTitle: 'Terms of Service',
    version: LEGAL_POLICY_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    subtitle:
      'Consolidated agreement governing account use, acceptable behaviour, subscriptions, AI guidance, and user data rights on Habimora.',
    reviewNotice:
      'Habimora combines Terms of Service and Acceptable Use ("Terms of Use") into this single agreement to avoid duplicate terms. Bracketed operator placeholders require qualified legal counsel review before general public launch.',
    sections: [
      {
        id: 'tos-1',
        heading: '1. Operator Information & Scope',
        paragraphs: [
          'These Terms of Service (which include our Acceptable Use rules / Terms of Use) govern your access to and use of Habimora ("Habimora", "we", "us"), operated by [INSERT LEGAL ENTITY NAME], located at [INSERT REGISTERED PHYSICAL ADDRESS], registration number [INSERT REGISTRATION NUMBER].',
          'By registering for or using Habimora, you confirm that you have read and accepted these Terms of Service and acknowledge our Privacy Policy and Cookie & Browser Storage Policy. Whenever material updates are published, we increment the policy version and prompt you to review and confirm the updated terms before continuing.',
        ],
      },
      {
        id: 'tos-2',
        heading: '2. Account Registration & Eligibility',
        paragraphs: [
          'Authentication is provided via supported third-party identity providers (Google Sign-In and Apple Sign-In when enabled). You must provide truthful account information and use an email address you are authorized to access.',
          'Users under the age of majority in their jurisdiction (including users under 18 under applicable consumer and data-protection law in Nigeria and other jurisdictions) may only create or use an account with verifiable parent or legal guardian consent where required by local law.',
        ],
      },
      {
        id: 'tos-3',
        heading: '3. Account Security & User Responsibility',
        paragraphs: [
          'You are responsible for maintaining the confidentiality of your Google or Apple account credentials, device lock screen, and any optional Health Vault encryption passphrase you create inside Habimora.',
          'Because an optional Health Vault passphrase is never stored on Habimora servers, we cannot recover encrypted medication or supplement details if you forget that passphrase.',
        ],
      },
      {
        id: 'tos-4',
        heading: '4. Acceptable & Prohibited Use (Terms of Use)',
        paragraphs: [
          'You may use Habimora strictly for lawful personal habit tracking, routines, focus sessions, private journaling, inventory tracking, and wellness self-management.',
        ],
        bullets: [
          'Do not attempt to bypass authentication, security rules, rate limits, or another user’s private records or group invites.',
          'Do not harass, impersonate, spam, solicit personal details from minors, or send unsolicited connection requests after being blocked.',
          'Do not submit automated scraping traffic, malicious payloads, or prompts intended to extract system secrets or abuse AI endpoints.',
          'Do not rely on Habimora as an emergency alerting, clinical diagnosis, or medical treatment tool.',
        ],
      },
      {
        id: 'tos-5',
        heading: '5. User-Generated Content & Data Ownership',
        paragraphs: [
          'You retain ownership of all habits, journal reflections, My Spaces notes, routines, goals, and wellness records you enter into Habimora. You grant Habimora only the limited technical permission needed to store, synchronize across your signed-in devices, export upon your request, and process optional features you explicitly activate (such as AI reviews).',
          'For accountability groups and optional discovery profiles, you are solely responsible for what you choose to share with other members. We may remove reported abusive content or suspend violating accounts.',
        ],
      },
      {
        id: 'tos-6',
        heading: '6. Intellectual Property',
        paragraphs: [
          'All Habimora software, visual design, brand marks, icons, exercise illustrations, and compiled code remain the property of [INSERT LEGAL ENTITY NAME] or its licensors. Subject to these Terms, we grant you a personal, non-exclusive, revocable license to use the application.',
        ],
      },
      {
        id: 'tos-7',
        heading: '7. Free & Pro Features, Subscriptions & Billing',
        paragraphs: [
          'Habimora provides core habit tracking, streaks, routines, goals, focus sessions, private journaling, health schedules, and wellness logging on the free plan. Optional paid tiers (Pro Monthly at $3.99/month and Pro Yearly at $24.99/year in USD) unlock expanded insights and coaching allowances where enabled.',
          'Current Billing Status: Live payment processing is currently inactive (web sandbox preview mode). No real payment card is charged in web sandbox mode. When live production billing is enabled via Stripe (web), Apple App Store, or Google Play, charges, auto-renewals, cancellations, and refunds will be processed exclusively through those stores and verified server-side.',
        ],
      },
      {
        id: 'tos-8',
        heading: '8. Cancellations, Renewals & Refunds',
        paragraphs: [
          'In sandbox preview mode, plan switches and cancellations update your preview record without real charges. Once live billing providers are activated, subscriptions renew automatically unless canceled before the end of the active billing period, and refund requests are handled in accordance with Apple App Store, Google Play, Stripe terms, and mandatory consumer-protection laws (including applicable Nigerian Federal Competition and Consumer Protection Act rights).',
        ],
      },
      {
        id: 'tos-9',
        heading: '9. Account Suspension, Termination & Deletion',
        paragraphs: [
          'You may export all your Habimora records in JSON format or permanently delete your account data anytime inside Settings. We may suspend or terminate accounts that materially breach acceptable use rules, compromise security, or violate safety standards.',
        ],
      },
      {
        id: 'tos-10',
        heading: '10. Health, Fitness & AI Disclaimers, Availability & Liability',
        paragraphs: [
          'Habimora is a personal organization, workout logging, and wellness support tool—it is NOT a medical device, pharmacy system, physical therapist, or healthcare provider. Never use Habimora as a substitute for professional medical advice, diagnosis, prescription management, or clinical rehabilitation. Exercise guidance and muscle involvement highlights are educational estimates only. Browser-based notifications depend on device/browser wake rules and cannot guarantee closed-app alarm delivery.',
          'AI coaching and summaries may contain inaccuracies and do not replace human judgment. To the maximum extent permitted by applicable law, Habimora is provided "as is" and "as available", without implied warranties, and aggregate liability shall not exceed the greater of fees you paid in the past 12 months or [INSERT STATUTORY CAP / AMOUNT], subject to non-waivable consumer rights.',
        ],
      },
      {
        id: 'tos-11',
        heading: '11. Third-Party Services, Changes & Contact',
        paragraphs: [
          'Habimora relies on third-party infrastructure including Google Firebase (Authentication and Cloud Firestore), Google Gemini API (when AI features are enabled), and optional payment or sign-in providers. Their availability and terms apply alongside ours.',
          'For legal notices, consumer complaints, or dispute resolution, contact [INSERT LEGAL CONTACT EMAIL] or write to [INSERT LEGAL ENTITY NAME], [INSERT REGISTERED PHYSICAL ADDRESS]. Governing law & venue: [INSERT GOVERNING JURISDICTION — e.g., Federal Republic of Nigeria / applicable local consumer forum].',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    shortTitle: 'Privacy Policy',
    version: LEGAL_POLICY_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    subtitle:
      'Transparent breakdown of what Habimora collects, how sensitive health records are handled, encryption boundaries, AI limits, and your privacy rights.',
    reviewNotice:
      'Special Regulatory Review Note (Nigeria NDPA 2023 & International Laws): Because Habimora may process sensitive health data and serve younger users, formal legal review by a qualified privacy practitioner (including Nigeria Data Protection Act 2023 lawful basis, child/teen parental consent verification, and cross-border transfer assessments) is required before public commercial launch.',
    sections: [
      {
        id: 'priv-1',
        heading: '1. Data Categories We Collect & Why',
        paragraphs: [
          'We collect only the information needed to operate Habimora features you choose to use:',
        ],
        bullets: [
          'Account & Authentication Data: Firebase user ID, display name, optional photo URL, email address (or Apple Private Relay email when using Hide My Email; relay addresses are not used as your default public display name), timezone, and accepted policy version timestamps—used to authenticate you and isolate your cloud data.',
          'Habits, Workouts, Routines, Goals, Focus & Journals: Habit schedules, completion logs, workout routines, custom exercises, workout sets/reps/resistance/duration logs, planned training schedules, routines, goals, focus timer timestamps, My Spaces item locations (including compressed photos you upload, stripped of EXIF location data locally), and private journal reflections.',
          'Sensitive Health & Wellness Records: Medication/supplement names, dosages, instructions, notes, schedule times, dose completion logs, audit timestamps, hydration logs, step counts, sleep times, and optional age-range band (no birth date is ever collected).',
          'Optional Product Analytics (Consent-Gated Only): If—and only if—you explicitly opt in via Cookie Preferences, Habimora records pseudonymous usage events (such as screen views, onboarding step completion, feature usage counts, and error codes) to improve reliability and discoverability. Journal text, medication names, dosages, instructions, and health notes are NEVER sent to analytics.',
          'Device & Technical Diagnostics: Transient request metadata (IP address for short-term API rate limiting, user-agent/viewport responsiveness in browser, and error types without sensitive payload content).',
        ],
      },
      {
        id: 'priv-2',
        heading: '2. Sensitive Health Information & Exact Encryption Limits',
        paragraphs: [
          'We believe in complete technical honesty—we do NOT claim that all Habimora data is "end-to-end encrypted" or "completely anonymous", because standard synced records are readable by your signed-in client and Google Cloud Firestore infrastructure:',
        ],
        bullets: [
          'Transport & Cloud Storage Security: Data travels over HTTPS/TLS and is encrypted at rest by Google Cloud Firestore, enforced by per-user Firestore Security Rules so other users cannot read your private records.',
          'Optional Client-Side Health Vault (AES-256-GCM): For medications and supplements, you may enable an optional passphrase-locked Health Vault in Health -> Vault. When enabled, sensitive medication/supplement names, dosages, instructions, and notes are encrypted on your device using Web Crypto AES-256-GCM + PBKDF2 before leaving the browser. Standard metadata (record IDs, timestamps, active/completed status, and schedule times) remain unencrypted so reminders and adherence statistics function.',
          'Health Isolation: Health items and journals are strictly excluded from habit connection discovery cards, groups, widget snapshot exports (which show only generic slot counts like "1 due"), calendar .ics summaries ("Medication reminder"), and product analytics.',
        ],
      },
      {
        id: 'priv-3',
        heading: '3. AI Processing & Data Minimization',
        paragraphs: [
          'Habimora AI Coach and My Spaces AI Search are optional and can be disabled anytime in Settings -> AI & Privacy. When you invoke an AI review or chat question, only computed habit names/completion rates/streaks (and, ONLY if you separately opt in, numeric 7d/30d medication routine adherence percentages) are sent through Habimora’s backend to the Google Gemini API.',
          'Private journal reflections, medication names, dosages, prescriptions, instructions, and health notes are strictly excluded from AI requests.',
        ],
      },
      {
        id: 'priv-4',
        heading: '4. Where Data Is Stored & Third-Party Processors',
        paragraphs: [
          'Cloud records are stored in Google Cloud / Firebase Firestore and Firebase Authentication (subject to international cloud infrastructure regions configured for this Firebase project). Local offline sync queues, active workout recovery checkpoints, non-sensitive unfinished drafts, and UI preferences reside in your browser’s IndexedDB and localStorage.',
          'We NEVER sell personal data or run third-party advertising trackers. Processors are limited to Google Firebase (authentication & database), Google Gemini API (optional AI requests), Apple/Google Sign-In (OAuth), and configured infrastructure services (optional Upstash Redis rate limiting when enabled).',
        ],
      },
      {
        id: 'priv-5',
        heading: '5. Data Retention, Export & Account Deletion',
        paragraphs: [
          'Your data remains stored as long as your account is active or until you delete specific items or erase your entire account.',
          'Inside Settings, you can export your complete dataset as a structured JSON file or select "Delete all my Habimora data" while online to delete your profile, habits, entries, workout routines, custom exercises, workout logs, planned schedules, journals, spaces, routines, goals, focus logs, medications, dose logs, vault metadata, wellness logs, owned groups/invites, and connection requests.',
        ],
      },
      {
        id: 'priv-6',
        heading: '6. Your Privacy Rights & Jurisdictional Notices (including Nigeria)',
        paragraphs: [
          'Depending on where you live—including under the Nigeria Data Protection Act 2023 (NDPA), GDPR/UK GDPR, or US state privacy laws—you have rights to access, rectify, export/port, restrict, object to processing, withdraw analytics or AI consent at any time, and request erasure of your personal data.',
          'Under Nigeria’s NDPA 2023, sensitive personal data (including health data) and children’s data carry heightened consent and data-protection impact assessment obligations. Contact our Privacy Lead / Data Protection Officer at [INSERT PRIVACY CONTACT EMAIL / DPO CONTACT] or lodge a complaint with your supervisory authority (such as the Nigeria Data Protection Commission, NDPC, where applicable).',
        ],
      },
    ],
  },
  cookies: {
    id: 'cookies',
    title: 'Cookie & Browser Storage Policy',
    shortTitle: 'Cookie Policy',
    version: LEGAL_POLICY_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    subtitle:
      'Accurate disclosure of HTTP cookies, Firebase Auth session tokens, IndexedDB offline cache, and localStorage keys used by Habimora.',
    reviewNotice:
      'Habimora does not conflate browser localStorage or IndexedDB with HTTP cookies. Each storage mechanism and its exact purpose and consent rule is documented below.',
    sections: [
      {
        id: 'ck-1',
        heading: '1. Essential Storage & Session Technologies (Always Active)',
        paragraphs: [
          'These mechanisms are strictly necessary for authentication, security, offline reliability, and recording your consent choices:',
        ],
        bullets: [
          'Third-Party Authentication Cookies & Tokens (Google / Apple / Firebase Auth): During Google or Apple Sign-In popups, Google (accounts.google.com) and Apple (appleid.apple.com) may set essential authentication cookies under their own domains. Firebase Auth stores your active sign-in session in browser IndexedDB/Web Storage so you stay signed in across refreshes.',
          'Firestore Offline Persistence (IndexedDB): Stores cached Firestore documents locally inside your browser so your habits and health logs continue working offline and sync when reconnected.',
          'Offline Sync Queue & Consent State (localStorage): Keys scoped by user ID (habimora_<uid>_sync_queue, feature/health/wellness sync queues) and habimora_cookie_consent store pending offline edits and your cookie choice. Essential mechanisms remain active even if optional cookies/analytics are rejected.',
        ],
      },
      {
        id: 'ck-2',
        heading: '2. Preference Storage (localStorage)',
        paragraphs: [
          'When enabled, preference storage preserves non-sensitive ergonomics such as theme selection (habimora-theme), active tab/date range preferences, and non-sensitive unfinished drafts (e.g. journal reflection drafts or habit creation drafts, scoped strictly per signed-in user ID and cleared on sign-out).',
          'Sensitive medication names, dosages, instructions, and passwords are NEVER saved in unencrypted draft storage.',
        ],
      },
      {
        id: 'ck-3',
        heading: '3. Optional Analytics Storage & Tracking (Consent Required)',
        paragraphs: [
          'Habimora uses zero advertising cookies and zero third-party ad networks.',
          'Optional privacy-safe product analytics (recording pseudonymous usage counts, onboarding drop-off steps, and error rates—never journals or health secrets) does NOT initialize, store analytics identifiers, or transmit events unless you explicitly click "Accept all" or enable "Product Analytics" inside Cookie Preferences.',
        ],
      },
      {
        id: 'ck-4',
        heading: '4. Duration, Managing & Withdrawing Consent',
        paragraphs: [
          'Authentication session tokens persist until you sign out or revoke access. Offline caches and user-scoped drafts remain on your device until cleared on sign-out or account deletion. Cookie consent records remain until you change them or clear site data.',
          'You can accept, reject optional analytics, or customize preferences anytime via the Cookie Preferences button on the welcome screen or inside Settings -> Legal & Privacy.',
        ],
      },
    ],
  },
};
