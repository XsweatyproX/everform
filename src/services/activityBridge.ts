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

import type { StepDataSource } from '../core';

export interface ActivitySensorCapabilities {
  healthKitAvailable: boolean;
  healthConnectAvailable: boolean;
  deviceMotionSupported: boolean;
  platform: 'web' | 'ios_native' | 'android_native';
  activeSource: StepDataSource | 'unavailable';
  explanation: string;
}

export function detectActivityCapabilities(): ActivitySensorCapabilities {
  if (typeof window === 'undefined') {
    return {
      healthKitAvailable: false,
      healthConnectAvailable: false,
      deviceMotionSupported: false,
      platform: 'web',
      activeSource: 'unavailable',
      explanation: 'Sensor APIs are unavailable outside a device runtime.',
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
      explanation: 'Connected to Apple HealthKit for automatic daily step totals.',
    };
  }
  if (native?.platform === 'android_native' && native.healthConnectAvailable) {
    return {
      healthKitAvailable: false,
      healthConnectAvailable: true,
      deviceMotionSupported: true,
      platform: 'android_native',
      activeSource: 'health_connect',
      explanation: 'Connected to Android Health Connect for automatic daily step totals.',
    };
  }

  const motionSupported = typeof DeviceMotionEvent !== 'undefined';
  return {
    healthKitAvailable: false,
    healthConnectAvailable: false,
    deviceMotionSupported: motionSupported,
    platform: 'web',
    activeSource: 'unavailable',
    explanation:
      'Browsers cannot read Apple HealthKit, Android Health Connect, or background pedometers automatically. Log your steps manually for now — automatic syncing activates in the native iOS/Android app.',
  };
}

export async function requestNativeStepSync(): Promise<
  | { ok: true; steps: number; source: StepDataSource; dedupeKey: string }
  | { ok: false; reason: 'unsupported' | 'denied' | 'no_data'; message: string }
> {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'unsupported', message: 'Not available in this environment.' };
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
      message: 'Automatic HealthKit / Health Connect sync requires the native iOS or Android Everform app.',
    };
  }

  try {
    const granted = await bridge.requestPermission();
    if (!granted) {
      return {
        ok: false,
        reason: 'denied',
        message: 'Activity permission was declined. You can still log steps manually.',
      };
    }
    const reading = await bridge.readTodaySteps();
    if (!reading || !Number.isFinite(reading.steps) || reading.steps < 0) {
      return {
        ok: false,
        reason: 'no_data',
        message: 'No step reading available from device health storage yet.',
      };
    }
    return { ok: true, ...reading };
  } catch {
    return {
      ok: false,
      reason: 'denied',
      message: 'Could not read device step data. Manual logging remains available.',
    };
  }
}

export function formatStepSourceLabel(source: StepDataSource | 'unavailable'): string {
  switch (source) {
    case 'healthkit':
      return 'Apple HealthKit';
    case 'health_connect':
      return 'Health Connect';
    case 'device_motion':
      return 'Device motion';
    case 'manual':
      return 'Manual entry';
    default:
      return 'Manual fallback';
  }
}
