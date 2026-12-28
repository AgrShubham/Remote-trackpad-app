import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  useWindowDimensions,
  Alert,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { CyberTokens } from '../theme/cyberTokens';
import { useTheme } from '../theme/ThemeContext';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { settingsService } from '../services/SettingsService';
import { screenMirrorService, MirrorState } from '../services/ScreenMirrorService';
import { webcamService, WebcamState } from '../services/WebcamService';
import { WebcamPreviewView } from '../components/WebcamPreview';

interface ShowOnPcScreenProps {
  serverIp: string;
  serverName: string;
  accentColor?: string;
}

type MirrorQuality = '540p' | '720p' | '1080p';
type WebcamRes = '720p' | '1080p';

interface ServerMediaStatus {
  media_port?: number;
  virtual_cam?: {
    available: boolean;
    active: boolean;
    backend?: string | null;
  };
}

export const ShowOnPcScreen: React.FC<ShowOnPcScreenProps> = ({
  serverIp,
  serverName,
  accentColor: propAccentColor,
}) => {
  const { isDark, tokens, accent } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const accentColor = propAccentColor || accent.primary;
  const isConnected = socketService.getStatus() === 'connected';
  const serverPort = socketService.getPort();
  const webPortalUrl =
    isConnected && serverIp
      ? `http://${serverIp}:${serverPort}`
      : 'Connect to PC to view portal URL';

  const initialSettings = settingsService.getSettings();
  const [mirrorQuality, setMirrorQuality] = useState<MirrorQuality>(initialSettings.mirrorQuality || '720p');
  const [webcamRes, setWebcamRes] = useState<WebcamRes>(initialSettings.webcamResolution || '720p');
  const [batteryDim, setBatteryDim] = useState(false);
  const [autoOpenPc, setAutoOpenPc] = useState(initialSettings.autoOpenPcViewer ?? true);

  const [mirrorState, setMirrorState] = useState<MirrorState>({
    active: false,
    paused: false,
    fps: 0,
    error: null,
  });

  const [webcamState, setWebcamState] = useState<WebcamState>({
    active: false,
    facing: 'front',
    torch: false,
    mirror: true,
    fps: 0,
    error: null,
  });

  const [serverMedia, setServerMedia] = useState<ServerMediaStatus | null>(null);

  useEffect(() => {
    const unsubMirror = screenMirrorService.subscribe(setMirrorState);
    const unsubWebcam = webcamService.subscribe(setWebcamState);
    const unsubMedia = socketService.queryMediaStatus((status) => {
      if (status) setServerMedia(status);
    });
    return () => {
      unsubMirror();
      unsubWebcam();
      unsubMedia();
    };
  }, [isConnected, serverIp]);

  const mediaPort = serverMedia?.media_port || 5003;

  const handleShareUrl = async () => {
    if (!isConnected || !serverIp) return;
    hapticsService.light();
    try {
      await Share.share({
        message: `Remote PC Web Portal: ${webPortalUrl}`,
        url: webPortalUrl,
      });
    } catch (_) {}
  };

  const handleToggleMirror = async () => {
    hapticsService.medium();
    if (mirrorState.active) {
      screenMirrorService.stop();
      return;
    }
    if (!isConnected || !serverIp) {
      Alert.alert('Server Required', 'Connect to your PC server first to start Screen Mirroring.');
      return;
    }
    try {
      const widthMap: Record<MirrorQuality, { w: number; q: number }> = {
        '540p': { w: 540, q: 62 },
        '720p': { w: 720, q: 68 },
        '1080p': { w: 1080, q: 74 },
      };
      const cfg = widthMap[mirrorQuality];
      await screenMirrorService.start(serverIp, mediaPort, cfg.w, cfg.q);
      if (autoOpenPc) {
        socketService.openPcUrl('/mirror');
      }
    } catch (err: any) {
      Alert.alert('Screen Mirroring', err?.message || 'Could not start screen mirroring.');
    }
  };

  const handleToggleWebcam = async () => {
    hapticsService.medium();
    if (webcamState.active) {
      webcamService.stop();
      setBatteryDim(false);
      return;
    }
    if (!isConnected || !serverIp) {
      Alert.alert('Server Required', 'Connect to your PC server first to stream your webcam.');
      return;
    }
    try {
      const dims = webcamRes === '1080p' ? { w: 1920, h: 1080 } : { w: 1280, h: 720 };
      await webcamService.start(serverIp, {
        mediaPort,
        facing: webcamState.facing,
        width: dims.w,
        height: dims.h,
        quality: 72,
        mirror: webcamState.mirror,
      });
      if (autoOpenPc && !serverMedia?.virtual_cam?.available) {
        socketService.openPcUrl('/webcam');
      }
    } catch (err: any) {
      Alert.alert('HD Phone Webcam', err?.message || 'Could not start camera stream.');
    }
  };

  const vcamAvailable = Boolean(serverMedia?.virtual_cam?.available);
  const surface = isDark ? '#121215' : '#ffffff';
  const tile = isDark ? '#1b1b20' : '#f4f4f5';
  const border = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.10)';
  const borderStrong = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(24, 24, 27, 0.20)';
  const pillBg = isDark ? '#ffffff' : '#18181b';
  const pillFg = isDark ? '#111114' : '#ffffff';
  const inkPrimary = isDark ? '#f8fafc' : '#18181b';

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#1e1e20' : tokens.bgObsidian }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isLandscape && { maxWidth: 720, width: '100%', alignSelf: 'center', paddingBottom: 116 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: inkPrimary }]}>Show on PC</Text>
          <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
            Mirror your phone display or stream HD camera directly to your PC
          </Text>
        </View>

        {/* PC Web Receiver Card */}
        <View
          style={[
            styles.portalCard,
            {
              backgroundColor: surface,
              borderColor: border,
            },
          ]}
        >
          <View style={styles.portalCardHeader}>
            <View style={[styles.iconBox, { backgroundColor: tile, borderWidth: 1, borderColor: border }]}>
              <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <Rect x="2" y="3" width="20" height="14" rx="2" stroke={inkPrimary} strokeWidth="1.9" />
                <Path d="M8 21h8M12 17v4" stroke={inkPrimary} strokeWidth="1.9" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.portalTitleBox}>
              <Text style={[styles.portalCardTitle, { color: inkPrimary }]}>PC Web Receiver</Text>
              <Text style={[styles.portalCardSubtitle, { color: tokens.textSecondary }]}>
                {isConnected ? `Connected to ${serverName || 'PC'} · Port ${serverPort}` : 'Offline'}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.autoOpenPill,
                {
                  backgroundColor: autoOpenPc ? pillBg : tile,
                  borderColor: autoOpenPc ? pillBg : border,
                },
              ]}
              onPress={() => {
                hapticsService.light();
                const next = !autoOpenPc;
                setAutoOpenPc(next);
                settingsService.updateSetting('autoOpenPcViewer', next);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.autoOpenText, { color: autoOpenPc ? pillFg : tokens.textMuted }]}>
                {autoOpenPc ? 'Auto-Open PC' : 'Manual Open'}
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.urlContainer,
              {
                backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: tokens.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.urlLabel, { color: tokens.textMuted }]}>Browser Access URL</Text>
            <Text style={[styles.urlText, { color: tokens.textWhite }]} selectable>
              {webPortalUrl}
            </Text>
          </View>

          <View style={styles.portalActionRow}>
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                !isConnected && styles.btnDisabled,
                { backgroundColor: tokens.cardElevated, borderColor: tokens.borderSubtle },
              ]}
              onPress={() => {
                hapticsService.light();
                socketService.openPcUrl('/mirror');
              }}
              disabled={!isConnected}
              activeOpacity={0.8}
            >
              <Text style={[styles.secondaryBtnText, { color: tokens.textWhite }]}>Open Mirror ↗</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                !isConnected && styles.btnDisabled,
                { backgroundColor: tokens.cardElevated, borderColor: tokens.borderSubtle },
              ]}
              onPress={() => {
                hapticsService.light();
                socketService.openPcUrl('/webcam');
              }}
              disabled={!isConnected}
              activeOpacity={0.8}
            >
              <Text style={[styles.secondaryBtnText, { color: tokens.textWhite }]}>Open Cam ↗</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.shareCompactBtn,
                !isConnected && styles.btnDisabled,
                { backgroundColor: pillBg },
              ]}
              onPress={handleShareUrl}
              disabled={!isConnected}
              activeOpacity={0.8}
            >
              <Text style={[styles.shareBtnText, { color: pillFg }]}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 1. Screen Mirroring Interactive Card */}
        <View
          style={[
            styles.featureCard,
            {
              backgroundColor: surface,
              borderColor: mirrorState.active ? borderStrong : border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={[styles.featureIcon, { backgroundColor: tile, borderWidth: 1, borderColor: border }]}>
              <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <Rect x="2" y="4" width="20" height="14" rx="2.5" stroke={inkPrimary} strokeWidth="1.9" />
                <Path d="M9 18l3-3 3 3" stroke={inkPrimary} strokeWidth="1.8" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.cardTitleCol}>
              <Text style={[styles.featureTitle, { color: inkPrimary }]}>Screen Mirroring</Text>
              <Text style={[styles.featureSubtitle, { color: tokens.textSecondary }]}>
                Cast phone display to PC monitor over local Wi-Fi
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: mirrorState.active
                    ? mirrorState.paused
                      ? `${tokens.amber}20`
                      : `${tokens.emerald}22`
                    : tile,
                  borderWidth: 1,
                  borderColor: border,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  {
                    color: mirrorState.active
                      ? mirrorState.paused
                        ? tokens.amber
                        : tokens.emerald
                      : tokens.textMuted,
                  },
                ]}
              >
                {mirrorState.active
                  ? mirrorState.paused
                    ? 'PAUSED'
                    : `LIVE · ${mirrorState.fps} FPS`
                  : 'READY'}
              </Text>
            </View>
          </View>

          {/* Quality Selector */}
          <View style={styles.chipRow}>
            {(['540p', '720p', '1080p'] as MirrorQuality[]).map((q) => {
              const selected = mirrorQuality === q;
              return (
                <TouchableOpacity
                  key={q}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? pillBg : tile,
                      borderColor: selected ? pillBg : border,
                    },
                  ]}
                  disabled={mirrorState.active}
                  onPress={() => {
                    hapticsService.light();
                    setMirrorQuality(q);
                  }}
                >
                  <Text style={[styles.chipText, { color: selected ? pillFg : tokens.textSecondary }]}>
                    {q === '540p' ? '540p Fast' : q === '720p' ? '720p HD' : '1080p Crisp'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.primaryActionBtn,
                {
                  backgroundColor: mirrorState.active ? tokens.crimson : pillBg,
                  flex: 1,
                },
              ]}
              onPress={handleToggleMirror}
              activeOpacity={0.85}
            >
              <Text style={[styles.primaryActionText, { color: mirrorState.active ? '#ffffff' : pillFg }]}>
                {mirrorState.active ? 'Stop Mirroring' : 'Start Screen Mirroring'}
              </Text>
            </TouchableOpacity>

            {mirrorState.active && (
              <TouchableOpacity
                style={[
                  styles.pauseBtn,
                  {
                    backgroundColor: mirrorState.paused ? pillBg : tile,
                    borderColor: mirrorState.paused ? pillBg : border,
                  },
                ]}
                onPress={() => {
                  hapticsService.light();
                  screenMirrorService.setPaused(!mirrorState.paused);
                }}
              >
                <Text style={[styles.pauseBtnText, { color: mirrorState.paused ? pillFg : inkPrimary }]}>
                  {mirrorState.paused ? 'Resume' : 'Privacy Pause'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 2. HD Phone Webcam Interactive Card */}
        <View
          style={[
            styles.featureCard,
            {
              backgroundColor: surface,
              borderColor: webcamState.active ? borderStrong : border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={[styles.featureIcon, { backgroundColor: tile, borderWidth: 1, borderColor: border }]}>
              <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <Path d="M23 7l-7 5 7 5V7z" stroke={inkPrimary} strokeWidth="1.9" strokeLinejoin="round" />
                <Rect x="1" y="5" width="15" height="14" rx="2" stroke={inkPrimary} strokeWidth="1.9" />
              </Svg>
            </View>
            <View style={styles.cardTitleCol}>
              <Text style={[styles.featureTitle, { color: inkPrimary }]}>HD Phone Webcam</Text>
              <Text style={[styles.featureSubtitle, { color: tokens.textSecondary }]}>
                Wireless camera for Zoom, Teams, Meet & OBS
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: webcamState.active ? `${tokens.emerald}22` : tile,
                  borderWidth: 1,
                  borderColor: border,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: webcamState.active ? tokens.emerald : tokens.textMuted },
                ]}
              >
                {webcamState.active ? `LIVE · ${webcamState.fps} FPS` : 'READY'}
              </Text>
            </View>
          </View>

          {/* Virtual Camera Backend Status */}
          <View
            style={[
              styles.vcamBanner,
              {
                backgroundColor: tile,
                borderColor: border,
              },
            ]}
          >
            <Text style={[styles.vcamText, { color: vcamAvailable ? tokens.emerald : tokens.textSecondary }]}>
              {vcamAvailable
                ? `Virtual Camera Ready: ${serverMedia?.virtual_cam?.backend || 'OBS / UnityCapture'}`
                : 'Browser Preview Mode — Install OBS Virtual Camera on PC to select in Zoom/Teams'}
            </Text>
          </View>

          {/* Live Local Camera Preview */}
          {webcamState.active && (
            <View style={styles.previewWrap}>
              <WebcamPreviewView style={styles.previewBox} />
              {batteryDim && (
                <TouchableOpacity
                  style={styles.dimOverlay}
                  onPress={() => setBatteryDim(false)}
                  activeOpacity={1}
                >
                  <Text style={styles.dimText}>Webcam Streaming (Battery Saver Dim) · Tap to Wake</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Resolution Selector */}
          <View style={styles.chipRow}>
            {(['720p', '1080p'] as WebcamRes[]).map((res) => {
              const selected = webcamRes === res;
              return (
                <TouchableOpacity
                  key={res}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? pillBg : tile,
                      borderColor: selected ? pillBg : border,
                    },
                  ]}
                  disabled={webcamState.active}
                  onPress={() => {
                    hapticsService.light();
                    setWebcamRes(res);
                  }}
                >
                  <Text style={[styles.chipText, { color: selected ? pillFg : tokens.textSecondary }]}>
                    {res === '720p' ? '720p HD (Fast)' : '1080p Full HD'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Active Camera Controls */}
          {webcamState.active && (
            <View style={styles.chipRow}>
              <TouchableOpacity
                style={[styles.chip, { backgroundColor: tile, borderColor: border }]}
                onPress={() => {
                  hapticsService.light();
                  webcamService.switchCamera();
                }}
              >
                <Text style={[styles.chipText, { color: inkPrimary }]}>
                  {webcamState.facing === 'front' ? 'Front Cam' : 'Back Cam'}
                </Text>
              </TouchableOpacity>

              {webcamState.facing === 'back' && (
                <TouchableOpacity
                  style={[
                    styles.chip,
                    {
                      backgroundColor: webcamState.torch ? pillBg : tile,
                      borderColor: webcamState.torch ? pillBg : border,
                    },
                  ]}
                  onPress={() => {
                    hapticsService.light();
                    webcamService.setTorch(!webcamState.torch);
                  }}
                >
                  <Text style={[styles.chipText, { color: webcamState.torch ? pillFg : inkPrimary }]}>
                    Torch
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.chip,
                  {
                    backgroundColor: batteryDim ? pillBg : tile,
                    borderColor: batteryDim ? pillBg : border,
                  },
                ]}
                onPress={() => {
                  hapticsService.light();
                  setBatteryDim(!batteryDim);
                }}
              >
                <Text style={[styles.chipText, { color: batteryDim ? pillFg : inkPrimary }]}>
                  Dim
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.primaryActionBtn,
              { backgroundColor: webcamState.active ? tokens.crimson : pillBg },
            ]}
            onPress={handleToggleWebcam}
            activeOpacity={0.85}
          >
            <Text style={[styles.primaryActionText, { color: webcamState.active ? '#ffffff' : pillFg }]}>
              {webcamState.active ? 'Stop HD Webcam' : 'Start HD Phone Webcam'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Security & Local Network Notice */}
        <View
          style={[
            styles.noticeBox,
            {
              backgroundColor: surface,
              borderColor: border,
            },
          ]}
        >
          <Svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <Rect x="5" y="11" width="14" height="10" rx="2" stroke={tokens.textSecondary} strokeWidth="1.8" />
            <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={tokens.textSecondary} strokeWidth="1.8" strokeLinecap="round" />
          </Svg>
          <Text style={[styles.noticeText, { color: tokens.textSecondary }]}>
            Streamed completely offline over your local Wi-Fi or Windows Mobile Hotspot. Zero cloud upload.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CyberTokens.bgObsidian,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 120,
    gap: 14,
  },
  header: {
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  portalCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
  },
  portalCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portalTitleBox: {
    flex: 1,
  },
  portalCardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  portalCardSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  autoOpenPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  autoOpenText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  urlContainer: {
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    marginBottom: 12,
  },
  urlLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    marginBottom: 3,
  },
  urlText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  portalActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  shareCompactBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  featureCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleCol: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  featureSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  vcamBanner: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  vcamText: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  },
  previewWrap: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
    position: 'relative',
  },
  previewBox: {
    width: '100%',
    height: '100%',
  },
  dimOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dimText: {
    color: '#71717a',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryActionBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  pauseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  noticeBox: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  noticeIcon: {
    fontSize: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
  },
});
