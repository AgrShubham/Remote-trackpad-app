import {
  NativeModules,
  NativeEventEmitter,
  PermissionsAndroid,
  Platform,
} from 'react-native';

const { WebcamModule } = NativeModules;

export interface WebcamState {
  active: boolean;
  facing: 'front' | 'back';
  torch: boolean;
  mirror: boolean;
  fps: number;
  error: string | null;
}

class WebcamService {
  private emitter: NativeEventEmitter | null =
    Platform.OS === 'android' && WebcamModule
      ? new NativeEventEmitter(WebcamModule)
      : null;

  public async requestPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Camera Permission Required',
        message:
          'Remote Trackpad Pro needs camera access to stream HD video to your PC webcam.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  }

  public async start(
    serverIp: string,
    options: {
      mediaPort?: number;
      facing?: 'front' | 'back';
      width?: number;
      height?: number;
      quality?: number;
      mirror?: boolean;
    } = {}
  ): Promise<boolean> {
    if (Platform.OS !== 'android' || !WebcamModule) {
      throw new Error('Webcam streaming requires Android native module');
    }
    const ok = await this.requestPermission();
    if (!ok) {
      throw new Error('Camera permission denied');
    }

    const {
      mediaPort = 5003,
      facing = 'front',
      width = 1280,
      height = 720,
      quality = 72,
      mirror = true,
    } = options;

    const wsUrl = `ws://${serverIp}:${mediaPort}/ws/webcam`;
    return await WebcamModule.startWebcam(wsUrl, facing, width, height, quality, mirror);
  }

  public async switchCamera(): Promise<'front' | 'back' | false> {
    if (Platform.OS !== 'android' || !WebcamModule) return false;
    return await WebcamModule.switchCamera();
  }

  public setTorch(enabled: boolean) {
    if (Platform.OS !== 'android' || !WebcamModule) return;
    WebcamModule.setTorch(enabled);
  }

  public setMirror(enabled: boolean) {
    if (Platform.OS !== 'android' || !WebcamModule) return;
    WebcamModule.setMirror(enabled);
  }

  public stop() {
    if (Platform.OS !== 'android' || !WebcamModule) return;
    WebcamModule.stopWebcam();
  }

  public subscribe(cb: (state: WebcamState) => void): () => void {
    if (!this.emitter) return () => {};
    const sub = this.emitter.addListener('onWebcamStateChanged', cb);
    return () => sub.remove();
  }
}

export const webcamService = new WebcamService();

