import type { LocalizedEntry } from './i18n_extra_components';

/**
 * Final complete 6-language copy for all remaining JSX text and attribute literals across:
 * JournalView, GoalsView, RoutinesView, SpacesView, GroupsScreen, AICoachScreen,
 * UsernameAuthForm, TodayScreen, ActivityScreen, AdminDashboardSheet, InsightsScreen, SettingsScreen.
 */
export const FINAL_EXTRA_COPY = {
  // JournalView
  'f.journalWritePlaceholder': { English: 'Write honestly. Only you can read this…', Español: 'Escribe con sinceridad. Solo tú puedes leerlo…', Français: 'Écrivez librement. Vous seul pouvez lire ceci…', Deutsch: 'Schreibe ehrlich. Nur du kannst das lesen…', Hausa: 'Rubuta gaskiya. Kai kaɗai za ka iya karanta wannan…', العربية: 'اكتب بصدق. أنت وحدك من يمكنه قراءة هذا…' },
  'f.journalDeleteTitle': { English: 'Delete journal entry?', Español: '¿Eliminar entrada del diario?', Français: 'Supprimer cette entrée ?', Deutsch: 'Tagebucheintrag löschen?', Hausa: 'Share rubutun diary?', العربية: 'حذف تدوينة اليوميات؟' },

  // GoalsView
  'f.goalTitlePlaceholder': { English: 'Goal title (e.g. Read 12 books)', Español: 'Título de la meta (ej. Leer 12 libros)', Français: 'Titre de l’objectif (ex. Lire 12 livres)', Deutsch: 'Zieltitel (z. B. 12 Bücher lesen)', Hausa: 'Taken manufa (mis. Karanta littattafai 12)', العربية: 'عنوان الهدف (مثلاً: قراءة 12 كتاباً)' },
  'f.goalUnitPlaceholder': { English: 'books, km, hrs', Español: 'libros, km, h', Français: 'livres, km, h', Deutsch: 'Bücher, km, Std.', Hausa: 'littattafai, km, awa', العربية: 'كتب، كم، ساعات' },
  'f.goalMilestonePlaceholder': { English: 'Add milestone…', Español: 'Añadir hito…', Français: 'Ajouter une étape…', Deutsch: 'Meilenstein hinzufügen…', Hausa: 'Ƙara mataki…', العربية: 'أضف مرحلة…' },
  'f.goalDeadlineOpt': { English: 'Deadline (optional)', Español: 'Fecha límite (opcional)', Français: 'Échéance (optionnel)', Deutsch: 'Frist (optional)', Hausa: 'Ranar ƙarshe (na zaɓi)', العربية: 'الموعد النهائي (اختياري)' },
  'f.goalLinkHabitsOpt': { English: 'Link habits (optional)', Español: 'Vincular hábitos (opcional)', Français: 'Lier des habitudes (optionnel)', Deutsch: 'Gewohnheiten verknüpfen (optional)', Hausa: 'Haɗa ɗabi’u (na zaɓi)', العربية: 'ربط العادات (اختياري)' },
  'f.goalDeleteTitle': { English: 'Delete goal?', Español: '¿Eliminar meta?', Français: 'Supprimer l’objectif ?', Deutsch: 'Ziel löschen?', Hausa: 'Share manufa?', العربية: 'حذف الهدف؟' },

  // RoutinesView
  'f.routineExitAria': { English: 'Exit guided routine', Español: 'Salir de la rutina guiada', Français: 'Quitter la routine guidée', Deutsch: 'Geführte Routine beenden', Hausa: 'Fita daga tsarin jagora', العربية: 'الخروج من الروتين الموجّه' },
  'f.routineSkipStepAria': { English: 'Skip step', Español: 'Saltar paso', Français: 'Passer l’étape', Deutsch: 'Schritt überspringen', Hausa: 'Tsallake mataki', العربية: 'تخطي الخطوة' },
  'f.routineDeleteTitle': { English: 'Delete routine?', Español: '¿Eliminar rutina?', Français: 'Supprimer la routine ?', Deutsch: 'Routine löschen?', Hausa: 'Share tsari?', العربية: 'حذف الروتين؟' },

  // SpacesView
  'f.spaceRemovePhotoAria': { English: 'Remove photo', Español: 'Quitar foto', Français: 'Retirer la photo', Deutsch: 'Foto entfernen', Hausa: 'Cire hoto', العربية: 'إزالة الصورة' },
  'f.spaceItemPlaceholder': { English: 'e.g. Passport', Español: 'ej. Pasaporte', Français: 'ex. Passeport', Deutsch: 'z. B. Reisepass', Hausa: 'mis. Fasfo', العربية: 'مثلاً: جواز السفر' },
  'f.spaceExactLocation': { English: 'Exact location', Español: 'Ubicación exacta', Français: 'Emplacement exact', Deutsch: 'Genauer Ort', Hausa: 'Ainihin wuri', العربية: 'المكان الدقيق' },
  'f.spaceLocPlaceholder': { English: 'e.g. Top desk drawer, inside blue folder', Español: 'ej. Cajón superior, carpeta azul', Français: 'ex. Tiroir du haut, dossier bleu', Deutsch: 'z. B. Oberste Schublade, blauer Ordner', Hausa: 'mis. Aljihun tebur na sama, cikin babban fayil shuɗi', العربية: 'مثلاً: الدرج العلوي داخل الملف الأزرق' },
  'f.spaceNotesOpt': { English: 'Notes (optional)', Español: 'Notas (opcional)', Français: 'Notes (optionnel)', Deutsch: 'Notizen (optional)', Hausa: 'Bayani (na zaɓi)', العربية: 'ملاحظات (اختياري)' },
  'f.spaceNotesPlaceholder': { English: 'Renewal date, spare key details, etc.', Español: 'Fecha de renovación, detalles de llave, etc.', Français: 'Date de renouvellement, clé de secours, etc.', Deutsch: 'Verlängerung, Ersatzschlüssel usw.', Hausa: 'Ranar sabuntawa, bayanin mabuɗi, da sauransu.', العربية: 'تاريخ التجديد، تفاصيل المفتاح الاحتياطي، إلخ.' },
  'f.spaceRemoveTitle': { English: 'Remove item?', Español: '¿Quitar elemento?', Français: 'Retirer l’élément ?', Deutsch: 'Element entfernen?', Hausa: 'Cire abu?', العربية: 'إزالة العنصر؟' },

  // GroupsScreen
  'f.sendMessageAria': { English: 'Send message', Español: 'Enviar mensaje', Français: 'Envoyer le message', Deutsch: 'Nachricht senden', Hausa: 'Aika saƙo', العربية: 'إرسال الرسالة' },
  'f.inviteCodePlaceholder': { English: 'Invite code', Español: 'Código de invitación', Français: 'Code d’invitation', Deutsch: 'Einladungscode', Hausa: 'Lambar gayyata', العربية: 'رمز الدعوة' },
  'f.newPrivateGroup': { English: 'New private group', Español: 'Nuevo grupo privado', Français: 'Nouveau groupe privé', Deutsch: 'Neue private Gruppe', Hausa: 'Sabon rukunin sirri', العربية: 'مجموعة خاصة جديدة' },
  'f.groupNamePlaceholder': { English: 'Group name (e.g. Morning readers)', Español: 'Nombre del grupo (ej. Lectores de mañana)', Français: 'Nom du groupe (ex. Lecteurs du matin)', Deutsch: 'Gruppenname (z. B. Morgenleser)', Hausa: 'Sunan rukuni (mis. Masu karatu da safe)', العربية: 'اسم المجموعة (مثلاً: قرّاء الصباح)' },
  'f.groupDescPlaceholder': { English: 'Description (optional)', Español: 'Descripción (opcional)', Français: 'Description (optionnel)', Deutsch: 'Beschreibung (optional)', Hausa: 'Bayani (na zaɓi)', العربية: 'الوصف (اختياري)' },
  'f.groupChallengePlaceholder': { English: 'Shared challenge name', Español: 'Nombre del reto compartido', Français: 'Nom du défi partagé', Deutsch: 'Name der gemeinsamen Challenge', Hausa: 'Sunan ƙalubalen tare', العربية: 'اسم التحدي المشترك' },
  'f.groupDeleteTitle': { English: 'Delete group?', Español: '¿Eliminar grupo?', Français: 'Supprimer le groupe ?', Deutsch: 'Gruppe löschen?', Hausa: 'Share rukuni?', العربية: 'حذف المجموعة؟' },
  'f.groupLeaveTitle': { English: 'Leave group?', Español: '¿Salir del grupo?', Français: 'Quitter le groupe ?', Deutsch: 'Gruppe verlassen?', Hausa: 'Bar rukuni?', العربية: 'مغادرة المجموعة؟' },

  // AICoachScreen
  'f.aiNextFocus': { English: 'Next focus', Español: 'Próximo enfoque', Français: 'Prochain objectif', Deutsch: 'Nächster Fokus', Hausa: 'Maida hankali na gaba', العربية: 'التركيز التالي' },
  'f.aiAskCoach': { English: 'Ask your coach', Español: 'Pregunta a tu coach', Français: 'Demandez à votre coach', Deutsch: 'Frag deinen Coach', Hausa: 'Tambayi mai horarwarka', العربية: 'اسأل مدربك' },
  'f.aiHistoryAria': { English: 'Conversation history', Español: 'Historial de conversaciones', Français: 'Historique des conversations', Deutsch: 'Gesprächsverlauf', Hausa: 'Tarihin tattaunawa', العربية: 'سجل المحادثات' },
  'f.aiNewChatAria': { English: 'Start new conversation', Español: 'Iniciar nueva conversación', Français: 'Nouvelle conversation', Deutsch: 'Neues Gespräch starten', Hausa: 'Fara sabuwar tattaunawa', العربية: 'بدء محادثة جديدة' },
  'f.aiAskPlaceholder': { English: 'Ask about your habits or streaks…', Español: 'Pregunta sobre tus hábitos o rachas…', Français: 'Posez une question sur vos habitudes…', Deutsch: 'Frage zu deinen Gewohnheiten oder Serien…', Hausa: 'Yi tambaya game da ɗabi’unka…', العربية: 'اسأل عن عاداتك أو سلاسل التقدم…' },
  'f.aiClearTitle': { English: 'Clear all AI Coach chats?', Español: '¿Borrar todos los chats del Coach IA?', Français: 'Effacer toutes les discussions ?', Deutsch: 'Alle KI-Coach-Chats löschen?', Hausa: 'Share duk hirar AI Coach?', العربية: 'مسح جميع محادثات المدرب الذكي؟' },

  // UsernameAuthForm
  'f.authRecoveryKeyLabel': { English: 'Account Recovery Key', Español: 'Clave de recuperación de cuenta', Français: 'Clé de récupération du compte', Deutsch: 'Konto-Wiederherstellungsschlüssel', Hausa: 'Maɓallin dawo da asusu', العربية: 'مفتاح استرداد الحساب' },
  'f.authRecoveryKeyShort': { English: 'Recovery Key', Español: 'Clave de recuperación', Français: 'Clé de récupération', Deutsch: 'Wiederherstellungsschlüssel', Hausa: 'Maɓallin dawowa', العربية: 'مفتاح الاسترداد' },
  'f.authUserExample': { English: 'e.g. aliyu123', Español: 'ej. usuario123', Français: 'ex. utilisateur123', Deutsch: 'z. B. benutzer123', Hausa: 'mis. aliyu123', العربية: 'مثلاً: user123' },
  'f.authPassMin8': { English: 'At least 8 characters', Español: 'Al menos 8 caracteres', Français: 'Au moins 8 caractères', Deutsch: 'Mindestens 8 Zeichen', Hausa: 'Akalla haruffa 8', العربية: '8 أحرف على الأقل' },
  'f.authReenterPass': { English: 'Re-enter password', Español: 'Vuelve a escribir la contraseña', Français: 'Ressaisir le mot de passe', Deutsch: 'Passwort erneut eingeben', Hausa: 'Sake shigar da kalmar sirri', العربية: 'أعد إدخال كلمة المرور' },
  'f.authYourUsername': { English: 'your username', Español: 'tu usuario', Français: 'votre identifiant', Deutsch: 'dein Benutzername', Hausa: 'sunan mai amfani', العربية: 'اسم المستخدم الخاص بك' },
  'f.authUsername': { English: 'Username', Español: 'Usuario', Français: 'Identifiant', Deutsch: 'Benutzername', Hausa: 'Sunan mai amfani', العربية: 'اسم المستخدم' },
  'f.authRecoveryPlaceholder': { English: 'HBM-XXXX-XXXX-XXXX', Español: 'HBM-XXXX-XXXX-XXXX', Français: 'HBM-XXXX-XXXX-XXXX', Deutsch: 'HBM-XXXX-XXXX-XXXX', Hausa: 'HBM-XXXX-XXXX-XXXX', العربية: 'HBM-XXXX-XXXX-XXXX' },
  'f.authNewPassMin8': { English: 'New password (min 8 characters)', Español: 'Nueva contraseña (mín. 8 caracteres)', Français: 'Nouveau mot de passe (min. 8 caractères)', Deutsch: 'Neues Passwort (mind. 8 Zeichen)', Hausa: 'Sabuwar kalmar sirri (akalla haruffa 8)', العربية: 'كلمة مرور جديدة (8 أحرف على الأقل)' },
  'f.authConfirmNewPass': { English: 'Confirm new password', Español: 'Confirmar nueva contraseña', Français: 'Confirmer le nouveau mot de passe', Deutsch: 'Neues Passwort bestätigen', Hausa: 'Tabbatar da sabuwar kalmar sirri', العربية: 'تأكيد كلمة المرور الجديدة' },

  // TodayScreen
  'f.nextDayAria': { English: 'Next day', Español: 'Día siguiente', Français: 'Jour suivant', Deutsch: 'Nächster Tag', Hausa: 'Rana ta gaba', العربية: 'اليوم التالي' },
  'f.dailyHabitsAria': { English: 'Daily habits', Español: 'Hábitos diarios', Français: 'Habitudes du jour', Deutsch: 'Tägliche Gewohnheiten', Hausa: 'Ɗabi’un yau da kullum', العربية: 'العادات اليومية' },
  'f.notifTitle': { English: 'Notifications & reminders', Español: 'Notificaciones y recordatorios', Français: 'Notifications et rappels', Deutsch: 'Hinweise & Erinnerungen', Hausa: 'Sanarwa da tunatarwa', العربية: 'الإشعارات والتذكيرات' },
  'f.exploreAllAria': { English: 'Explore all features', Español: 'Explorar todas las funciones', Français: 'Explorer tous les outils', Deutsch: 'Alle Funktionen entdecken', Hausa: 'Bincika duk fasalulluka', العربية: 'استكشاف جميع الميزات' },
  'f.exploreAllTitle': { English: 'Explore all Habimora tools', Español: 'Explorar todas las herramientas de Habimora', Français: 'Explorer tous les outils Habimora', Deutsch: 'Alle Habimora-Tools entdecken', Hausa: 'Bincika duk kayan aikin Habimora', العربية: 'استكشاف جميع أدوات Habimora' },
  'f.customizeWidgets': { English: 'Customize Home widgets', Español: 'Personalizar widgets de inicio', Français: 'Personnaliser les widgets', Deutsch: 'Start-Widgets anpassen', Hausa: 'Gyara widgets na shafin gida', العربية: 'تخصيص أدوات الرئيسية' },
  'f.addHabitAria': { English: 'Add habit', Español: 'Añadir hábito', Français: 'Ajouter une habitude', Deutsch: 'Gewohnheit hinzufügen', Hausa: 'Ƙara ɗabi’a', العربية: 'إضافة عادة' },
  'f.profileSettingsAria': { English: 'Profile and settings', Español: 'Perfil y ajustes', Français: 'Profil et paramètres', Deutsch: 'Profil & Einstellungen', Hausa: 'Bayanai da saituna', العربية: 'الملف والإعدادات' },
  'f.quickToolsAria': { English: 'Quick tools', Español: 'Herramientas rápidas', Français: 'Outils rapides', Deutsch: 'Schnellzugriff', Hausa: 'Kayan aiki masu sauri', العربية: 'أدوات سريعة' },
  'f.totalLogged': { English: 'Total logged', Español: 'Total registrado', Français: 'Total enregistré', Deutsch: 'Gesamt erfasst', Hausa: 'Jimlar da aka rubuta', العربية: 'إجمالي المسجّل' },
  'f.focusSessions': { English: 'Focus sessions', Español: 'Sesiones de enfoque', Français: 'Sessions focus', Deutsch: 'Fokussitzungen', Hausa: 'Zaman maida hankali', العربية: 'جلسات التركيز' },
  'f.exploreHabimora': { English: 'Explore Habimora', Español: 'Explorar Habimora', Français: 'Explorer Habimora', Deutsch: 'Habimora entdecken', Hausa: 'Bincika Habimora', العربية: 'استكشف Habimora' },
  'f.exploreSubtitle': { English: 'Jump directly to any tool across your habits, health, planning, and training', Español: 'Accede directamente a hábitos, salud, planificación y entreno', Français: 'Accédez à vos habitudes, santé, planning et entraînements', Deutsch: 'Springe direkt zu Gewohnheiten, Gesundheit, Planung & Training', Hausa: 'Wuce kai tsaye zuwa kowane kayan aiki na lafiya, tsari, da motsa jiki', العربية: 'انتقل مباشرة إلى أي أداة في العادات والصحة والتخطيط والتمارين' },
  'f.customizeHome': { English: 'Customize Home', Español: 'Personalizar inicio', Français: 'Personnaliser l’accueil', Deutsch: 'Startseite anpassen', Hausa: 'Gyara shafin gida', العربية: 'تخصيص الرئيسية' },
  'f.customizeHomeSub': { English: 'Show, hide, reorder, or compact widgets on your Home screen', Español: 'Muestra, oculta, ordena o compacta widgets en Inicio', Français: 'Affichez, masquez ou réorganisez les widgets', Deutsch: 'Widgets anzeigen, ausblenden oder sortieren', Hausa: 'Nuna, ɓoye ko tsara widgets na shafin gida', العربية: 'إظهار أو إخفاء أو ترتيب أدوات الصفحة الرئيسية' },
  'f.resetDefaultLayout': { English: 'Reset to default layout', Español: 'Restablecer diseño predeterminado', Français: 'Réinitialiser la disposition', Deutsch: 'Standard-Layout wiederherstellen', Hausa: 'Sake saita tsarin asali', العربية: 'إعادة تعيين التخطيط الافتراضي' },

  // ActivityScreen
  'f.plannerFlowGoals': { English: 'Planner, Daily Flow & Goals', Español: 'Agenda, flujo diario y metas', Français: 'Planning, flux et objectifs', Deutsch: 'Planer, Tagesablauf & Ziele', Hausa: 'Tsari, gudun rana da manufofi', العربية: 'المخطط والتدفق اليومي والأهداف' },
  'f.groupsCommunity': { English: 'Groups & Community', Español: 'Grupos y comunidad', Français: 'Groupes et communauté', Deutsch: 'Gruppen & Community', Hausa: 'Rukunoni da al’umma', العربية: 'المجموعات والمجتمع' },
  'f.gymWorkouts': { English: 'Gym & Workouts', Español: 'Gimnasio y entrenos', Français: 'Sport et entraînements', Deutsch: 'Gym & Training', Hausa: 'Motsa jiki da gyara jiki', العربية: 'النادي والتمارين' },
  'f.habitStats': { English: 'Habit Stats', Español: 'Estadísticas', Français: 'Statistiques', Deutsch: 'Statistiken', Hausa: 'Ƙididdigar ɗabi’u', العربية: 'إحصاءات العادات' },
  'f.yearlyRecap': { English: 'Yearly Recap', Español: 'Resumen anual', Français: 'Bilan annuel', Deutsch: 'Jahresrückblick', Hausa: 'Taƙaitaccen shekara', العربية: 'الملخص السنوي' },
  'f.muscleMap': { English: 'Muscle Map', Español: 'Mapa muscular', Français: 'Carte musculaire', Deutsch: 'Muskelkarte', Hausa: 'Taswirar tsoka', العربية: 'خريطة العضلات' },

  // AdminDashboardSheet
  'f.admCloseAria': { English: 'Close admin console', Español: 'Cerrar consola admin', Français: 'Fermer la console admin', Deutsch: 'Admin-Konsole schließen', Hausa: 'Rufe sashen admin', العربية: 'إغلاق لوحة الإدارة' },
  'f.admUserPlaceholder': { English: 'Enter admin username', Español: 'Usuario de administrador', Français: 'Identifiant administrateur', Deutsch: 'Admin-Benutzername', Hausa: 'Shigar da sunan admin', العربية: 'أدخل اسم مستخدم المشرف' },
  'f.admDauWau': { English: 'DAU / WAU', Español: 'DAU / WAU', Français: 'DAU / WAU', Deutsch: 'DAU / WAU', Hausa: 'DAU / WAU', العربية: 'DAU / WAU' },
  'f.admOnboardingFunnel': { English: 'Onboarding Funnel', Español: 'Embudo de inicio', Français: 'Parcours d’intégration', Deutsch: 'Onboarding-Trichter', Hausa: 'Hanyar farawa', العربية: 'مسار الإعداد الأولي' },
  'f.admPlatformStatus': { English: 'Platform Status', Español: 'Estado de la plataforma', Français: 'État de la plateforme', Deutsch: 'Plattformstatus', Hausa: 'Yanayin dandali', العربية: 'حالة المنصة' },
  'f.admFirestoreSdk': { English: 'Firestore Admin SDK', Español: 'Firestore Admin SDK', Français: 'Firestore Admin SDK', Deutsch: 'Firestore Admin SDK', Hausa: 'Firestore Admin SDK', العربية: 'Firestore Admin SDK' },
  'f.admLastRefresh': { English: 'Last refresh', Español: 'Última actualización', Français: 'Dernière actualisation', Deutsch: 'Letzte Aktualisierung', Hausa: 'Sabuntawa ta ƙarshe', العربية: 'آخر تحديث' },
  'f.admTopErrors': { English: 'Top Error Codes', Español: 'Principales códigos de error', Français: 'Principaux codes d’erreur', Deutsch: 'Häufigste Fehlercodes', Hausa: 'Manyan lambobin kuskure', العربية: 'أبرز رموز الأخطاء' },
  'f.admFeatureUsage': { English: 'Feature Usage Breakdown', Español: 'Uso por función', Français: 'Utilisation par fonction', Deutsch: 'Funktionsnutzung', Hausa: 'Amfani da fasalulluka', العربية: 'توزيع استخدام الميزات' },
  'f.admTimeSpent': { English: 'Time Spent by Feature', Español: 'Tiempo por función', Français: 'Temps par fonction', Deutsch: 'Zeit nach Funktion', Hausa: 'Lokacin da aka ɓata', العربية: 'الوقت المستغرق حسب الميزة' },
  'f.admActiveSessions': { English: 'Active & Recent Sessions (24h)', Español: 'Sesiones activas y recientes (24h)', Français: 'Sessions actives et récentes (24h)', Deutsch: 'Aktive & letzte Sitzungen (24h)', Hausa: 'Zama masu gudana (awanni 24)', العربية: 'الجلسات النشطة والأخيرة (24 ساعة)' },
  'f.admRegisteredAccounts': { English: 'Registered Username Accounts', Español: 'Cuentas con usuario registradas', Français: 'Comptes identifiants enregistrés', Deutsch: 'Registrierte Konten', Hausa: 'Asusun da aka yi rajista', العربية: 'الحسابات المسجلة باسم مستخدم' },
  'f.admRecentReviews': { English: 'Recent Ratings & Reviews', Español: 'Valoraciones y reseñas recientes', Français: 'Notes et avis récents', Deutsch: 'Neueste Bewertungen', Hausa: 'Ra’ayoyi da ƙima na kwanan nan', العربية: 'أحدث التقييمات والمراجعات' },
  'f.admDeleteReviewAria': { English: 'Delete review', Español: 'Eliminar reseña', Français: 'Supprimer l’avis', Deutsch: 'Bewertung löschen', Hausa: 'Share ra’ayi', العربية: 'حذف التقييم' },

  // InsightsScreen
  'f.insMuscleInvolvement': { English: 'Muscle Involvement', Español: 'Implicación muscular', Français: 'Sollicitation musculaire', Deutsch: 'Muskelbeteiligung', Hausa: 'Tsokokin da aka yi amfani da su', العربية: 'العضلات المستهدفة' },
  'f.insVolumeConsistency': { English: 'Volume & Consistency', Español: 'Volumen y constancia', Français: 'Volume et régularité', Deutsch: 'Volumen & Konstanz', Hausa: 'Nauyi da daidaito', العربية: 'الحجم والاستمرارية' },
  'f.insStartDateAria': { English: 'Start date', Español: 'Fecha inicial', Français: 'Date de début', Deutsch: 'Startdatum', Hausa: 'Ranar farawa', العربية: 'تاريخ البدء' },
  'f.insEndDateAria': { English: 'End date', Español: 'Fecha final', Français: 'Date de fin', Deutsch: 'Enddatum', Hausa: 'Ranar ƙarewa', العربية: 'تاريخ الانتهاء' },
  'f.insCurrentStreak': { English: 'Current streak', Español: 'Racha actual', Français: 'Série en cours', Deutsch: 'Aktuelle Serie', Hausa: 'Jeri na yanzu', العربية: 'السلسلة الحالية' },
  'f.insLongestStreak': { English: 'Longest streak', Español: 'Racha más larga', Français: 'Plus longue série', Deutsch: 'Längste Serie', Hausa: 'Mafi tsawon jeri', العربية: 'أطول سلسلة' },
  'f.insCompletionRhythm': { English: 'Completion rhythm', Español: 'Ritmo de cumplimiento', Français: 'Rythme de complétion', Deutsch: 'Erfüllungsrhythmus', Hausa: 'Yanayin cikawa', العربية: 'وتيرة الإنجاز' },
  'f.insHeatmap': { English: 'Activity heatmap', Español: 'Mapa de actividad', Français: 'Carte d’activité', Deutsch: 'Aktivitätskarte', Hausa: 'Taswirar aiki', العربية: 'خريطة النشاط' },
  'f.insLast16Weeks': { English: 'Last 16 weeks', Español: 'Últimas 16 semanas', Français: '16 dernières semaines', Deutsch: 'Letzte 16 Wochen', Hausa: 'Makonni 16 da suka gabata', العربية: 'آخر 16 أسبوعاً' },
  'f.insGoalsProgress': { English: 'Goals progress', Español: 'Progreso de metas', Français: 'Progression des objectifs', Deutsch: 'Zielfortschritt', Hausa: 'Ci gaban manufofi', العربية: 'تقدم الأهداف' },
  'f.insFocusTimer': { English: 'Focus timer', Español: 'Temporizador de enfoque', Français: 'Minuteur focus', Deutsch: 'Fokus-Timer', Hausa: 'Lokacin maida hankali', العربية: 'مؤقت التركيز' },
  'f.insMostConsistent': { English: 'Most consistent', Español: 'Más constante', Français: 'Plus régulier', Deutsch: 'Am konstantesten', Hausa: 'Mafi daidaito', العربية: 'الأكثر ثباتاً' },
  'f.insNeedsAttention': { English: 'Needs attention', Español: 'Requiere atención', Français: 'À surveiller', Deutsch: 'Braucht Aufmerksamkeit', Hausa: 'Yana buƙatar kulawa', العربية: 'يحتاج إلى اهتمام' },
  'f.insByCategory': { English: 'By category', Español: 'Por categoría', Français: 'Par catégorie', Deutsch: 'Nach Kategorie', Hausa: 'Ta rukuni', العربية: 'حسب الفئة' },
  'f.insPairReflection': { English: 'Pair stats with private reflection', Español: 'Combina estadísticas con reflexión privada', Français: 'Associez vos stats à une réflexion privée', Deutsch: 'Statistiken mit privater Reflexion verbinden', Hausa: 'Haɗa ƙididdiga da tunanin sirri', العربية: 'اربط إحصاءاتك بالتأمل الشخصي' },

  // SettingsScreen
  'f.setSignedInUser': { English: 'Signed-in username', Español: 'Usuario conectado', Français: 'Identifiant connecté', Deutsch: 'Angemeldeter Benutzer', Hausa: 'Sunan da aka shiga', العربية: 'اسم المستخدم المسجّل' },
  'f.setWeekStartsOn': { English: 'Week starts on', Español: 'La semana empieza el', Français: 'Début de semaine', Deutsch: 'Woche beginnt am', Hausa: 'Mako yana farawa', العربية: 'يبدأ الأسبوع في' },
  'f.setStreakProtections': { English: 'Streak protections remaining', Español: 'Protecciones de racha restantes', Français: 'Protections de série restantes', Deutsch: 'Verbleibende Serienschutz-Tage', Hausa: 'Kariyar jeri da suka rage', العربية: 'حمايات السلسلة المتبقية' },
  'f.setEnableConfetti': { English: 'Enable completion confetti', Español: 'Activar confeti al completar', Français: 'Activer les confettis', Deutsch: 'Konfetti bei Abschluss aktivieren', Hausa: 'Kunna confetti bayan cikawa', العربية: 'تفعيل الاحتفال عند الإنجاز' },
  'f.setConfettiIntensity': { English: 'Confetti Intensity', Español: 'Intensidad del confeti', Français: 'Intensité des confettis', Deutsch: 'Konfetti-Intensität', Hausa: 'Ƙarfin confetti', العربية: 'كثافة الاحتفال' },
  'f.setChimes': { English: 'Subtle celebration chimes', Español: 'Sonidos sutiles de celebración', Français: 'Sons discrets de célébration', Deutsch: 'Dezente Abschlussklänge', Hausa: 'Ƙarar murna mai taushi', العربية: 'نغمات احتفال هادئة' },
  'f.setWeightUnit': { English: 'Weight Unit', Español: 'Unidad de peso', Français: 'Unité de poids', Deutsch: 'Gewichtseinheit', Hausa: 'Ma’aunin nauyi', العربية: 'وحدة الوزن' },
  'f.setAskWorkout': { English: 'Ask after workout (keep separate by default)', Español: 'Preguntar tras entrenar (separado por defecto)', Français: 'Demander après la séance (séparé par défaut)', Deutsch: 'Nach dem Training fragen (standardmäßig getrennt)', Hausa: 'Tambaya bayan motsa jiki', العربية: 'اسأل بعد التمرين (منفصل افتراضياً)' },
  'f.setRemindersQuiet': { English: 'Reminders & quiet hours', Español: 'Recordatorios y horas de silencio', Français: 'Rappels et heures calmes', Deutsch: 'Erinnerungen & Ruhezeiten', Hausa: 'Tunatarwa da lokutan shiru', العربية: 'التذكيرات وساعات الهدوء' },
  'f.setWidgetsPreview': { English: 'Home screen widgets preview', Español: 'Vista previa de widgets', Français: 'Aperçu des widgets d’accueil', Deutsch: 'Widget-Vorschau Startseite', Hausa: 'Samfurin widgets na gida', العربية: 'معاينة أدوات الشاشة الرئيسية' },
  'f.setAllFree': { English: 'All features free', Español: 'Todas las funciones gratis', Français: 'Toutes les fonctions gratuites', Deutsch: 'Alle Funktionen kostenlos', Hausa: 'Duk fasalulluka kyauta ne', العربية: 'جميع الميزات مجانية' },
  'f.setDauWauMau': { English: 'DAU / WAU / MAU', Español: 'DAU / WAU / MAU', Français: 'DAU / WAU / MAU', Deutsch: 'DAU / WAU / MAU', Hausa: 'DAU / WAU / MAU', العربية: 'DAU / WAU / MAU' },
  'f.setOnbCompletion': { English: 'Onboarding completion', Español: 'Finalización de inicio', Français: 'Taux d’intégration', Deutsch: 'Onboarding-Abschluss', Hausa: 'Kammala farawa', العربية: 'إتمام الإعداد الأولي' },
  'f.setTotalEvents30d': { English: 'Total events (30d)', Español: 'Eventos totales (30d)', Français: 'Événements totaux (30j)', Deutsch: 'Ereignisse gesamt (30T)', Hausa: 'Jimlar abubuwa (kwanaki 30)', العربية: 'إجمالي الأحداث (30 يوماً)' },
  'f.setYourData': { English: 'Your Data', Español: 'Tus datos', Français: 'Vos données', Deutsch: 'Deine Daten', Hausa: 'Bayananka', العربية: 'بياناتك' },
  'f.setHelpFaq': { English: 'Help & FAQ', Español: 'Ayuda y preguntas frecuentes', Français: 'Aide et FAQ', Deutsch: 'Hilfe & FAQ', Hausa: 'Taimako da tambayoyi', العربية: 'المساعدة والأسئلة الشائعة' },
  'f.setCloseHelpAria': { English: 'Close help', Español: 'Cerrar ayuda', Français: 'Fermer l’aide', Deutsch: 'Hilfe schließen', Hausa: 'Rufe taimako', العربية: 'إغلاق المساعدة' },
  'f.setSignOutTitle': { English: 'Sign out of Habimora?', Español: '¿Cerrar sesión en Habimora?', Français: 'Se déconnecter de Habimora ?', Deutsch: 'Von Habimora abmelden?', Hausa: 'Fita daga Habimora?', العربية: 'تسجيل الخروج من Habimora؟' },
  'f.setDeleteAllTitle': { English: 'Delete all Habimora data?', Español: '¿Eliminar todos tus datos de Habimora?', Français: 'Supprimer toutes vos données Habimora ?', Deutsch: 'Alle Habimora-Daten löschen?', Hausa: 'Share duk bayanan Habimora?', العربية: 'حذف جميع بيانات Habimora؟' },
  'f.setPassPolicyPlaceholder': { English: 'Min 8 chars, include number or symbol', Español: 'Mín. 8 caracteres con número o símbolo', Français: 'Min. 8 car., chiffre ou symbole', Deutsch: 'Mind. 8 Zeichen, Zahl oder Symbol', Hausa: 'Akalla haruffa 8, lamba ko alama', العربية: '8 أحرف على الأقل مع رقم أو رمز' },
  'f.setNewUsernamePlaceholder': { English: 'new_username', Español: 'nuevo_usuario', Français: 'nouvel_identifiant', Deutsch: 'neuer_benutzer', Hausa: 'sabon_suna', العربية: 'اسم_مستخدم_جديد' },
  'f.setVerifyCurrPass': { English: 'Verify current password', Español: 'Verificar contraseña actual', Français: 'Vérifier le mot de passe actuel', Deutsch: 'Aktuelles Passwort bestätigen', Hausa: 'Tabbatar da kalmar sirri ta yanzu', العربية: 'تحقق من كلمة المرور الحالية' },
  'f.setCurrPass': { English: 'Current password', Español: 'Contraseña actual', Français: 'Mot de passe actuel', Deutsch: 'Aktuelles Passwort', Hausa: 'Kalmar sirri ta yanzu', العربية: 'كلمة المرور الحالية' },
  'f.setReenterNewPass': { English: 'Re-enter new password', Español: 'Vuelve a escribir la nueva contraseña', Français: 'Ressaisir le nouveau mot de passe', Deutsch: 'Neues Passwort erneut eingeben', Hausa: 'Sake shigar da sabuwar kalmar sirri', العربية: 'أعد إدخال كلمة المرور الجديدة' },
} as const satisfies Record<string, LocalizedEntry>;
