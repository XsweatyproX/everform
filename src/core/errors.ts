/**
 * Normalized user-facing error translator.
 * Converts technical Firebase, HTTP, AI, and network errors into calm,
 * actionable guidance across all 6 supported Habimora languages
 * without exposing stack traces or server internals.
 */

import { isSupportedLanguage, LANG_STORAGE_KEY, type AppLanguage } from './i18n';

export type AppErrorContext =
  | 'auth'
  | 'sync'
  | 'load'
  | 'save'
  | 'ai'
  | 'group'
  | 'billing'
  | 'upload'
  | 'general';

export interface NormalizedAppError {
  title: string;
  message: string;
  nextAction: string;
  retryable: boolean;
  code: string;
}

type ErrorKey =
  | 'offline'
  | 'auth_canceled'
  | 'auth_popup_blocked'
  | 'auth_account_conflict'
  | 'auth_provider_disabled'
  | 'auth_expired'
  | 'deletion_locked'
  | 'permission_denied'
  | 'rate_limited'
  | 'payload_too_large'
  | 'service_unavailable_group'
  | 'service_unavailable'
  | 'billing_sandbox'
  | 'network_load'
  | 'network_save'
  | 'passthrough_save'
  | 'passthrough_load'
  | 'passthrough_ai'
  | 'passthrough_general'
  | 'passthrough_next'
  | 'unknown';

interface ErrorCopy {
  title: string;
  message: string;
  nextAction: string;
}

const ERR_EN: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'You appear to be offline',
    message: 'Your saved data is safe on this device, and pending changes stay queued until you reconnect.',
    nextAction: 'Reconnect to the internet and tap Retry or Sync.',
  },
  auth_canceled: {
    title: 'Sign-in was canceled',
    message: 'The sign-in window closed before completing authentication.',
    nextAction: 'Try signing in again when ready.',
  },
  auth_popup_blocked: {
    title: 'Pop-up was blocked',
    message: 'Your browser prevented the sign-in window from opening.',
    nextAction: 'Allow pop-ups for Habimora in browser settings and try again.',
  },
  auth_account_conflict: {
    title: 'Account already registered',
    message: 'This email is already linked with another sign-in provider.',
    nextAction: 'Sign in with your original provider (Google or Apple).',
  },
  auth_provider_disabled: {
    title: 'Sign-in method unavailable',
    message: 'This sign-in provider is not yet active for this environment.',
    nextAction: 'Use an available sign-in option such as Google Sign-In.',
  },
  auth_expired: {
    title: 'Session expired',
    message: 'Your authentication session expired or could not be verified.',
    nextAction: 'Sign out and sign back in to refresh your session.',
  },
  deletion_locked: {
    title: 'Account pending deletion',
    message: 'This account is locked while permanent deletion finishes across connected services.',
    nextAction: 'Retry account deletion from Account Settings or sign in with another account.',
  },
  permission_denied: {
    title: 'Access unavailable',
    message: 'Unable to complete this action with your current account permissions.',
    nextAction: 'Ensure your account email is verified and check your connection.',
  },
  rate_limited: {
    title: 'Too many requests',
    message: 'You reached the temporary request limit for this action.',
    nextAction: 'Wait about a minute before trying again.',
  },
  payload_too_large: {
    title: 'File or input is too large',
    message: 'The submitted image or data exceeds Habimora’s safe size limit.',
    nextAction: 'Choose a smaller image (JPEG, PNG, or WebP) or shorten your entry.',
  },
  service_unavailable_group: {
    title: 'Invite joining temporarily paused',
    message: 'Group invite redemption is paused in this environment until server credentials are configured.',
    nextAction: 'You can still create and manage your own private groups.',
  },
  service_unavailable: {
    title: 'Service temporarily unavailable',
    message: 'This optional backend service is not configured in this environment.',
    nextAction: 'Continue using local tracking features or try again later.',
  },
  billing_sandbox: {
    title: 'Live billing disabled in preview',
    message: 'Payment checkout is disabled in web sandbox mode so no card is charged.',
    nextAction: 'Use included features without any charge.',
  },
  network_load: {
    title: 'Connection hiccup',
    message: 'Something went wrong while loading this section. Your saved information has not been cleared.',
    nextAction: 'Check your internet connection and tap Retry.',
  },
  network_save: {
    title: 'Connection hiccup',
    message: 'Unable to reach the server right now. Any unsaved draft text has been preserved.',
    nextAction: 'Check your internet connection and tap Retry.',
  },
  passthrough_save: { title: 'Could not save changes', message: '', nextAction: 'Review your entry and try again.' },
  passthrough_load: { title: 'Unable to load content', message: '', nextAction: 'Review your entry and try again.' },
  passthrough_ai: { title: 'AI request could not finish', message: '', nextAction: 'Review your entry and try again.' },
  passthrough_general: { title: 'Something went wrong', message: '', nextAction: 'Review your entry and try again.' },
  passthrough_next: { title: '', message: '', nextAction: 'Review your entry and try again.' },
  unknown: {
    title: 'Unable to complete request',
    message: 'Something unexpected happened. Your drafts and saved progress remain intact.',
    nextAction: 'Please try again in a moment.',
  },
};

const ERR_ES: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'Parece que no tienes conexión',
    message: 'Tus datos guardados están seguros en este dispositivo y los cambios pendientes se enviarán al reconectar.',
    nextAction: 'Vuelve a conectarte a internet y pulsa Reintentar o Sincronizar.',
  },
  auth_canceled: {
    title: 'Inicio de sesión cancelado',
    message: 'La ventana de inicio de sesión se cerró antes de completar la verificación.',
    nextAction: 'Intenta iniciar sesión de nuevo cuando quieras.',
  },
  auth_popup_blocked: {
    title: 'Ventana emergente bloqueada',
    message: 'Tu navegador impidió abrir la ventana de inicio de sesión.',
    nextAction: 'Permite ventanas emergentes para Habimora en tu navegador e inténtalo de nuevo.',
  },
  auth_account_conflict: {
    title: 'Cuenta ya registrada',
    message: 'Este correo ya está vinculado con otro método de acceso.',
    nextAction: 'Inicia sesión con tu proveedor original (Google o Apple).',
  },
  auth_provider_disabled: {
    title: 'Método no disponible',
    message: 'Este proveedor de acceso aún no está activo en este entorno.',
    nextAction: 'Usa otra opción disponible, como Google o usuario y contraseña.',
  },
  auth_expired: {
    title: 'Sesión caducada',
    message: 'Tu sesión expiró o no pudo verificarse.',
    nextAction: 'Cierra sesión y vuelve a entrar para renovarla.',
  },
  deletion_locked: {
    title: 'Cuenta en proceso de eliminación',
    message: 'Esta cuenta está bloqueada mientras finaliza la eliminación permanente en los servicios conectados.',
    nextAction: 'Reintenta la eliminación desde Ajustes de cuenta o entra con otra cuenta.',
  },
  permission_denied: {
    title: 'Acceso no disponible',
    message: 'No se pudo completar esta acción con los permisos actuales de tu cuenta.',
    nextAction: 'Comprueba que tu cuenta esté verificada y revisa tu conexión.',
  },
  rate_limited: {
    title: 'Demasiadas solicitudes',
    message: 'Alcanzaste el límite temporal para esta acción.',
    nextAction: 'Espera un minuto antes de volver a intentarlo.',
  },
  payload_too_large: {
    title: 'Archivo o texto demasiado grande',
    message: 'La imagen o los datos superan el límite seguro de Habimora.',
    nextAction: 'Elige una imagen más ligera (JPEG, PNG o WebP) o acorta tu texto.',
  },
  service_unavailable_group: {
    title: 'Invitaciones pausadas temporalmente',
    message: 'El canje de códigos de grupo está pausado temporalmente en este entorno.',
    nextAction: 'Puedes crear y gestionar tus propios grupos privados.',
  },
  service_unavailable: {
    title: 'Servicio temporalmente no disponible',
    message: 'Este servicio opcional no está configurado en este entorno.',
    nextAction: 'Sigue usando el seguimiento local o inténtalo más tarde.',
  },
  billing_sandbox: {
    title: 'Pagos desactivados en vista previa',
    message: 'El pago está desactivado y no se realiza ningún cargo.',
    nextAction: 'Disfruta de todas las funciones incluidas sin coste.',
  },
  network_load: {
    title: 'Problema de conexión',
    message: 'Algo falló al cargar esta sección. Tu información guardada sigue intacta.',
    nextAction: 'Revisa tu conexión a internet y pulsa Reintentar.',
  },
  network_save: {
    title: 'Problema de conexión',
    message: 'No se pudo conectar con el servidor ahora. Tus borradores siguen guardados.',
    nextAction: 'Revisa tu conexión a internet y pulsa Reintentar.',
  },
  passthrough_save: { title: 'No se pudieron guardar los cambios', message: '', nextAction: 'Revisa los datos e inténtalo de nuevo.' },
  passthrough_load: { title: 'No se pudo cargar el contenido', message: '', nextAction: 'Revisa los datos e inténtalo de nuevo.' },
  passthrough_ai: { title: 'La solicitud de IA no pudo completarse', message: '', nextAction: 'Inténtalo de nuevo en un momento.' },
  passthrough_general: { title: 'Algo salió mal', message: '', nextAction: 'Revisa los datos e inténtalo de nuevo.' },
  passthrough_next: { title: '', message: '', nextAction: 'Revisa los datos e inténtalo de nuevo.' },
  unknown: {
    title: 'No se pudo completar la solicitud',
    message: 'Ocurrió algo inesperado. Tus borradores y progreso siguen intactos.',
    nextAction: 'Inténtalo de nuevo en unos momentos.',
  },
};

const ERR_FR: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'Vous semblez hors ligne',
    message: 'Vos données sont en sécurité sur cet appareil et les modifications suivront dès le retour de la connexion.',
    nextAction: 'Reconnectez-vous à internet puis appuyez sur Réessayer ou Synchroniser.',
  },
  auth_canceled: {
    title: 'Connexion annulée',
    message: 'La fenêtre de connexion s’est fermée avant la fin de l’authentification.',
    nextAction: 'Réessayez de vous connecter quand vous êtes prêt.',
  },
  auth_popup_blocked: {
    title: 'Fenêtre contextuelle bloquée',
    message: 'Votre navigateur a empêché l’ouverture de la fenêtre de connexion.',
    nextAction: 'Autorisez les pop-ups pour Habimora dans les paramètres et réessayez.',
  },
  auth_account_conflict: {
    title: 'Compte déjà enregistré',
    message: 'Cet e-mail est déjà associé à un autre mode de connexion.',
    nextAction: 'Connectez-vous avec votre fournisseur d’origine (Google ou Apple).',
  },
  auth_provider_disabled: {
    title: 'Méthode indisponible',
    message: 'Ce mode de connexion n’est pas encore activé ici.',
    nextAction: 'Utilisez une option disponible comme Google ou identifiant/mot de passe.',
  },
  auth_expired: {
    title: 'Session expirée',
    message: 'Votre session a expiré ou n’a pas pu être vérifiée.',
    nextAction: 'Déconnectez-vous puis reconnectez-vous pour actualiser votre session.',
  },
  deletion_locked: {
    title: 'Suppression de compte en cours',
    message: 'Ce compte est verrouillé pendant la finalisation de la suppression définitive.',
    nextAction: 'Relancez la suppression dans les réglages ou connectez-vous avec un autre compte.',
  },
  permission_denied: {
    title: 'Accès indisponible',
    message: 'Impossible d’effectuer cette action avec vos autorisations actuelles.',
    nextAction: 'Vérifiez votre compte et votre connexion internet.',
  },
  rate_limited: {
    title: 'Trop de requêtes',
    message: 'Vous avez atteint la limite temporaire pour cette action.',
    nextAction: 'Patientez environ une minute avant de réessayer.',
  },
  payload_too_large: {
    title: 'Fichier ou texte trop volumineux',
    message: 'L’image ou les données dépassent la limite autorisée par Habimora.',
    nextAction: 'Choisissez une image plus légère (JPEG, PNG, WebP) ou raccourcissez votre saisie.',
  },
  service_unavailable_group: {
    title: 'Invitations temporairement en pause',
    message: 'L’ajout par code d’invitation est temporairement suspendu dans cet environnement.',
    nextAction: 'Vous pouvez tout de même créer et gérer vos groupes privés.',
  },
  service_unavailable: {
    title: 'Service temporairement indisponible',
    message: 'Ce service optionnel n’est pas configuré dans cet environnement.',
    nextAction: 'Continuez le suivi local ou réessayez plus tard.',
  },
  billing_sandbox: {
    title: 'Paiement désactivé en aperçu',
    message: 'Aucun paiement n’est facturé dans cet environnement.',
    nextAction: 'Profitez de toutes les fonctionnalités incluses gratuitement.',
  },
  network_load: {
    title: 'Problème de connexion',
    message: 'Impossible de charger cette section. Vos données enregistrées sont intactes.',
    nextAction: 'Vérifiez votre connexion internet et appuyez sur Réessayer.',
  },
  network_save: {
    title: 'Problème de connexion',
    message: 'Serveur inaccessible pour le moment. Vos brouillons non enregistrés sont conservés.',
    nextAction: 'Vérifiez votre connexion internet et appuyez sur Réessayer.',
  },
  passthrough_save: { title: 'Enregistrement impossible', message: '', nextAction: 'Vérifiez votre saisie et réessayez.' },
  passthrough_load: { title: 'Chargement impossible', message: '', nextAction: 'Vérifiez votre connexion et réessayez.' },
  passthrough_ai: { title: 'La requête IA a échoué', message: '', nextAction: 'Réessayez dans un instant.' },
  passthrough_general: { title: 'Une erreur est survenue', message: '', nextAction: 'Vérifiez votre saisie et réessayez.' },
  passthrough_next: { title: '', message: '', nextAction: 'Vérifiez votre saisie et réessayez.' },
  unknown: {
    title: 'Action impossible',
    message: 'Une erreur inattendue est survenue. Vos brouillons et progrès sont intacts.',
    nextAction: 'Veuillez réessayer dans un moment.',
  },
};

const ERR_DE: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'Du bist offenbar offline',
    message: 'Deine gespeicherten Daten bleiben auf diesem Gerät sicher und Änderungen werden später synchronisiert.',
    nextAction: 'Stelle eine Internetverbindung her und tippe auf Erneut oder Synchronisieren.',
  },
  auth_canceled: {
    title: 'Anmeldung abgebrochen',
    message: 'Das Anmeldefenster wurde vor Abschluss geschlossen.',
    nextAction: 'Versuche dich erneut anzumelden, wenn du bereit bist.',
  },
  auth_popup_blocked: {
    title: 'Pop-up blockiert',
    message: 'Dein Browser hat das Anmeldefenster blockiert.',
    nextAction: 'Erlaube Pop-ups für Habimora in deinen Browsereinstellungen und versuche es erneut.',
  },
  auth_account_conflict: {
    title: 'Konto bereits registriert',
    message: 'Diese E-Mail ist bereits mit einem anderen Anbieter verknüpft.',
    nextAction: 'Melde dich mit deinem ursprünglichen Anbieter (Google oder Apple) an.',
  },
  auth_provider_disabled: {
    title: 'Anmeldemethode nicht verfügbar',
    message: 'Dieser Anbieter ist in dieser Umgebung noch nicht aktiv.',
    nextAction: 'Nutze eine verfügbare Option wie Google oder Benutzername/Passwort.',
  },
  auth_expired: {
    title: 'Sitzung abgelaufen',
    message: 'Deine Anmeldesitzung ist abgelaufen oder konnte nicht bestätigt werden.',
    nextAction: 'Melde dich ab und erneut an, um deine Sitzung zu erneuern.',
  },
  deletion_locked: {
    title: 'Kontolöschung läuft',
    message: 'Dieses Konto ist gesperrt, bis die endgültige Löschung abgeschlossen ist.',
    nextAction: 'Wiederhole die Löschung in den Kontoeinstellungen oder nutze ein anderes Konto.',
  },
  permission_denied: {
    title: 'Zugriff nicht möglich',
    message: 'Diese Aktion kann mit deinen aktuellen Berechtigungen nicht abgeschlossen werden.',
    nextAction: 'Prüfe deine Kontoverifizierung und deine Verbindung.',
  },
  rate_limited: {
    title: 'Zu viele Anfragen',
    message: 'Du hast das vorübergehende Limit für diese Aktion erreicht.',
    nextAction: 'Warte etwa eine Minute und versuche es erneut.',
  },
  payload_too_large: {
    title: 'Datei oder Eingabe zu groß',
    message: 'Das hochgeladene Bild oder der Text überschreitet das sichere Limit.',
    nextAction: 'Wähle ein kleineres Bild (JPEG, PNG, WebP) oder kürze deinen Eintrag.',
  },
  service_unavailable_group: {
    title: 'Einladungsbeitritt pausiert',
    message: 'Gruppeneinladungen per Code sind in dieser Umgebung vorübergehend pausiert.',
    nextAction: 'Du kannst weiterhin eigene private Gruppen erstellen und verwalten.',
  },
  service_unavailable: {
    title: 'Dienst vorübergehend nicht verfügbar',
    message: 'Dieser optionale Serverdienst ist in dieser Umgebung nicht eingerichtet.',
    nextAction: 'Nutze weiterhin lokale Funktionen oder versuche es später erneut.',
  },
  billing_sandbox: {
    title: 'Zahlung in Vorschau deaktiviert',
    message: 'Es erfolgen keine Abbuchungen.',
    nextAction: 'Nutze alle enthaltenen Funktionen kostenlos.',
  },
  network_load: {
    title: 'Verbindungsproblem',
    message: 'Dieser Bereich konnte nicht geladen werden. Deine gespeicherten Daten bleiben erhalten.',
    nextAction: 'Prüfe deine Internetverbindung und tippe auf Erneut.',
  },
  network_save: {
    title: 'Verbindungsproblem',
    message: 'Server derzeit nicht erreichbar. Ungespeicherte Entwürfe bleiben erhalten.',
    nextAction: 'Prüfe deine Internetverbindung und tippe auf Erneut.',
  },
  passthrough_save: { title: 'Änderungen konnten nicht gespeichert werden', message: '', nextAction: 'Prüfe deine Eingabe und versuche es erneut.' },
  passthrough_load: { title: 'Inhalt konnte nicht geladen werden', message: '', nextAction: 'Prüfe deine Eingabe und versuche es erneut.' },
  passthrough_ai: { title: 'KI-Anfrage fehlgeschlagen', message: '', nextAction: 'Versuche es gleich erneut.' },
  passthrough_general: { title: 'Etwas ist schiefgelaufen', message: '', nextAction: 'Prüfe deine Eingabe und versuche es erneut.' },
  passthrough_next: { title: '', message: '', nextAction: 'Prüfe deine Eingabe und versuche es erneut.' },
  unknown: {
    title: 'Anfrage fehlgeschlagen',
    message: 'Etwas Unerwartetes ist passiert. Deine Entwürfe und Fortschritte sind sicher.',
    nextAction: 'Bitte versuche es in einem Moment erneut.',
  },
};

const ERR_HA: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'Babu intanet a halin yanzu',
    message: 'Bayanan da aka ajiye suna nan lafiya a na’urarka kuma za a daidaita su idan hanyar ta dawo.',
    nextAction: 'Haɗa da intanet sannan ka danna Sake gwadawa.',
  },
  auth_canceled: {
    title: 'An soke shiga',
    message: 'An rufe tagar shiga kafin a kammala tantancewa.',
    nextAction: 'Sake gwadawa idan ka shirya.',
  },
  auth_popup_blocked: {
    title: 'An toshe taga mai buɗewa',
    message: 'Mai bincike ya hana tagar shiga buɗewa.',
    nextAction: 'Ba da izinin pop-ups ga Habimora a saituna sannan ka sake gwadawa.',
  },
  auth_account_conflict: {
    title: 'An riga an yi rajistar asusun',
    message: 'Wannan imel yana haɗe da wata hanyar shiga ta daban.',
    nextAction: 'Shiga ta hanyar asali da ka yi amfani da ita.',
  },
  auth_provider_disabled: {
    title: 'Hanyar shiga ba ta aiki',
    message: 'Wannan hanyar shiga ba ta buɗe a wannan yanayin ba tukuna.',
    nextAction: 'Yi amfani da Google ko sunan mai amfani da kalmar sirri.',
  },
  auth_expired: {
    title: 'Zaman shiga ya ƙare',
    message: 'An kammala lokacin zamanka ko ba a iya tabbatar da shi ba.',
    nextAction: 'Fita ka sake shiga don sabunta zamanka.',
  },
  deletion_locked: {
    title: 'Ana share asusu',
    message: 'An kulle wannan asusu har sai an kammala goge shi gaba ɗaya.',
    nextAction: 'Sake gwadawa a saitunan asusu ko shiga da wani asusun.',
  },
  permission_denied: {
    title: 'Babu damar shiga',
    message: 'Ba za a iya kammala wannan aiki da izinin asusunka na yanzu ba.',
    nextAction: 'Tabbatar asusunka yana da izini kuma duba haɗin intanet.',
  },
  rate_limited: {
    title: 'Bukatu sun yi yawa',
    message: 'Ka kai iyakar ɗan lokaci don wannan aiki.',
    nextAction: 'Jira kusan minti ɗaya kafin ka sake gwadawa.',
  },
  payload_too_large: {
    title: 'Fayil ko rubutu ya yi girma',
    message: 'Hoton ko bayanin ya wuce iyakar Habimora.',
    nextAction: 'Zaɓi ƙaramin hoto ko rage rubutunka.',
  },
  service_unavailable_group: {
    title: 'An dakatar da shiga da lamba na ɗan lokaci',
    message: 'Shiga ƙungiya da lamba yana hutu a wannan yanayi na ɗan lokaci.',
    nextAction: 'Har yanzu za ka iya ƙirƙira da sarrafa naka ƙungiyoyi.',
  },
  service_unavailable: {
    title: 'Sabis ba ya nan a yanzu',
    message: 'Wannan sabis na baya bai cika saiti ba a nan.',
    nextAction: 'Ci gaba da amfani da na’urarka ko sake gwadawa daga baya.',
  },
  billing_sandbox: {
    title: 'An kashe biyan kuɗi a gwaji',
    message: 'Ba a karɓar kuɗi a wannan yanayi.',
    nextAction: 'Yi amfani da dukkan fasaloli kyauta.',
  },
  network_load: {
    title: 'Matsalar haɗin intanet',
    message: 'An sami matsala yayin loda wannan sashe. Bayananka suna nan lafiya.',
    nextAction: 'Duba intanet ɗinka ka danna Sake gwadawa.',
  },
  network_save: {
    title: 'Matsalar haɗin intanet',
    message: 'Ba a iya haɗawa da uwar garke ba yanzu. Rubutunka yana nan lafiya.',
    nextAction: 'Duba intanet ɗinka ka danna Sake gwadawa.',
  },
  passthrough_save: { title: 'Ba a iya ajiye canje-canje ba', message: '', nextAction: 'Duba shigarwarka ka sake gwadawa.' },
  passthrough_load: { title: 'Ba a iya loda abun ciki ba', message: '', nextAction: 'Duba haɗinka ka sake gwadawa.' },
  passthrough_ai: { title: 'Bukatar AI ba ta kammala ba', message: '', nextAction: 'Sake gwadawa bayan ɗan lokaci.' },
  passthrough_general: { title: 'An sami matsala', message: '', nextAction: 'Duba bayananka ka sake gwadawa.' },
  passthrough_next: { title: '', message: '', nextAction: 'Duba bayananka ka sake gwadawa.' },
  unknown: {
    title: 'Ba a iya kammala bukatar ba',
    message: 'Wani abin da ba a zata ba ya faru. Bayananka suna nan lafiya.',
    nextAction: 'Don Allah sake gwadawa bayan ɗan lokaci.',
  },
};

const ERR_AR: Record<ErrorKey, ErrorCopy> = {
  offline: {
    title: 'يبدو أنك غير متصل بالإنترنت',
    message: 'بياناتك المحفوظة آمنة على هذا الجهاز، وستبقى التغييرات في الانتظار حتى تعود للاتصال.',
    nextAction: 'أعد الاتصال بالإنترنت ثم اضغط إعادة المحاولة.',
  },
  auth_canceled: {
    title: 'تم إلغاء تسجيل الدخول',
    message: 'أُغلقت نافذة تسجيل الدخول قبل إتمام المصادقة.',
    nextAction: 'جرّب تسجيل الدخول مرة أخرى عندما تكون مستعداً.',
  },
  auth_popup_blocked: {
    title: 'تم حظر النافذة المنبثقة',
    message: 'منع متصفحك فتح نافذة تسجيل الدخول.',
    nextAction: 'اسمح بالنوافذ المنبثقة لـ Habimora في إعدادات المتصفح ثم أعد المحاولة.',
  },
  auth_account_conflict: {
    title: 'الحساب مسجّل مسبقاً',
    message: 'هذا البريد الإلكتروني مرتبط بالفعل بطريقة تسجيل دخول أخرى.',
    nextAction: 'سجّل الدخول باستخدام مزوّد الدخول الأصلي الخاص بك.',
  },
  auth_provider_disabled: {
    title: 'طريقة الدخول غير متاحة',
    message: 'مزوّد تسجيل الدخول هذا غير مفعّل في هذه البيئة بعد.',
    nextAction: 'استخدم خياراً متاحاً مثل Google أو اسم المستخدم وكلمة المرور.',
  },
  auth_expired: {
    title: 'انتهت صلاحية الجلسة',
    message: 'انتهت جلسة تسجيل الدخول أو تعذّر التحقق منها.',
    nextAction: 'سجّل الخروج ثم ادخل مجدداً لتحديث جلستك.',
  },
  deletion_locked: {
    title: 'الحساب قيد الحذف الدائم',
    message: 'تم قفل هذا الحساب مؤقتاً لحين اكتمال الحذف الدائم عبر الخدمات المتصلة.',
    nextAction: 'أعد محاولة الحذف من إعدادات الحساب أو سجّل الدخول بحساب آخر.',
  },
  permission_denied: {
    title: 'الوصول غير متاح',
    message: 'تعذّر إكمال هذا الإجراء بصلاحيات حسابك الحالية.',
    nextAction: 'تأكد من التحقق من حسابك وافحص اتصالك بالإنترنت.',
  },
  rate_limited: {
    title: 'طلبات كثيرة جداً',
    message: 'وصلت إلى الحد المؤقت لعدد المحاولات لهذا الإجراء.',
    nextAction: 'انتظر نحو دقيقة ثم حاول مرة أخرى.',
  },
  payload_too_large: {
    title: 'الملف أو الإدخال كبير جداً',
    message: 'تتجاوز الصورة أو البيانات الحد الآمن المسموح به في هابيمورا.',
    nextAction: 'اختر صورة أصغر (JPEG أو PNG أو WebP) أو اختصر النص.',
  },
  service_unavailable_group: {
    title: 'الانضمام بالدعوة متوقف مؤقتاً',
    message: 'استخدام رموز دعوة المجموعات متوقف مؤقتاً في هذه البيئة.',
    nextAction: 'لا يزال بإمكانك إنشاء مجموعاتك الخاصة وإدارتها.',
  },
  service_unavailable: {
    title: 'الخدمة غير متاحة مؤقتاً',
    message: 'هذه الخدمة الاختيارية غير مهيأة في هذه البيئة.',
    nextAction: 'تابع استخدام ميزات التتبع المحلية أو حاول لاحقاً.',
  },
  billing_sandbox: {
    title: 'الدفع معطّل في وضع المعاينة',
    message: 'لا يتم احتساب أي رسوم.',
    nextAction: 'استمتع بجميع الميزات المتوفرة مجاناً.',
  },
  network_load: {
    title: 'تعذّر الاتصال',
    message: 'حدث خطأ أثناء تحميل هذا القسم. لم يتم مسح بياناتك المحفوظة.',
    nextAction: 'تحقق من اتصال الإنترنت واضغط إعادة المحاولة.',
  },
  network_save: {
    title: 'تعذّر الاتصال',
    message: 'تعذّر الوصول إلى الخادم الآن. تم الحفاظ على مسوداتك غير المحفوظة.',
    nextAction: 'تحقق من اتصال الإنترنت واضغط إعادة المحاولة.',
  },
  passthrough_save: { title: 'تعذّر حفظ التغييرات', message: '', nextAction: 'راجع إدخالك وحاول مرة أخرى.' },
  passthrough_load: { title: 'تعذّر تحميل المحتوى', message: '', nextAction: 'تحقق وحاول مرة أخرى.' },
  passthrough_ai: { title: 'تعذّر إكمال طلب المدرب الذكي', message: '', nextAction: 'حاول مرة أخرى بعد لحظة.' },
  passthrough_general: { title: 'حدث خطأ ما', message: '', nextAction: 'راجع إدخالك وحاول مرة أخرى.' },
  passthrough_next: { title: '', message: '', nextAction: 'راجع إدخالك وحاول مرة أخرى.' },
  unknown: {
    title: 'تعذّر إكمال الطلب',
    message: 'حدث أمر غير متوقع. مسوداتك وتقدمك المحفوظ ما زالا بأمان.',
    nextAction: 'يرجى المحاولة مرة أخرى بعد قليل.',
  },
};

const ERROR_DICTS: Record<AppLanguage, Record<ErrorKey, ErrorCopy>> = {
  English: ERR_EN,
  Español: ERR_ES,
  Français: ERR_FR,
  Deutsch: ERR_DE,
  Hausa: ERR_HA,
  العربية: ERR_AR,
};

function resolveCurrentLang(explicit?: AppLanguage): AppLanguage {
  if (explicit && isSupportedLanguage(explicit)) return explicit;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (isSupportedLanguage(stored)) return stored;
    } catch {
      // Ignore storage access failure
    }
  }
  return 'English';
}

export function normalizeAppError(
  error: unknown,
  context: AppErrorContext = 'general',
  lang?: AppLanguage
): NormalizedAppError {
  const activeLang = resolveCurrentLang(lang);
  const dict = ERROR_DICTS[activeLang] ?? ERR_EN;

  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : ERR_EN.unknown.message;
  const lower = raw.toLowerCase();

  // Check offline first (explicit false check for Node/SSR compatibility)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ...dict.offline, retryable: true, code: 'offline' };
  }

  if (lower.includes('pending permanent deletion') || lower.includes('deletion_locked')) {
    return { ...dict.deletion_locked, retryable: false, code: 'deletion_locked' };
  }

  if (lower.includes('auth/popup-closed-by-user') || lower.includes('auth/cancelled-popup-request')) {
    return { ...dict.auth_canceled, retryable: true, code: 'auth_canceled' };
  }
  if (lower.includes('auth/popup-blocked')) {
    return { ...dict.auth_popup_blocked, retryable: true, code: 'auth_popup_blocked' };
  }
  if (lower.includes('auth/account-exists-with-different-credential')) {
    return { ...dict.auth_account_conflict, retryable: false, code: 'auth_account_conflict' };
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return { ...dict.auth_provider_disabled, retryable: false, code: 'auth_provider_disabled' };
  }
  if (
    lower.includes('session expired') ||
    lower.includes('id token') ||
    lower.includes('401') ||
    lower.includes('authentication required')
  ) {
    return { ...dict.auth_expired, retryable: false, code: 'auth_expired' };
  }

  if (lower.includes('permission-denied') || lower.includes('permission denied') || lower.includes('403')) {
    return { ...dict.permission_denied, retryable: false, code: 'permission_denied' };
  }

  if (lower.includes('too many') || lower.includes('rate limit') || lower.includes('429')) {
    return { ...dict.rate_limited, retryable: true, code: 'rate_limited' };
  }

  if (lower.includes('413') || lower.includes('too large') || lower.includes('8 mb') || lower.includes('compressed')) {
    return { ...dict.payload_too_large, retryable: false, code: 'payload_too_large' };
  }

  if (lower.includes('503') || lower.includes('temporarily paused') || lower.includes('not configured')) {
    const copy = context === 'group' ? dict.service_unavailable_group : dict.service_unavailable;
    return { ...copy, retryable: false, code: 'service_unavailable' };
  }

  if (lower.includes('501') || lower.includes('web sandbox')) {
    return { ...dict.billing_sandbox, retryable: false, code: 'billing_sandbox' };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('unavailable') ||
    lower.includes('the client is offline') ||
    lower.includes('500') ||
    lower.includes('502')
  ) {
    const copy = context === 'load' ? dict.network_load : dict.network_save;
    return { ...copy, retryable: true, code: 'network_or_server' };
  }

  const looksTechnical =
    raw.includes('{') ||
    raw.includes('FirebaseError') ||
    raw.includes('at ') ||
    raw.includes('Error:') ||
    raw.length > 180;

  if (!looksTechnical && raw.trim().length > 0) {
    const title =
      context === 'save'
        ? dict.passthrough_save.title
        : context === 'load'
          ? dict.passthrough_load.title
          : context === 'ai'
            ? dict.passthrough_ai.title
            : dict.passthrough_general.title;
    return {
      title,
      message: raw.trim(),
      nextAction: dict.passthrough_next.nextAction,
      retryable: context !== 'billing',
      code: `${context}_error`,
    };
  }

  return { ...dict.unknown, retryable: true, code: `${context}_unknown` };
}
