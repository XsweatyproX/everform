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
import { createStepDetectorState, processAccelerationSample } from '../core/trackers';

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
    activeSource: motionSupported ? 'device_motion' : 'manual',
    explanation: motionSupported
      ? 'Tap "Start live counter" while walking with your phone to count steps via motion sensors, or use the quick-add buttons below.'
      : 'This browser does not expose motion sensors. Use the quick-add buttons or enter today’s total manually.',
  };
}

export async function startDeviceMotionPedometer(
  onStep: () => void
): Promise<{ ok: true; stop: () => void } | { ok: false; message: string }> {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
    return {
      ok: false,
      message: 'Motion sensors are not supported on this browser. Use quick-add buttons instead.',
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
          message: 'Motion & Fitness permission was denied. You can still use quick-add step buttons.',
        };
      }
    } catch {
      return {
        ok: false,
        message: 'Could not request motion permission on this device.',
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
      message: 'Background HealthKit / Health Connect sync activates in the native iOS/Android app. Use Live Counter or quick-add right here.',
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
      return 'Live motion sensor';
    case 'manual':
      return 'Manual entry';
    default:
      return 'Manual / Quick-add';
  }
}
