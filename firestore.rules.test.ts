/**
 * Firestore Security Rules Multi-Account Isolation Test Suite for Habimora.
 *
 * Run locally on a machine with Java 17+ and Firebase CLI installed:
 *   npm i -D @firebase/rules-unit-testing
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 *
 * Note: In this cloud workspace container, Java is not installed so the local
 * Firestore Emulator JVM cannot be started. Unauthenticated live denial checks
 * and ESLint static analysis (npx eslint firestore.rules) are executed directly.
 *
 * Covered collections (Account A vs Account B + unauthenticated):
 *  - users/{uid} (profile & shadow-field injection)
 *  - users/{uid}/journal
 *  - users/{uid}/spaces (including data-URI image allowlist)
 *  - users/{uid}/goals
 *  - users/{uid}/routines
 *  - users/{uid}/focusSessions
 *  - users/{uid}/subscription (canonical price & web_sandbox enforcement)
 *  - groups (no broad signed-in get, single-member create, invite-code proof join, no owner UID injection)
 *  - groups/{groupId}/messages (member-only read/create)
 *  - connectionRequests (sender/recipient only, no third-party read/update/delete)
 *  - groupInvites (no list enumeration, valid 6-10 char alphanumeric code only)
 *  - reports (write-only for clients)
 *  - users/{uid}/medications (strictly owner-only, encrypted-safe bounds)
 *  - users/{uid}/medicationLogs (strictly owner-only, deterministic slot IDs)
 *  - users/{uid}/healthAuditLogs (strictly owner-only, append-only: no update)
 *  - users/{uid}/waterLogs, stepLogs, sleepLogs, wellnessProfile
 *  - users/{uid}/workoutRoutines (strictly owner-only)
 *  - users/{uid}/customExercises (strictly owner-only, isCustom == true)
 *  - users/{uid}/workoutSessions (strictly owner-only, active clock & logs)
 *  - users/{uid}/workoutSchedules (strictly owner-only, YYYY-MM-DD schedule state)
 */

export const ISOLATION_TEST_MATRIX = [
  // Journal
  'unauth_get_journal_denied',
  'accountB_get_accountA_journal_denied',
  'accountB_list_accountA_journal_denied',
  'accountB_create_accountA_journal_denied',
  'accountB_update_accountA_journal_denied',
  'accountB_delete_accountA_journal_denied',
  // Spaces
  'unauth_get_spaces_denied',
  'accountB_get_accountA_spaces_denied',
  'accountB_list_accountA_spaces_denied',
  'accountB_write_accountA_spaces_denied',
  'accountA_spaces_svg_data_uri_denied',
  'accountA_spaces_valid_jpeg_data_uri_allowed',
  // Goals
  'accountB_get_accountA_goals_denied',
  'accountB_list_accountA_goals_denied',
  'accountB_write_accountA_goals_denied',
  // Routines
  'accountB_get_accountA_routines_denied',
  'accountB_list_accountA_routines_denied',
  'accountB_write_accountA_routines_denied',
  // Focus sessions
  'accountB_get_accountA_focusSessions_denied',
  'accountB_list_accountA_focusSessions_denied',
  'accountB_write_accountA_focusSessions_denied',
  // Subscriptions
  'accountB_get_accountA_subscription_denied',
  'accountA_subscription_price_tamper_denied',
  'accountA_subscription_provider_spoof_denied',
  'accountA_subscription_canonical_sandbox_allowed',
  // Groups & Invites
  'unauth_get_group_denied',
  'accountB_nonmember_get_group_denied',
  'accountB_nonmember_list_groups_denied',
  'accountA_create_group_with_foreign_uid_denied',
  'accountB_join_group_without_invite_proof_denied',
  'accountB_join_group_with_wrong_invite_code_denied',
  'accountB_join_group_with_valid_invite_proof_allowed',
  'accountA_owner_inject_foreign_uid_on_update_denied',
  'accountB_list_groupInvites_denied',
  'accountB_delete_accountA_group_denied',
  // Group Messages
  'accountB_nonmember_get_messages_denied',
  'accountB_nonmember_list_messages_denied',
  'accountB_nonmember_post_message_denied',
  // Connections
  'accountC_get_A_to_B_connection_denied',
  'accountC_update_A_to_B_connection_denied',
  'accountA_create_connection_spoofing_fromUserId_denied',
  'accountA_self_accept_own_outgoing_request_denied',
  // Reports
  'accountA_read_reports_denied',
  'accountA_list_reports_denied',
  'accountA_create_valid_report_allowed',
  // Health Medications & Supplements
  'unauth_get_medications_denied',
  'accountB_get_accountA_medications_denied',
  'accountB_list_accountA_medications_denied',
  'accountB_write_accountA_medications_denied',
  'accountA_medication_invalid_kind_denied',
  'accountA_medication_excess_reminder_times_denied',
  'accountA_medication_foreign_userId_denied',
  // Health Medication Logs
  'unauth_get_medicationLogs_denied',
  'accountB_get_accountA_medicationLogs_denied',
  'accountB_list_accountA_medicationLogs_denied',
  'accountB_write_accountA_medicationLogs_denied',
  'accountA_medicationLog_invalid_status_denied',
  // Health Audit Logs (append-only)
  'unauth_get_healthAuditLogs_denied',
  'accountB_get_accountA_healthAuditLogs_denied',
  'accountB_list_accountA_healthAuditLogs_denied',
  'accountA_update_healthAuditLog_denied',
  'accountA_delete_healthAuditLog_allowed_for_wipe',
  // Health Vault Settings
  'unauth_get_healthSettings_vault_denied',
  'accountB_get_accountA_healthSettings_vault_denied',
  'accountB_write_accountA_healthSettings_vault_denied',
  'accountA_get_non_vault_healthSetting_denied',
  // Wellness Profile, Water, Steps & Sleep
  'unauth_get_wellnessProfile_denied',
  'accountB_get_accountA_wellnessProfile_denied',
  'accountB_write_accountA_wellnessProfile_denied',
  'accountB_list_accountA_waterLogs_denied',
  'accountA_waterLog_excess_totalMl_denied',
  'accountB_list_accountA_stepLogs_denied',
  'accountA_stepLog_invalid_source_denied',
  'accountB_list_accountA_sleepLogs_denied',
  'accountA_sleepLog_invalid_duration_denied',
  // Gym & Workouts Ecosystem (Strictly Owner-Only)
  'unauth_get_workoutRoutines_denied',
  'accountB_get_accountA_workoutRoutines_denied',
  'accountB_list_accountA_workoutRoutines_denied',
  'accountB_write_accountA_workoutRoutines_denied',
  'accountA_workoutRoutine_invalid_collection_denied',
  'unauth_get_customExercises_denied',
  'accountB_get_accountA_customExercises_denied',
  'accountB_write_accountA_customExercises_denied',
  'accountA_customExercise_isCustom_false_denied',
  'unauth_get_workoutSessions_denied',
  'accountB_get_accountA_workoutSessions_denied',
  'accountB_list_accountA_workoutSessions_denied',
  'accountB_write_accountA_workoutSessions_denied',
  'accountA_workoutSession_foreign_userId_denied',
  'unauth_get_workoutSchedules_denied',
  'accountB_get_accountA_workoutSchedules_denied',
  'accountB_write_accountA_workoutSchedules_denied',
  'accountA_workoutSchedule_invalid_status_denied',
  'accountA_profile_update_workout_and_celebration_prefs_allowed',
] as const;
