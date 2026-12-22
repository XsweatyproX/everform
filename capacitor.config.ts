/**
 * Capacitor configuration for wrapping Habimora's Vite build (dist/)
 * into native iOS (Xcode) and Android (Android Studio) store binaries.
 *
 * Typical local native setup (macOS for iOS, Android Studio for Android):
 *   npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
 *   npm run build
 *   npx cap add ios && npx cap add android
 *   npx cap sync
 */
const capacitorConfig = {
  appId: 'com.habimora.app',
  appName: 'Habimora',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#11120F',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
    scrollEnabled: true,
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#11120F',
      overlaysWebView: false,
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#11120F',
      showSpinner: false,
    },
    Keyboard: {
      resize: 'body',
      style: 'DARK',
      resizeOnFullScreen: true,
    },
  },
} as const;

export default capacitorConfig;
