/**
 * Habimora i18n dictionary & RTL helper.
 * Supports: English, Español, Français, Deutsch, Hausa, العربية (RTL).
 */

export type AppLanguage = 'English' | 'Español' | 'Français' | 'Deutsch' | 'Hausa' | 'العربية';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = [
  'English',
  'Español',
  'Français',
  'Deutsch',
  'Hausa',
  'العربية',
] as const;

export const LANG_STORAGE_KEY = 'hbm_lang';

const LANG_CODE_MAP: Record<AppLanguage, string> = {
  English: 'en',
  Español: 'es',
  Français: 'fr',
  Deutsch: 'de',
  Hausa: 'ha',
  العربية: 'ar',
};

export function normalizeAppLanguage(raw: unknown): AppLanguage {
  if (typeof raw === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(raw)) {
    return raw as AppLanguage;
  }
  return 'English';
}

export function isRtlLanguage(lang: AppLanguage): boolean {
  return lang === 'العربية';
}

export function getLangHtmlCode(lang: AppLanguage): string {
  return LANG_CODE_MAP[lang] ?? 'en';
}

export type TranslationKey =
  | 'nav.home'
  | 'nav.habits'
  | 'nav.plan'
  | 'nav.stats'
  | 'nav.profile'
  | 'hub.coach'
  | 'hub.health'
  | 'hub.gym'
  | 'hub.groups'
  | 'hub.templates'
  | 'hub.reminders'
  | 'action.add'
  | 'action.save'
  | 'action.cancel'
  | 'action.close'
  | 'action.retry'
  | 'action.search'
  | 'action.reschedule'
  | 'action.pauseGently'
  | 'action.smallerStep'
  | 'habits.title'
  | 'habits.active'
  | 'habits.paused'
  | 'habits.archived'
  | 'habits.emptyTitle'
  | 'habits.emptyDesc'
  | 'habits.recoveryTitle'
  | 'habits.recoverySubtitle'
  | 'plan.title'
  | 'plan.schedule'
  | 'plan.routines'
  | 'plan.goalsFocus'
  | 'plan.spaces'
  | 'plan.today'
  | 'plan.tomorrow'
  | 'plan.week'
  | 'plan.unfinishedTitle'
  | 'plan.moveToTomorrow'
  | 'stats.title'
  | 'stats.overview'
  | 'stats.wellness'
  | 'stats.fitness'
  | 'stats.achievements'
  | 'stats.waterTrend'
  | 'stats.stepsTrend'
  | 'stats.sleepTrend'
  | 'stats.noDataYet'
  | 'profile.title'
  | 'coach.title'
  | 'coach.history'
  | 'coach.newChat'
  | 'coach.clearAll'
  | 'templates.title'
  | 'templates.subtitle'
  | 'templates.all'
  | 'templates.habits'
  | 'templates.wellness'
  | 'templates.essentials'
  | 'templates.added'
  | 'onboarding.language';

const EN: Record<TranslationKey, string> = {
  'nav.home': 'Home',
  'nav.habits': 'Habits',
  'nav.plan': 'Plan',
  'nav.stats': 'Stats',
  'nav.profile': 'Profile',
  'hub.coach': 'AI Coach',
  'hub.health': 'Health',
  'hub.gym': 'Gym',
  'hub.groups': 'Groups',
  'hub.templates': 'Templates',
  'hub.reminders': 'Alerts',
  'action.add': 'Add',
  'action.save': 'Save',
  'action.cancel': 'Cancel',
  'action.close': 'Close',
  'action.retry': 'Retry',
  'action.search': 'Search',
  'action.reschedule': 'Move to tomorrow',
  'action.pauseGently': 'Pause gently',
  'action.smallerStep': 'Try smaller',
  'habits.title': 'Habits',
  'habits.active': 'Active',
  'habits.paused': 'Paused',
  'habits.archived': 'Archived',
  'habits.emptyTitle': 'No habits here yet',
  'habits.emptyDesc': 'Start with one small daily action or pick from the shared template library.',
  'habits.recoveryTitle': 'Gentle recovery check-in',
  'habits.recoverySubtitle': 'Life gets busy. Pick an easier restart instead of giving up.',
  'plan.title': 'Plan',
  'plan.schedule': 'Schedule',
  'plan.routines': 'Routines',
  'plan.goalsFocus': 'Goals & Focus',
  'plan.spaces': 'Spaces',
  'plan.today': 'Today',
  'plan.tomorrow': 'Tomorrow',
  'plan.week': 'This week',
  'plan.unfinishedTitle': 'Unfinished from earlier',
  'plan.moveToTomorrow': 'Tomorrow',
  'stats.title': 'Stats',
  'stats.overview': 'Overview',
  'stats.wellness': 'Wellness',
  'stats.fitness': 'Fitness',
  'stats.achievements': 'Milestones',
  'stats.waterTrend': 'Water trend',
  'stats.stepsTrend': 'Steps trend',
  'stats.sleepTrend': 'Sleep trend',
  'stats.noDataYet': 'Log a few days to see your trend chart here.',
  'profile.title': 'Profile',
  'coach.title': 'Habimora AI',
  'coach.history': 'History',
  'coach.newChat': 'New chat',
  'coach.clearAll': 'Clear all',
  'templates.title': 'Template Library',
  'templates.subtitle': 'Habits, wellness presets, and everyday essentials in one place.',
  'templates.all': 'All',
  'templates.habits': 'Habits',
  'templates.wellness': 'Wellness',
  'templates.essentials': 'Essentials',
  'templates.added': 'Added',
  'onboarding.language': 'Language',
};

const TRANSLATIONS: Record<AppLanguage, Partial<Record<TranslationKey, string>>> = {
  English: EN,
  Español: {
    'nav.home': 'Inicio',
    'nav.habits': 'Hábitos',
    'nav.plan': 'Plan',
    'nav.stats': 'Estadísticas',
    'nav.profile': 'Perfil',
    'hub.coach': 'Coach IA',
    'hub.health': 'Salud',
    'hub.gym': 'Gimnasio',
    'hub.groups': 'Grupos',
    'hub.templates': 'Plantillas',
    'hub.reminders': 'Alertas',
    'action.add': 'Añadir',
    'action.save': 'Guardar',
    'action.cancel': 'Cancelar',
    'action.close': 'Cerrar',
    'action.retry': 'Reintentar',
    'action.search': 'Buscar',
    'action.reschedule': 'Pasar a mañana',
    'action.pauseGently': 'Pausar',
    'action.smallerStep': 'Más pequeño',
    'habits.title': 'Hábitos',
    'habits.active': 'Activos',
    'habits.paused': 'Pausados',
    'habits.archived': 'Archivados',
    'habits.emptyTitle': 'Aún no hay hábitos aquí',
    'habits.emptyDesc': 'Empieza con un hábito pequeño o elige una plantilla.',
    'habits.recoveryTitle': 'Reinicio amable',
    'habits.recoverySubtitle': 'La vida se complica. Elige una versión más fácil para volver.',
    'plan.title': 'Plan',
    'plan.schedule': 'Agenda',
    'plan.routines': 'Rutinas',
    'plan.goalsFocus': 'Metas y Enfoque',
    'plan.spaces': 'Espacios',
    'plan.today': 'Hoy',
    'plan.tomorrow': 'Mañana',
    'plan.week': 'Esta semana',
    'plan.unfinishedTitle': 'Pendientes anteriores',
    'plan.moveToTomorrow': 'Mañana',
    'stats.title': 'Estadísticas',
    'stats.overview': 'Resumen',
    'stats.wellness': 'Bienestar',
    'stats.fitness': 'Fitness',
    'stats.achievements': 'Logros',
    'stats.waterTrend': 'Tendencia de agua',
    'stats.stepsTrend': 'Tendencia de pasos',
    'stats.sleepTrend': 'Tendencia de sueño',
    'stats.noDataYet': 'Registra algunos días para ver tu gráfico.',
    'profile.title': 'Perfil',
    'coach.title': 'Habimora IA',
    'coach.history': 'Historial',
    'coach.newChat': 'Nuevo chat',
    'coach.clearAll': 'Borrar todo',
    'templates.title': 'Biblioteca de plantillas',
    'templates.subtitle': 'Hábitos, bienestar y esenciales diarios en un solo lugar.',
    'templates.all': 'Todo',
    'templates.habits': 'Hábitos',
    'templates.wellness': 'Bienestar',
    'templates.essentials': 'Esenciales',
    'templates.added': 'Añadido',
    'onboarding.language': 'Idioma',
  },
  Français: {
    'nav.home': 'Accueil',
    'nav.habits': 'Habitudes',
    'nav.plan': 'Plan',
    'nav.stats': 'Stats',
    'nav.profile': 'Profil',
    'hub.coach': 'Coach IA',
    'hub.health': 'Santé',
    'hub.gym': 'Sport',
    'hub.groups': 'Groupes',
    'hub.templates': 'Modèles',
    'hub.reminders': 'Alertes',
    'action.add': 'Ajouter',
    'action.save': 'Enregistrer',
    'action.cancel': 'Annuler',
    'action.close': 'Fermer',
    'action.retry': 'Réessayer',
    'action.search': 'Rechercher',
    'action.reschedule': 'Demain',
    'action.pauseGently': 'Mettre en pause',
    'action.smallerStep': 'Plus petit',
    'habits.title': 'Habitudes',
    'habits.active': 'Actives',
    'habits.paused': 'En pause',
    'habits.archived': 'Archivées',
    'habits.emptyTitle': 'Aucune habitude ici',
    'habits.emptyDesc': 'Commencez par une petite action ou choisissez un modèle.',
    'habits.recoveryTitle': 'Reprise en douceur',
    'habits.recoverySubtitle': 'Reprenez facilement avec un objectif plus léger.',
    'plan.title': 'Plan',
    'plan.schedule': 'Agenda',
    'plan.routines': 'Routines',
    'plan.goalsFocus': 'Objectifs',
    'plan.spaces': 'Espaces',
    'plan.today': "Aujourd'hui",
    'plan.tomorrow': 'Demain',
    'plan.week': 'Cette semaine',
    'plan.unfinishedTitle': 'À rattraper',
    'plan.moveToTomorrow': 'Demain',
    'stats.title': 'Stats',
    'stats.overview': 'Aperçu',
    'stats.wellness': 'Bien-être',
    'stats.fitness': 'Fitness',
    'stats.achievements': 'Jalons',
    'stats.waterTrend': 'Hydratation',
    'stats.stepsTrend': 'Pas',
    'stats.sleepTrend': 'Sommeil',
    'stats.noDataYet': 'Ajoutez quelques jours pour voir votre courbe.',
    'profile.title': 'Profil',
    'coach.title': 'Habimora IA',
    'coach.history': 'Historique',
    'coach.newChat': 'Nouveau',
    'coach.clearAll': 'Tout effacer',
    'templates.title': 'Bibliothèque de modèles',
    'templates.subtitle': 'Habitudes, bien-être et essentiels réunis ici.',
    'templates.all': 'Tout',
    'templates.habits': 'Habitudes',
    'templates.wellness': 'Bien-être',
    'templates.essentials': 'Essentiels',
    'templates.added': 'Ajouté',
    'onboarding.language': 'Langue',
  },
  Deutsch: {
    'nav.home': 'Start',
    'nav.habits': 'Gewohnheiten',
    'nav.plan': 'Plan',
    'nav.stats': 'Statistik',
    'nav.profile': 'Profil',
    'hub.coach': 'KI-Coach',
    'hub.health': 'Gesundheit',
    'hub.gym': 'Training',
    'hub.groups': 'Gruppen',
    'hub.templates': 'Vorlagen',
    'hub.reminders': 'Erinnerungen',
    'action.add': 'Hinzufügen',
    'action.save': 'Speichern',
    'action.cancel': 'Abbrechen',
    'action.close': 'Schließen',
    'action.retry': 'Erneut',
    'action.search': 'Suchen',
    'action.reschedule': 'Auf morgen',
    'action.pauseGently': 'Pausieren',
    'action.smallerStep': 'Kleiner starten',
    'habits.title': 'Gewohnheiten',
    'habits.active': 'Aktiv',
    'habits.paused': 'Pausiert',
    'habits.archived': 'Archiviert',
    'habits.emptyTitle': 'Noch keine Gewohnheiten',
    'habits.emptyDesc': 'Starte klein oder wähle eine Vorlage aus der Bibliothek.',
    'habits.recoveryTitle': 'Sanfter Wiedereinstieg',
    'habits.recoverySubtitle': 'Wähle eine leichtere Version statt aufzugeben.',
    'plan.title': 'Plan',
    'plan.schedule': 'Zeitplan',
    'plan.routines': 'Routinen',
    'plan.goalsFocus': 'Ziele & Fokus',
    'plan.spaces': 'Bereiche',
    'plan.today': 'Heute',
    'plan.tomorrow': 'Morgen',
    'plan.week': 'Diese Woche',
    'plan.unfinishedTitle': 'Offen von vorher',
    'plan.moveToTomorrow': 'Morgen',
    'stats.title': 'Statistik',
    'stats.overview': 'Übersicht',
    'stats.wellness': 'Wellness',
    'stats.fitness': 'Fitness',
    'stats.achievements': 'Meilensteine',
    'stats.waterTrend': 'Wassertrend',
    'stats.stepsTrend': 'Schritte',
    'stats.sleepTrend': 'Schlaf',
    'stats.noDataYet': 'Erfasse einige Tage, um den Verlauf zu sehen.',
    'profile.title': 'Profil',
    'coach.title': 'Habimora KI',
    'coach.history': 'Verlauf',
    'coach.newChat': 'Neu',
    'coach.clearAll': 'Alle löschen',
    'templates.title': 'Vorlagenbibliothek',
    'templates.subtitle': 'Gewohnheiten, Wellness & Basics an einem Ort.',
    'templates.all': 'Alle',
    'templates.habits': 'Gewohnheiten',
    'templates.wellness': 'Wellness',
    'templates.essentials': 'Basics',
    'templates.added': 'Hinzugefügt',
    'onboarding.language': 'Sprache',
  },
  Hausa: {
    'nav.home': 'Gida',
    'nav.habits': 'Halaye',
    'nav.plan': 'Tsari',
    'nav.stats': 'Ƙididdiga',
    'nav.profile': 'Bayani',
    'hub.coach': 'Mai ba da shawara',
    'hub.health': 'Lafiya',
    'hub.gym': 'Motsa jiki',
    'hub.groups': 'Ƙungiyoyi',
    'hub.templates': 'Samfura',
    'hub.reminders': 'Tunatarwa',
    'action.add': 'Ƙara',
    'action.save': 'Ajiye',
    'action.cancel': 'Soke',
    'action.close': 'Rufe',
    'action.retry': 'Sake gwadawa',
    'action.search': 'Nema',
    'action.reschedule': 'Mai zuwa gobe',
    'action.pauseGently': 'Dakata',
    'action.smallerStep': 'Fara ƙarami',
    'habits.title': 'Halaye',
    'habits.active': 'Masu aiki',
    'habits.paused': 'An dakatar',
    'habits.archived': 'Ajiyayyu',
    'habits.emptyTitle': 'Babu halaye a nan tukuna',
    'habits.emptyDesc': 'Fara da ƙaramin aiki ko zaɓi daga samfura.',
    'habits.recoveryTitle': 'Dawowa cikin sauƙi',
    'habits.recoverySubtitle': 'Rayuwa na da yawa. Zaɓi ƙaramin mataki don ci gaba.',
    'plan.title': 'Tsari',
    'plan.schedule': 'Jadawali',
    'plan.routines': 'Ayyukan yau',
    'plan.goalsFocus': 'Burika',
    'plan.spaces': 'Wuraren ajiya',
    'plan.today': 'Yau',
    'plan.tomorrow': 'Gobe',
    'plan.week': 'Wannan mako',
    'plan.unfinishedTitle': 'Waɗanda ba a gama ba',
    'plan.moveToTomorrow': 'Gobe',
    'stats.title': 'Ƙididdiga',
    'stats.overview': 'Taƙaitawa',
    'stats.wellness': 'Lafiya',
    'stats.fitness': 'Jiki',
    'stats.achievements': 'Nasarori',
    'stats.waterTrend': 'Shan ruwa',
    'stats.stepsTrend': 'Tafiya',
    'stats.sleepTrend': 'Barci',
    'stats.noDataYet': 'Yi rajista kwanaki kaɗan don ganin jadawali.',
    'profile.title': 'Bayani',
    'coach.title': 'Habimora AI',
    'coach.history': 'Tarihi',
    'coach.newChat': 'Sabon zance',
    'coach.clearAll': 'Share duka',
    'templates.title': 'Samfura',
    'templates.subtitle': 'Halaye, lafiya da abubuwan yau da kullun a wuri ɗaya.',
    'templates.all': 'Duka',
    'templates.habits': 'Halaye',
    'templates.wellness': 'Lafiya',
    'templates.essentials': 'Muhimmai',
    'templates.added': 'An ƙara',
    'onboarding.language': 'Harshe',
  },
  العربية: {
    'nav.home': 'الرئيسية',
    'nav.habits': 'العادات',
    'nav.plan': 'الخطة',
    'nav.stats': 'الإحصاءات',
    'nav.profile': 'حسابي',
    'hub.coach': 'المدرب الذكي',
    'hub.health': 'الصحة',
    'hub.gym': 'التمارين',
    'hub.groups': 'المجموعات',
    'hub.templates': 'القوالب',
    'hub.reminders': 'التنبيهات',
    'action.add': 'إضافة',
    'action.save': 'حفظ',
    'action.cancel': 'إلغاء',
    'action.close': 'إغلاق',
    'action.retry': 'إعادة المحاولة',
    'action.search': 'بحث',
    'action.reschedule': 'نقل للغد',
    'action.pauseGently': 'إيقاف مؤقت',
    'action.smallerStep': 'نسخة أسهل',
    'habits.title': 'العادات',
    'habits.active': 'نشطة',
    'habits.paused': 'متوقفة',
    'habits.archived': 'مؤرشفة',
    'habits.emptyTitle': 'لا توجد عادات هنا بعد',
    'habits.emptyDesc': 'ابدأ بخطوة صغيرة يومياً أو اختر من مكتبة القوالب.',
    'habits.recoveryTitle': 'عودة لطيفة للعادات',
    'habits.recoverySubtitle': 'الحياة تنشغل أحياناً. اختر خطوة أسهل بدلاً من التوقف.',
    'plan.title': 'الخطة',
    'plan.schedule': 'الجدول',
    'plan.routines': 'الروتين',
    'plan.goalsFocus': 'الأهداف والتركيز',
    'plan.spaces': 'مساحاتي',
    'plan.today': 'اليوم',
    'plan.tomorrow': 'غداً',
    'plan.week': 'هذا الأسبوع',
    'plan.unfinishedTitle': 'مهام لم تكتمل سابقاً',
    'plan.moveToTomorrow': 'للغد',
    'stats.title': 'الإحصاءات',
    'stats.overview': 'نظرة عامة',
    'stats.wellness': 'العافية',
    'stats.fitness': 'اللياقة',
    'stats.achievements': 'الإنجازات',
    'stats.waterTrend': 'معدل شرب الماء',
    'stats.stepsTrend': 'معدل الخطوات',
    'stats.sleepTrend': 'معدل النوم',
    'stats.noDataYet': 'سجّل بضعة أيام ليظهر الرسم البياني هنا.',
    'profile.title': 'حسابي',
    'coach.title': 'مدرب هابيمورا',
    'coach.history': 'السجل',
    'coach.newChat': 'محادثة جديدة',
    'coach.clearAll': 'مسح الكل',
    'templates.title': 'مكتبة القوالب',
    'templates.subtitle': 'العادات وإعدادات العافية والأساسيات اليومية في مكان واحد.',
    'templates.all': 'الكل',
    'templates.habits': 'العادات',
    'templates.wellness': 'العافية',
    'templates.essentials': 'الأساسيات',
    'templates.added': 'تمت الإضافة',
    'onboarding.language': 'اللغة',
  },
};

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return TRANSLATIONS[lang]?.[key] ?? EN[key] ?? key;
}
