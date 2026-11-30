import { NativeModules, NativeEventEmitter, Platform } from 'react-native';

const { ScreenMirrorModule } = NativeModules;

export interface MirrorState {
  active: boolean;
  paused: boolean;
  fps: number;
  error: string | null;
}

class ScreenMirrorService {
  private emitter: NativeEventEmitter | null =
    Platform.OS === 'android' && ScreenMirrorModule
      ? new NativeEventEmitter(ScreenMirrorModule)
      : null;

  public async start(
    serverIp: string,
    mediaPort = 5003,
    maxWidth = 720,
    quality = 68
  ): Promise<boolean> {
    if (Platform.OS !== 'android' || !ScreenMirrorModule) {
      throw new Error('Screen mirroring requires Android native module');
    }
    const wsUrl = `ws://${serverIp}:${mediaPort}/ws/mirror`;
    return await ScreenMirrorModule.startMirror(wsUrl, maxWidth, quality);
  }

  public stop() {
    if (Platform.OS !== 'android' || !ScreenMirrorModule) return;
    ScreenMirrorModule.stopMirror();
  }

  public setPaused(paused: boolean) {
    if (Platform.OS !== 'android' || !ScreenMirrorModule) return;
    ScreenMirrorModule.setPaused(paused);
  }

  public subscribe(cb: (state: MirrorState) => void): () => void {
    if (!this.emitter) return () => {};
    const sub = this.emitter.addListener('onMirrorStateChanged', cb);
    return () => sub.remove();
  }
}

export const screenMirrorService = new ScreenMirrorService();

