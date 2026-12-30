import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface ScreenFrameEvent {
  dataUrl: string;
  width: number;
  height: number;
}

interface ScreenCapturePluginInterface {
  startMonitorService(options: {
    addressId: string;
    supabaseUrl: string;
    supabaseKey: string;
  }): Promise<{ started: boolean }>;
  consumePendingNotificationSession(): Promise<{ sessionId: string }>;
  startCapture(options: {
    sessionId: string;
    supabaseUrl: string;
    supabaseKey: string;
  }): Promise<{ started: boolean }>;
  stopCapture(): Promise<{ stopped: boolean }>;
  shareText(options: { text: string; title?: string }): Promise<{ shared: boolean }>;
  addListener(
    eventName: 'screenFrame',
    listenerFunc: (event: ScreenFrameEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'captureStopped',
    listenerFunc: (event: { stopped: boolean }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'notificationApproveSession',
    listenerFunc: (event: { sessionId: string }) => void
  ): Promise<PluginListenerHandle>;
}

export const ScreenCapture = registerPlugin<ScreenCapturePluginInterface>('ScreenCapture');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
