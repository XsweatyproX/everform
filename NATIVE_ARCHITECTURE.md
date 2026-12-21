# Everform Native Architecture — Lock-Screen Widgets & Health Sensors

Everform currently ships as a **React 19 + Vite + Express PWA**. Web browsers and PWAs **cannot** create genuine OS lock-screen widgets or read Apple HealthKit / Android Health Connect directly. This document defines the exact shared contract implemented in the web codebase and the native wrapper architecture required when shipping iOS/Android builds via **Expo (React Native)** or **Capacitor**.

## 1. What Works Today (PWA / Web)

- **Shared Snapshot Contract:** `buildWidgetSnapshot()` in `src/core/wellness.ts` generates a live, strictly privacy-safe JSON payload (`EverformWidgetSnapshot`) persisted under `everform_widget_snapshot` (and updated in memory whenever habits, water, steps, sleep, or health reminders change).
- **Live Widget Previews:** The Unified Notification & Widget sheet renders live previews of all 6 widgets (`Daily Progress`, `Today's Habits`, `Water`, `Steps`, `Medication (private)`, `Sleep`) driven strictly by genuine user data.
- **Privacy Guarantee:** `snapshot.medication` **never** contains medication names, dosages, or clinical notes — only status (`due` / `upcoming` / `done` / `none`), pending count, and next local time label.
- **Activity Sensor Adapter:** `src/services/activityBridge.ts` checks real browser/device availability honestly, handles permission/unavailable states gracefully, and prevents double-counting overlapping step imports via `mergeStepReading()`. In standard web browsers, manual step logging is clearly labelled as `manual`.

## 2. iOS Implementation (WidgetKit + App Intents + HealthKit)

1. **Wrapper:** Build the native shell with **Capacitor** (fastest path reusing this React build) or **Expo Prebuild** (reusing `src/core/*` verbatim).
2. **App Group Storage:** Configure an App Group (e.g. `group.com.everform.app`). Whenever `WellnessContext` updates `EverformWidgetSnapshot`, write the JSON to `UserDefaults(suiteName: "group.com.everform.app")`, key `everform_widget_snapshot`, then call `WidgetCenter.shared.reloadAllTimelines()`.
3. **Widget Extensions (`WidgetKit`):**
   - `DailyProgressWidget` (`.accessoryCircular`, `.accessoryRectangular`, `.systemSmall`)
   - `TodaysHabitsWidget` (`.systemMedium` — next 3–4 habits + deep link `everform://today?habit=<id>`)
   - `WaterWidget` (`.systemSmall` + interactive `LogWaterIntent` App Intent on iOS 17+ to log +250 ml without opening the app)
   - `StepsWidget` (`.accessoryInline`, `.systemSmall`)
   - `MedicationWidget` (`.accessoryRectangular`, `.systemSmall` — generic `"Medication due · 08:00"` lock-screen copy only; opens `everform://health?tab=meds`)
   - `SleepWidget` (`.accessoryCircular`, `.systemSmall` — target bedtime & wind-down status)
4. **Apple HealthKit (`HKHealthStore`):**
   - Request read-only authorization for `HKQuantityTypeIdentifier.stepCount` and `HKCategoryTypeIdentifier.sleepAnalysis`.
   - Query `HKStatisticsCollectionQuery` grouped by calendar day in the user's local timezone.
   - Map into `StepLog` with `source: 'healthkit'` and `dedupeKey: "healthkit_<YYYY-MM-DD>"` so `mergeStepReading()` replaces manual entries instead of summing duplicates.

## 3. Android Implementation (App Widgets + Health Connect)

1. **Shared Data Store:** Write `EverformWidgetSnapshot` JSON into encrypted `SharedPreferences` (or Jetpack DataStore) and trigger `AppWidgetManager.ACTION_APPWIDGET_UPDATE`.
2. **Jetpack Glance App Widgets:**
   - Implement matching widgets for `Daily Progress`, `Today's Habits`, `Water` (with quick `+250 ml` `ActionCallback`), `Steps`, `Medication` (privacy-safe lock-screen text), and `Sleep`.
3. **Android Health Connect:**
   - Request `android.permission.health.READ_STEPS` and `android.permission.health.READ_SLEEP`.
   - Aggregate daily step totals via `aggregateGroupByPeriod` with local `ZoneId`.
   - Map into `StepLog` with `source: 'health_connect'` and `dedupeKey: "health_connect_<YYYY-MM-DD>"`.
4. **Native Alarms:** Replace the PWA Service Worker timer with `expo-notifications` / `AlarmManager` + `UNUserNotificationCenter` driven directly by `getNativeNotificationSchedules()` in `src/core/health.ts`.

## 4. Required Security Rules for Native

- Never serialize `HealthItem.name`, `dosage`, `instructions`, `notes`, or the Web Crypto vault key into App Groups, `SharedPreferences`, widgets, or push payloads.
- Always honor the user's `quietHoursStart`–`quietHoursEnd` and per-category toggles (`NotificationCategoryPrefs`) before scheduling native local triggers.
