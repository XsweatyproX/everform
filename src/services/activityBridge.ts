/**
 * Activity & Step Sensor Bridge (PWA adapter + native HealthKit/Health Connect contract).
 *
 * Honest capability reporting:
 *   - Standard web browsers and PWAs cannot read Apple HealthKit or Android Health Connect.
 *   - Never fabricates step counts. Always reports exact availability and source so the UI
 *     can offer manual logging clearly labelled as `manual` until wrapped in Expo/Capacitor.
 *
 * See /NATIVE_ARCHITECTURE.md for the iOS HealthKit & Android Health Connect integration spec.
 */

import {
  getCurrentStoredLanguage,
  tr,
  type AppLanguage,
  type StepDataSource,
} from '../core';
import { createStepDetectorState, processAccelerationSample } from '../core/trackers';

export interface ActivitySensorCapabilities {
  healthKitAvailable: boolean;
  healthConnectAvailable: boolean;
  deviceMotionSupported: boolean;
  platform: 'web' | 'ios_native' | 'android_native';
  activeSource: StepDataSource | 'unavailable';
  explanation: string;
}

export function detectActivityCapabilities(lang: AppLanguage = getCurrentStoredLanguage()): ActivitySensorCapabilities {
  if (typeof window === 'undefined') {
    return {
      healthKitAvailable: false,
      healthConnectAvailable: false,
      deviceMotionSupported: false,
      platform: 'web',
      activeSource: 'unavailable',
      explanation: tr(lang, 'bridge.noWindow'),
    };
  }

  const win = window as unknown as {
    __EVERFORM_NATIVE_ACTIVITY__?: {
      platform?: 'ios_native' | 'android_native';
      healthKitAvailable?: boolean;
      healthConnectAvailable?: boolean;
      requestPermission?: () => Promise<boolean>;
      readTodaySteps?: () => Promise<{ steps: number; source: StepDataSource; dedupeKey: string } | null>;
    };
  };

  const native = win.__EVERFORM_NATIVE_ACTIVITY__;
  if (native?.platform === 'ios_native' && native.healthKitAvailable) {
    return {
      healthKitAvailable: true,
      healthConnectAvailable: false,
      deviceMotionSupported: true,
      platform: 'ios_native',
      activeSource: 'healthkit',
      explanation: tr(lang, 'bridge.ios'),
    };
  }
  if (native?.platform === 'android_native' && native.healthConnectAvailable) {
    return {
      healthKitAvailable: false,
      healthConnectAvailable: true,
      deviceMotionSupported: true,
      platform: 'android_native',
      activeSource: 'health_connect',
      explanation: tr(lang, 'bridge.android'),
    };
  }

  const motionSupported = typeof DeviceMotionEvent !== 'undefined';
  return {
    healthKitAvailable: false,
    healthConnectAvailable: false,
    deviceMotionSupported: motionSupported,
    platform: 'web',
    activeSource: motionSupported ? 'device_motion' : 'manual',
    explanation: motionSupported ? tr(lang, 'bridge.motion') : tr(lang, 'bridge.manualOnly'),
  };
}

export async function startDeviceMotionPedometer(
  onStep: () => void
): Promise<{ ok: true; stop: () => void } | { ok: false; message: string }> {
  const lang = getCurrentStoredLanguage();
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
    return {
      ok: false,
      message: tr(lang, 'bridge.noMotionSupport'),
    };
  }

  const DME = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof DME.requestPermission === 'function') {
    try {
      const perm = await DME.requestPermission();
      if (perm !== 'granted') {
        return {
          ok: false,
          message: tr(lang, 'bridge.motionDenied'),
        };
      }
    } catch {
      return {
        ok: false,
        message: tr(lang, 'bridge.motionPermError'),
      };
    }
  }

  let detectorState = createStepDetectorState();
  const handler = (event: DeviceMotionEvent) => {
    const acc = event.accelerationIncludingGravity ?? event.acceleration;
    if (!acc) return;
    const x = acc.x ?? 0;
    const y = acc.y ?? 0;
    const z = acc.z ?? 0;
    const result = processAccelerationSample(detectorState, x, y, z, Date.now());
    detectorState = result.state;
    if (result.detectedStep) {
      onStep();
    }
  };

  window.addEventListener('devicemotion', handler, { passive: true });
  return {
    ok: true,
    stop: () => {
      window.removeEventListener('devicemotion', handler);
    },
  };
}

export async function requestNativeStepSync(): Promise<
  | { ok: true; steps: number; source: StepDataSource; dedupeKey: string }
  | { ok: false; reason: 'unsupported' | 'denied' | 'no_data'; message: string }
> {
  const lang = getCurrentStoredLanguage();
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'unsupported', message: tr(lang, 'bridge.envUnavailable') };
  }
  const win = window as unknown as {
    __EVERFORM_NATIVE_ACTIVITY__?: {
      requestPermission?: () => Promise<boolean>;
      readTodaySteps?: () => Promise<{ steps: number; source: StepDataSource; dedupeKey: string } | null>;
    };
  };
  const bridge = win.__EVERFORM_NATIVE_ACTIVITY__;
  if (!bridge?.requestPermission || !bridge?.readTodaySteps) {
    return {
      ok: false,
      reason: 'unsupported',
      message: tr(lang, 'bridge.nativeNote'),
    };
  }

  try {
    const granted = await bridge.requestPermission();
    if (!granted) {
      return {
        ok: false,
        reason: 'denied',
        message: tr(lang, 'bridge.activityDenied'),
      };
    }
    const reading = await bridge.readTodaySteps();
    if (!reading || !Number.isFinite(reading.steps) || reading.steps < 0) {
      return {
        ok: false,
        reason: 'no_data',
        message: tr(lang, 'bridge.noStepData'),
      };
    }
    return { ok: true, ...reading };
  } catch {
    return {
      ok: false,
      reason: 'denied',
      message: tr(lang, 'bridge.readError'),
    };
  }
}

export function formatStepSourceLabel(
  source: StepDataSource | 'unavailable',
  lang: AppLanguage = getCurrentStoredLanguage()
): string {
  switch (source) {
    case 'healthkit':
      return tr(lang, 'bridge.srcHealthkit');
    case 'health_connect':
      return tr(lang, 'bridge.srcHealthConnect');
    case 'device_motion':
      return tr(lang, 'bridge.srcMotion');
    case 'manual':
      return tr(lang, 'bridge.srcManual');
    default:
      return tr(lang, 'bridge.srcQuickAdd');
  }
}
