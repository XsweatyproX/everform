# Habimora — Phase 1 (Web / PWA + Portable Core)

**Tagline:** Build better, every day.

This repository implements **Habimora Phase 1** as a mobile-first Progressive Web App backed by **Firebase Firestore + Authentication** and a server-side **Express + Gemini AI** backend, while isolating 100% of business logic so it can be reused directly inside a future **React Native / Expo** iOS and Android app.

## Architecture & Portability

```
src/
├── core/         # 100% PORTABLE (zero React, DOM, or browser imports)
│   ├── types.ts        # Canonical models (Habit, HabitEntry, UserProfile, SyncOperation, AI types)
│   ├── dates.ts        # Timezone-safe YYYY-MM-DD math & DST-safe arithmetic
│   ├── scheduling.ts   # Daily, specific days, times/week, interval, one-time, pause rules
│   ├── streaks.ts      # Daily & weekly streak engine, rest days, protection, milestones
│   ├── analytics.ts    # Deterministic stats, heatmaps, category breakdown, AI context builder
│   ├── validation.ts   # Blueprint-synced payload validation constants & sanitizers
│   ├── templates.ts    # Curated starter habits & onboarding goal mappings
│   ├── sync.ts         # Idempotent offline sync queue with coalescing & retries
│   ├── ai.ts           # AI review/chat contracts, approval helper, factual local fallback
│   ├── storage.ts      # Abstract KeyValueStorage & DataRepository interfaces
│   └── __tests__/      # 15 Vitest unit tests covering scheduling, streaks, and sync
├── services/     # PLATFORM ADAPTERS (swap when porting to React Native / Expo)
│   ├── firebase.ts     # Web Firebase Auth + Firestore with offline IndexedDB persistence
│   ├── firestoreRepo.ts# Firestore DataRepository implementation
│   ├── webStorage.ts   # localStorage adapter (swap AsyncStorage / MMKV on mobile)
│   └── aiClient.ts     # Calls /api/ai/* (point to hosted backend URL on mobile)
├── components/   # Web UI design system (rebuild with RN / Reanimated / Gesture Handler)
├── screens/      # Today, Plan, AI Coach, Groups, Insights, Onboarding, Settings
└── context/      # ThemeContext & AppContext
server.ts         # Express server serving Vite + /api/ai/review & /api/ai/chat (Gemini Interactions API)
firestore.rules   # Strict per-user Zero-Trust Firestore security rules (linted + deployed)
```

### Reusable directly in React Native / Expo
- All of `src/core/` (types, date helpers, scheduling, streak engine, analytics, validation, templates, sync queue, AI contracts, interfaces).
- `server.ts` `/api/ai/*` contract (or port to Edge Functions / Cloud Run).
- `firestore.rules` & `firebase-blueprint.json`.

### Rebuilt for native iOS & Android
- `src/components/*` & `src/screens/*` using React Native, Expo Router, Reanimated, Gesture Handler, and `SafeAreaView`.
- `src/services/webStorage.ts` → `AsyncStorage` / `react-native-mmkv` + `expo-secure-store`.
- Local notifications via `expo-notifications`, native haptics via `expo-haptics`.
- Sign in with Apple + native Google Sign-In + Email/Password (enable providers in Firebase Console).
- Native subscriptions via RevenueCat (`Habimora Free` / `Habimora Pro`).

## Running locally
1. `npm install`
2. Configure `.env` with `GEMINI_API_KEY` (optional for AI Coach routes).
3. `npm run dev` (starts Express + Vite on port `3000`).
4. `npm test` (runs portable core Vitest suite).
5. `npx eslint firestore.rules` (verifies Firestore security rules).
