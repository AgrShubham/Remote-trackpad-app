import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Share,
  PanResponder,
  BackHandler,
  Image,
  Linking,
  Alert,
} from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import {
  settingsService,
  AppSettings,
  HapticIntensity,
  AccentTheme,
  ThemeMode,
  LaunchDeckOption,
  MirrorQualityOption,
  WebcamResOption,
  ACCENT_PALETTES,
} from '../services/SettingsService';
import { hapticsService } from '../services/HapticsService';
import { socketService, ConnectionStatus } from '../services/SocketService';
import { userStorageService } from '../services/UserStorageService';
import { useTheme } from '../theme/ThemeContext';
import { DarkTokens } from '../theme/cyberTokens';
import { openOfficialDownloads } from '../config/websiteConfig';

const APP_LOGO = require('../assets/images/app-logo.png');
const APP_VERSION: string = require('../../package.json').version || '2.0.0';
const WEBSITE_URL = 'https://remotemousewebsite.vercel.app';

export type SettingsSubView =
  | 'main'
  | 'remote'
  | 'show_on_pc'
  | 'diagnostics'
  | 'troubleshoot'
  | 'faq';

interface SettingsScreenProps {
  onOpenServerSwitcher?: () => void;
  onSubViewChange?: (isSubView: boolean) => void;
}

interface SettingSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  primaryColor: string;
  thumbBorderColor: string;
  textColor: string;
  trackBg: string;
  onChange: (val: number) => void;
}

const SettingSlider: React.FC<SettingSliderProps> = ({
  label,
  value,
  min,
  max,
  primaryColor,
  thumbBorderColor,
  textColor,
  trackBg,
  onChange,
}) => {
  const trackRef = useRef<View>(null);
  const trackWidthRef = useRef(240);
  const trackPageXRef = useRef(0);

  const updateFromPageX = (pageX: number) => {
    const rel = Math.max(0, Math.min(1, (pageX - trackPageXRef.current) / trackWidthRef.current));
    const raw = min + rel * (max - min);
    const snapped = Math.round(raw * 10) / 10;
    onChange(snapped);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        hapticsService.light();
        updateFromPageX(evt.nativeEvent.pageX);
      },
      onPanResponderMove: (evt) => {
        updateFromPageX(evt.nativeEvent.pageX);
      },
    })
  ).current;

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <View style={{ paddingVertical: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: textColor }}>{label}</Text>
        <Text style={{ fontSize: 13, fontWeight: '800', color: primaryColor }}>
          {value.toFixed(1)}×
        </Text>
      </View>
      <View style={{ height: 28, justifyContent: 'center' }} {...panResponder.panHandlers}>
        <View
          ref={trackRef}
          onLayout={() => {
            trackRef.current?.measure((_x, _y, w, _h, px) => {
              if (w > 0) {
                trackWidthRef.current = w;
                trackPageXRef.current = px;
              }
            });
          }}
          style={{
            height: 5,
            borderRadius: 3,
            backgroundColor: trackBg,
            position: 'relative',
          }}
        >
          <View
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 3,
              backgroundColor: primaryColor,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: `${pct}%`,
              top: -6.5,
              marginLeft: -9,
              width: 18,
              height: 18,
              borderRadius: 9,
              backgroundColor: primaryColor,
              borderWidth: 2.5,
              borderColor: thumbBorderColor,
            }}
          />
        </View>
      </View>
    </View>
  );
};

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onOpenServerSwitcher,
  onSubViewChange,
}) => {
  const { isDark, tokens, accent } = useTheme();

  // Matte monochromatic palette aligned with HomeScreen, MediaScreen, PresentationScreen, ShortcutsScreen
  const mono = useMemo(
    () => ({
      bg: isDark ? '#1e1e20' : '#f4f4f5',
      card: isDark ? '#27272a' : '#ffffff',
      elevated: isDark ? '#323236' : '#ececef',
      border: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.09)',
      text: isDark ? '#ececef' : '#18181b',
      subtext: isDark ? '#a1a1aa' : '#52525b',
      muted: isDark ? '#71717a' : '#71717a',
      icon: isDark ? '#e4e4e7' : '#27272a',
      heroBg: isDark ? '#ececef' : '#18181b',
      heroFg: isDark ? '#18181b' : '#ffffff',
      trackBg: isDark ? '#3f3f46' : '#e4e4e7',
    }),
    [isDark]
  );

  const styles = useMemo(() => createStyles(tokens, mono, isDark), [tokens, mono, isDark]);

  const [subView, setSubView] = useState<SettingsSubView>('main');
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [resetConfirm, setResetConfirm] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(userStorageService.getLastSyncedTime());
  const [connStatus, setConnStatus] = useState<ConnectionStatus>(socketService.getStatus());
  const [latency, setLatency] = useState<number>(0);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  useEffect(() => {
    const unsubSettings = settingsService.subscribe(setSettings);
    const unsubSync = userStorageService.subscribe((t, s) => {
      setLastSyncedAt(t);
      setIsSyncing(s);
    });
    const unsubSocket = socketService.subscribe((st, lat) => {
      setConnStatus(st);
      setLatency(lat);
    });
    return () => {
      unsubSettings();
      unsubSync();
      unsubSocket();
    };
  }, []);

  const navigateSubView = (view: SettingsSubView) => {
    hapticsService.light();
    setSubView(view);
    onSubViewChange?.(view !== 'main');
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (subView !== 'main') {
        navigateSubView('main');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [subView]);

  const handleToggle = <K extends keyof AppSettings>(key: K) => {
    hapticsService.light();
    const current = settings[key] as boolean;
    settingsService.updateSetting(key, !current as any);
  };

  const handleReset = () => {
    if (!resetConfirm) {
      hapticsService.medium();
      setResetConfirm(true);
      setTimeout(() => setResetConfirm(false), 3000);
      return;
    }
    hapticsService.warning();
    settingsService.resetDefaults();
    setResetConfirm(false);
  };

  const handleShareApp = async () => {
    hapticsService.light();
    try {
      await Share.share({
        message: `Control your PC & TV wirelessly with Remote Trackpad Pro v${APP_VERSION} — Gboard keyboard, pro gamepad, screen mirroring & HD phone webcam! Download: ${WEBSITE_URL}`,
      });
    } catch (_) {}
  };

  const handleShareWhatsApp = () => {
    hapticsService.light();
    const msg = `Check out Remote Trackpad Pro v${APP_VERSION} — turn your phone into an ultra-low-latency PC trackpad, Gboard keyboard, pro gamepad, screen mirror & HD webcam! Download here: ${WEBSITE_URL}`;
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    Linking.openURL(url).catch(() => {
      Alert.alert('WhatsApp Unavailable', 'Could not open WhatsApp. Try using the system Share sheet instead.');
    });
  };

  const handleRestoreSnapshot = async () => {
    hapticsService.light();
    const ok = await userStorageService.restoreFromLocalBackup();
    Alert.alert(
      ok ? 'Backup Restored' : 'No Backup Found',
      ok
        ? 'Your saved local preferences & gamepad layouts have been restored.'
        : 'Save a local backup snapshot first before restoring.'
    );
  };

  const renderMonoSwitch = (value: boolean) => (
    <View
      style={[
        styles.toggleTrack,
        {
          backgroundColor: value ? mono.heroBg : mono.elevated,
          borderColor: value ? mono.heroBg : mono.border,
        },
      ]}
    >
      <View
        style={[
          styles.toggleKnob,
          { backgroundColor: value ? mono.heroFg : mono.subtext },
          value && styles.toggleKnobOn,
        ]}
      />
    </View>
  );

  const renderChevron = () => (
    <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 18l6-6-6-6"
        stroke={mono.muted}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );

  const renderSubHeader = (title: string) => (
    <View style={styles.subHeader}>
      <TouchableOpacity
        style={styles.subBackBtn}
        onPress={() => navigateSubView('main')}
        activeOpacity={0.75}
      >
        <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <Path
            d="M15 18l-6-6 6-6"
            stroke={mono.text}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text style={styles.subBackText}>Settings</Text>
      </TouchableOpacity>
      <Text style={styles.subTitle}>{title}</Text>
      <View style={{ width: 70 }} />
    </View>
  );

  // ================= SUB-VIEW: REMOTE CONTROLS & KEYBOARD =================
  if (subView === 'remote') {
    return (
      <View style={styles.container}>
        {renderSubHeader('Controls & Input')}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>CONNECTION</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.row} onPress={() => handleToggle('preferUdp')} activeOpacity={0.75}>
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Prefer Turbo UDP (Port 5002)</Text>
                <Text style={styles.rowSubtitle}>Sub-millisecond pointer & stick motion</Text>
              </View>
              {renderMonoSwitch(settings.preferUdp)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('autoReconnect')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Auto-Reconnect on Launch</Text>
                <Text style={styles.rowSubtitle}>Reconnects to last trusted PC automatically</Text>
              </View>
              {renderMonoSwitch(settings.autoReconnect)}
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>TOUCHPAD & MOUSE</Text>
          <View style={styles.card}>
            <View style={styles.sliderSection}>
              <SettingSlider
                label="Pointer Speed"
                value={settings.pointerSpeed}
                min={0.5}
                max={3.0}
                primaryColor={mono.text}
                thumbBorderColor={mono.card}
                textColor={mono.text}
                trackBg={mono.trackBg}
                onChange={(v) => settingsService.updateSetting('pointerSpeed', v)}
              />
            </View>
            <View style={[styles.sliderSection, styles.rowBorderTop]}>
              <SettingSlider
                label="Scroll Speed"
                value={settings.scrollSpeed}
                min={0.5}
                max={2.5}
                primaryColor={mono.text}
                thumbBorderColor={mono.card}
                textColor={mono.text}
                trackBg={mono.trackBg}
                onChange={(v) => settingsService.updateSetting('scrollSpeed', v)}
              />
            </View>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('naturalScrolling')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Natural Scrolling</Text>
                <Text style={styles.rowSubtitle}>Content moves with your fingers</Text>
              </View>
              {renderMonoSwitch(settings.naturalScrolling)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('tapToClick')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Tap-to-Click</Text>
                <Text style={styles.rowSubtitle}>Single tap left-click, 2-finger tap right-click</Text>
              </View>
              {renderMonoSwitch(settings.tapToClick)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('tapAndDrag')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Tap & Drag</Text>
                <Text style={styles.rowSubtitle}>Double-tap & hold to drag windows or text</Text>
              </View>
              {renderMonoSwitch(settings.tapAndDrag)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('showMouseButtons')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Show Mouse Buttons</Text>
                <Text style={styles.rowSubtitle}>Display Left / Scroll / Right bar under trackpad</Text>
              </View>
              {renderMonoSwitch(settings.showMouseButtons)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('swapMouseButtons')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Swap Left & Right Buttons</Text>
                <Text style={styles.rowSubtitle}>Left-handed mouse layout</Text>
              </View>
              {renderMonoSwitch(settings.swapMouseButtons)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('mouseSoundEnabled')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Mouse Click Sounds</Text>
                <Text style={styles.rowSubtitle}>Play click audio on trackpad taps &amp; buttons</Text>
              </View>
              {renderMonoSwitch(settings.mouseSoundEnabled)}
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>GBOARD KEYBOARD</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.row}
              onPress={() => handleToggle('keyboardPreviewBubbles')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Key Preview Bubbles</Text>
                <Text style={styles.rowSubtitle}>Show floating Gboard key bubble on tap</Text>
              </View>
              {renderMonoSwitch(settings.keyboardPreviewBubbles)}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('keyboardSoundEnabled')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Mechanical Key Sounds</Text>
                <Text style={styles.rowSubtitle}>Play tactile click audio when typing</Text>
              </View>
              {renderMonoSwitch(settings.keyboardSoundEnabled)}
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>DEFAULT LAUNCH SCREEN</Text>
          <View style={styles.card}>
            <View style={{ padding: 14 }}>
              <Text style={styles.rowSubtitle}>Screen shown right after app startup</Text>
              <View style={styles.segmentedRow}>
                {([
                  { id: 'hub', label: 'Dashboard' },
                  { id: 'touchpad', label: 'Trackpad' },
                  { id: 'keyboard', label: 'Keyboard' },
                  { id: 'gamepad', label: 'Gamepad' },
                ] as { id: LaunchDeckOption; label: string }[]).map((opt) => {
                  const active = settings.launchDeck === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => {
                        hapticsService.light();
                        settingsService.updateSetting('launchDeck', opt.id);
                      }}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          <Text style={styles.sectionTitle}>PRESENTATION</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.row}
              onPress={() => handleToggle('presentationTimerHaptics')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Timer Interval Alerts</Text>
                <Text style={styles.rowSubtitle}>Vibrate at 5m & 1m remaining during slides</Text>
              </View>
              {renderMonoSwitch(settings.presentationTimerHaptics)}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ================= SUB-VIEW: SHOW ON PC DEFAULTS =================
  if (subView === 'show_on_pc') {
    return (
      <View style={styles.container}>
        {renderSubHeader('Show on PC Defaults')}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>SCREEN MIRRORING</Text>
          <View style={styles.card}>
            <View style={{ padding: 14 }}>
              <Text style={styles.rowTitle}>Default Mirror Quality</Text>
              <Text style={styles.rowSubtitle}>Higher resolution uses more Wi-Fi bandwidth</Text>
              <View style={styles.segmentedRow}>
                {([
                  { id: '540p', label: '540p Fast' },
                  { id: '720p', label: '720p HD' },
                  { id: '1080p', label: '1080p Crisp' },
                ] as { id: MirrorQualityOption; label: string }[]).map((opt) => {
                  const active = settings.mirrorQuality === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => {
                        hapticsService.light();
                        settingsService.updateSetting('mirrorQuality', opt.id);
                      }}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          <Text style={styles.sectionTitle}>HD PHONE WEBCAM</Text>
          <View style={styles.card}>
            <View style={{ padding: 14 }}>
              <Text style={styles.rowTitle}>Default Camera Resolution</Text>
              <Text style={styles.rowSubtitle}>Used when streaming to Zoom, Teams, OBS or browser</Text>
              <View style={styles.segmentedRow}>
                {([
                  { id: '720p', label: '720p HD (Fast)' },
                  { id: '1080p', label: '1080p Full HD' },
                ] as { id: WebcamResOption; label: string }[]).map((opt) => {
                  const active = settings.webcamResolution === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => {
                        hapticsService.light();
                        settingsService.updateSetting('webcamResolution', opt.id);
                      }}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => handleToggle('autoOpenPcViewer')}
              activeOpacity={0.75}
            >
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Auto-Open Viewer on PC</Text>
                <Text style={styles.rowSubtitle}>Launch /mirror or /webcam on PC when starting</Text>
              </View>
              {renderMonoSwitch(settings.autoOpenPcViewer)}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ================= SUB-VIEW: CONNECTION DIAGNOSTICS =================
  if (subView === 'diagnostics') {
    const isConnected = connStatus === 'connected';
    return (
      <View style={styles.container}>
        {renderSubHeader('Diagnostics')}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.diagRow}>
              <Text style={styles.diagLabel}>Connection Status</Text>
              <Text style={[styles.diagValue, { color: isConnected ? tokens.emerald : tokens.crimson }]}>
                {isConnected ? '● Connected' : '● Disconnected'}
              </Text>
            </View>
            <View style={[styles.diagRow, styles.rowBorderTop]}>
              <Text style={styles.diagLabel}>Host PC Address</Text>
              <Text style={styles.diagValue}>{socketService.getHostIp() || 'None'}</Text>
            </View>
            <View style={[styles.diagRow, styles.rowBorderTop]}>
              <Text style={styles.diagLabel}>Active Ports</Text>
              <Text style={styles.diagValue}>TCP 5000 • UDP 5002 • WS 5003</Text>
            </View>
            <View style={[styles.diagRow, styles.rowBorderTop]}>
              <Text style={styles.diagLabel}>Transport Mode</Text>
              <Text style={styles.diagValue}>
                {settings.preferUdp ? 'Turbo UDP + TCP + Media WS' : 'TCP + Media WS'}
              </Text>
            </View>
            <View style={[styles.diagRow, styles.rowBorderTop]}>
              <Text style={styles.diagLabel}>Live Latency</Text>
              <Text style={styles.diagValue}>{isConnected ? `${latency} ms` : '—'}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={() => {
              hapticsService.light();
              socketService.ping();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionBtnText}>⚡ Run Ping Check</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ================= SUB-VIEW: TROUBLESHOOT =================
  if (subView === 'troubleshoot') {
    const tips = [
      {
        title: '1. Same Wi-Fi or Hotspot Network',
        desc: 'Ensure your phone and Windows/TV server are on the exact same Wi-Fi router or Windows Mobile Hotspot (192.168.137.x).',
      },
      {
        title: '2. Allow Ports in Windows Firewall',
        desc: 'Allow RemoteMouseServer.exe (TCP 5000, UDP 5001–5002, and Media WS 5003) on Private networks.',
      },
      {
        title: '3. Virtual Webcam in Zoom / Teams',
        desc: 'Install OBS Studio (includes OBS Virtual Camera) or UnityCapture on Windows so HD Phone Webcam appears as a native camera.',
      },
      {
        title: '4. Pro Gamepad XInput Drivers',
        desc: 'Install ViGEmBus on Windows if you want full Xbox 360 analog trigger & stick emulation.',
      },
    ];
    return (
      <View style={styles.container}>
        {renderSubHeader('Troubleshoot')}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            {tips.map((tip, idx) => (
              <View key={tip.title} style={[styles.tipBlock, idx > 0 && styles.rowBorderTop]}>
                <Text style={styles.rowTitle}>{tip.title}</Text>
                <Text style={[styles.rowSubtitle, { marginTop: 4, lineHeight: 18 }]}>{tip.desc}</Text>
              </View>
            ))}
          </View>

          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={() => {
              hapticsService.light();
              openOfficialDownloads();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionBtnText}>Download Windows / TV Server v{APP_VERSION} ↗</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ================= SUB-VIEW: FAQ =================
  if (subView === 'faq') {
    const faqs = [
      {
        q: 'How does the new Gboard keyboard work?',
        a: 'The 5-row typing layout matches Android Gboard for fast thumb typing, with tap preview bubbles, long-press secondary symbols, ?123 symbol pages, and a top PC toolbar (⊞ Fn, Esc, Tab, Ctrl, Alt, Caps, Del).',
      },
      {
        q: 'How do I use HD Phone Webcam in Zoom or Teams?',
        a: 'Install OBS Studio (OBS Virtual Camera) on Windows and start HD Phone Webcam from Show on PC. Then select "OBS Virtual Camera" in Zoom, Teams, Meet, or OBS.',
      },
      {
        q: 'How do I use Screen Mirroring?',
        a: 'Open Show on PC → tap Start Screen Mirroring and accept Android screen capture permission. Your PC browser opens http://<pc-ip>:5000/mirror automatically.',
      },
      {
        q: 'Where are my settings & gamepad layouts saved?',
        a: 'All preferences, themes, and custom gamepad layouts are stored privately on your device with optional local backup snapshots.',
      },
    ];
    return (
      <View style={styles.container}>
        {renderSubHeader('FAQ')}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            {faqs.map((item, idx) => {
              const open = expandedFaq === idx;
              return (
                <TouchableOpacity
                  key={item.q}
                  style={[styles.faqItem, idx > 0 && styles.rowBorderTop]}
                  onPress={() => {
                    hapticsService.light();
                    setExpandedFaq(open ? null : idx);
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.faqHeaderRow}>
                    <Text style={[styles.rowTitle, { flex: 1 }]}>{item.q}</Text>
                    <Text style={{ color: mono.subtext, fontSize: 16, fontWeight: '700' }}>
                      {open ? '−' : '+'}
                    </Text>
                  </View>
                  {open && (
                    <Text style={[styles.rowSubtitle, { marginTop: 8, lineHeight: 19 }]}>{item.a}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ================= MAIN SETTINGS SCREEN =================
  const isConnected = connStatus === 'connected';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.mainScroll} showsVerticalScrollIndicator={false}>
        {/* Top Page Header */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Settings</Text>
          <View style={styles.versionPill}>
            <Text style={styles.versionPillText}>v{APP_VERSION}</Text>
          </View>
        </View>

        {/* Branded Identity & Local Storage Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroLogoWrap}>
              <Image source={APP_LOGO} style={styles.heroLogoImg} resizeMode="cover" fadeDuration={0} />
            </View>
            <View style={styles.heroTextCol}>
              <Text style={styles.heroTitle}>Remote Trackpad Pro</Text>
              <Text style={styles.heroSubtitle}>
                {isConnected
                  ? `Connected • ${socketService.getHostIp()} (${latency}ms)`
                  : 'On-Device Storage Active • Local Wi-Fi'}
              </Text>
            </View>
          </View>

          <View style={styles.heroActionsRow}>
            <TouchableOpacity
              style={styles.heroPrimaryBtn}
              onPress={() => {
                hapticsService.light();
                userStorageService.syncToCloud();
              }}
              disabled={isSyncing}
              activeOpacity={0.8}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color={mono.heroFg} />
              ) : (
                <Text style={styles.heroPrimaryBtnText}>
                  {lastSyncedAt ? 'Update Backup' : 'Save Local Backup'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.heroSecondaryBtn}
              onPress={handleRestoreSnapshot}
              activeOpacity={0.8}
            >
              <Text style={styles.heroSecondaryBtnText}>Restore</Text>
            </TouchableOpacity>
          </View>

          {lastSyncedAt && (
            <Text style={styles.backupTimeText}>
              Last snapshot saved at {new Date(lastSyncedAt).toLocaleTimeString()}
            </Text>
          )}
        </View>

        {/* Section 1: Appearance & Feedback */}
        <Text style={styles.sectionTitle}>APPEARANCE & FEEDBACK</Text>
        <View style={styles.card}>
          <View style={{ padding: 16 }}>
            <Text style={styles.rowTitle}>Theme</Text>
            <Text style={styles.rowSubtitle}>Follows your phone theme by default</Text>
            <View style={styles.segmentedRow}>
              {([
                { id: 'system', label: 'System' },
                { id: 'dark', label: 'Dark' },
                { id: 'light', label: 'Light' },
              ] as { id: ThemeMode; label: string }[]).map((opt) => {
                const active = settings.themeMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => {
                      hapticsService.light();
                      settingsService.updateSetting('themeMode', opt.id);
                    }}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.rowBorderTop, { padding: 16 }]}>
            <Text style={styles.rowTitle}>Highlight Accent</Text>
            <Text style={styles.rowSubtitle}>Used for splash, connection gate & server badge</Text>
            <View style={styles.swatchRow}>
              {(Object.keys(ACCENT_PALETTES) as AccentTheme[]).map((key) => {
                const pal = ACCENT_PALETTES[key];
                const selected = settings.accentTheme === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.swatchOuter,
                      selected && { borderColor: mono.text, borderWidth: 2 },
                    ]}
                    onPress={() => {
                      hapticsService.light();
                      settingsService.updateSetting('accentTheme', key);
                    }}
                  >
                    <View style={[styles.swatchInner, { backgroundColor: pal.primary }]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => handleToggle('keepAwake')}
            activeOpacity={0.75}
          >
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Keep Screen Awake</Text>
              <Text style={styles.rowSubtitle}>Prevent display sleep while controlling PC</Text>
            </View>
            {renderMonoSwitch(settings.keepAwake)}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => handleToggle('hapticsEnabled')}
            activeOpacity={0.75}
          >
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Haptic Feedback</Text>
              <Text style={styles.rowSubtitle}>Tactile response for keys, clicks & gamepad</Text>
            </View>
            {renderMonoSwitch(settings.hapticsEnabled)}
          </TouchableOpacity>

          {settings.hapticsEnabled && (
            <View style={[styles.rowBorderTop, { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 10 }]}>
              <Text style={styles.rowSubtitle}>Haptic Strength</Text>
              <View style={styles.segmentedRow}>
                {(['subtle', 'medium', 'strong'] as HapticIntensity[]).map((lvl) => {
                  const active = settings.hapticsIntensity === lvl;
                  return (
                    <TouchableOpacity
                      key={lvl}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => {
                        settingsService.updateSetting('hapticsIntensity', lvl);
                        hapticsService.light();
                      }}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => handleToggle('mouseSoundEnabled')}
            activeOpacity={0.75}
          >
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Mouse Click Sounds</Text>
              <Text style={styles.rowSubtitle}>Click audio on trackpad taps &amp; mouse buttons</Text>
            </View>
            {renderMonoSwitch(settings.mouseSoundEnabled)}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => handleToggle('keyboardSoundEnabled')}
            activeOpacity={0.75}
          >
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Keyboard Click Sounds</Text>
              <Text style={styles.rowSubtitle}>Mechanical key audio in Keyboard deck</Text>
            </View>
            {renderMonoSwitch(settings.keyboardSoundEnabled)}
          </TouchableOpacity>
        </View>

        {/* Section 2: Controls & Streaming */}
        <Text style={styles.sectionTitle}>CONTROLS & STREAMING</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigateSubView('remote')}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Rect x="4" y="4" width="16" height="16" rx="3" stroke={mono.icon} strokeWidth="2" />
                <Path d="M4 13h16M12 13v7" stroke={mono.icon} strokeWidth="1.8" />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Remote Controls & Keyboard</Text>
              <Text style={styles.rowSubtitle}>Pointer speed, tap-to-click, Gboard bubbles & launch</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => navigateSubView('show_on_pc')}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Rect x="2" y="4" width="20" height="13" rx="2" stroke={mono.icon} strokeWidth="2" />
                <Path d="M8 21h8M12 17v4" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Show on PC Defaults</Text>
              <Text style={styles.rowSubtitle}>
                Mirror {settings.mirrorQuality} • Webcam {settings.webcamResolution}
              </Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          {onOpenServerSwitcher && (
            <TouchableOpacity
              style={[styles.row, styles.rowBorderTop]}
              onPress={() => {
                hapticsService.light();
                onOpenServerSwitcher();
              }}
              activeOpacity={0.75}
            >
              <View style={styles.iconBox}>
                <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M4 12h16M14 6l6 6-6 6"
                    stroke={mono.icon}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <View style={styles.rowTextCol}>
                <Text style={styles.rowTitle}>Switch PC / TV Server</Text>
                <Text style={styles.rowSubtitle}>
                  {isConnected ? `Active: ${socketService.getHostIp()}` : 'Scan Wi-Fi or enter IP'}
                </Text>
              </View>
              {renderChevron()}
            </TouchableOpacity>
          )}
        </View>

        {/* Section 3: Diagnostics & Support */}
        <Text style={styles.sectionTitle}>DIAGNOSTICS & SUPPORT</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigateSubView('diagnostics')}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M3 12h4l3-7 4 14 3-7h4"
                  stroke={mono.icon}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Connection Diagnostics</Text>
              <Text style={styles.rowSubtitle}>Ports 5000 / 5002 / 5003 & live ping test</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => navigateSubView('troubleshoot')}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Circle cx="12" cy="12" r="9" stroke={mono.icon} strokeWidth="2" />
                <Path d="M12 8v5M12 16h.01" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Troubleshoot Connection</Text>
              <Text style={styles.rowSubtitle}>Firewall, Wi-Fi, OBS Virtual Cam & drivers</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => navigateSubView('faq')}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Circle cx="12" cy="12" r="9" stroke={mono.icon} strokeWidth="2" />
                <Path
                  d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"
                  stroke={mono.icon}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Frequently Asked Questions</Text>
              <Text style={styles.rowSubtitle}>Gboard keyboard, Mirror, Webcam & Back nav</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => {
              hapticsService.light();
              settingsService.updateSetting('hasCompletedOnboarding', false);
            }}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Rect x="6" y="3" width="12" height="18" rx="2.5" stroke={mono.icon} strokeWidth="2" />
                <Circle cx="12" cy="17" r="1" fill={mono.icon} />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>App Tour</Text>
              <Text style={styles.rowSubtitle}>Replay the feature walkthrough</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>
        </View>

        {/* Section 4: Share & Website */}
        <Text style={styles.sectionTitle}>SHARE & WEBSITE</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={handleShareWhatsApp} activeOpacity={0.75}>
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
                  stroke={mono.icon}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Share via WhatsApp</Text>
              <Text style={styles.rowSubtitle}>Invite friends with download link</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={handleShareApp}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"
                  stroke={mono.icon}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>More Share Options</Text>
              <Text style={styles.rowSubtitle}>Share via system sheet or copy link</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowBorderTop]}
            onPress={() => {
              hapticsService.light();
              openOfficialDownloads();
            }}
            activeOpacity={0.75}
          >
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Circle cx="12" cy="12" r="9" stroke={mono.icon} strokeWidth="2" />
                <Path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" stroke={mono.icon} strokeWidth="1.6" />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Official Website & Server Downloads</Text>
              <Text style={styles.rowSubtitle}>remotemousewebsite.vercel.app ↗</Text>
            </View>
            {renderChevron()}
          </TouchableOpacity>
        </View>

        {/* Section 5: About & Reset */}
        <Text style={styles.sectionTitle}>ABOUT THIS APP</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.iconBox}>
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <Circle cx="12" cy="12" r="9" stroke={mono.icon} strokeWidth="2" />
                <Path d="M12 16v-4M12 8h.01" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.rowTextCol}>
              <Text style={styles.rowTitle}>Remote Trackpad Pro</Text>
              <Text style={styles.rowSubtitle}>v{APP_VERSION} • Hardware Accelerated UDP</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.resetBtn, resetConfirm && styles.resetBtnConfirm]}
            onPress={handleReset}
            activeOpacity={0.85}
          >
            <Text style={[styles.resetBtnText, resetConfirm && styles.resetBtnTextConfirm]}>
              {resetConfirm ? 'Tap Again to Confirm Reset' : '↺ Reset All Settings to Default'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const createStyles = (
  tokens: typeof DarkTokens,
  mono: {
    bg: string;
    card: string;
    elevated: string;
    border: string;
    text: string;
    subtext: string;
    muted: string;
    icon: string;
    heroBg: string;
    heroFg: string;
    trackBg: string;
  },
  isDark: boolean
) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: mono.bg,
    },
    mainScroll: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 112,
    },
    subScroll: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 40,
    },
    pageHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      paddingHorizontal: 2,
    },
    pageTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: mono.text,
      letterSpacing: -0.3,
    },
    versionPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: mono.card,
      borderWidth: 1,
      borderColor: mono.border,
    },
    versionPillText: {
      fontSize: 11,
      fontWeight: '800',
      color: mono.subtext,
    },
    heroCard: {
      backgroundColor: mono.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: mono.border,
      padding: 16,
      marginBottom: 18,
      ...(isDark
        ? {}
        : {
            shadowColor: '#18181b',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.05,
            shadowRadius: 8,
            elevation: 2,
          }),
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 14,
    },
    heroLogoWrap: {
      width: 46,
      height: 46,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: mono.border,
      overflow: 'hidden',
    },
    heroLogoImg: {
      width: '100%',
      height: '100%',
    },
    heroTextCol: {
      flex: 1,
    },
    heroTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: mono.text,
    },
    heroSubtitle: {
      fontSize: 12,
      color: mono.subtext,
      marginTop: 2,
    },
    heroActionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    heroPrimaryBtn: {
      flex: 2,
      backgroundColor: mono.heroBg,
      paddingVertical: 10,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroPrimaryBtnText: {
      color: mono.heroFg,
      fontSize: 12.5,
      fontWeight: '700',
    },
    heroSecondaryBtn: {
      flex: 1,
      backgroundColor: mono.elevated,
      borderWidth: 1,
      borderColor: mono.border,
      paddingVertical: 10,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroSecondaryBtnText: {
      color: mono.text,
      fontSize: 12.5,
      fontWeight: '700',
    },
    backupTimeText: {
      fontSize: 11,
      color: mono.muted,
      marginTop: 8,
      textAlign: 'center',
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      color: mono.muted,
      letterSpacing: 1.0,
      marginBottom: 8,
      marginTop: 4,
      paddingHorizontal: 4,
    },
    card: {
      backgroundColor: mono.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: mono.border,
      marginBottom: 18,
      overflow: 'hidden',
      ...(isDark
        ? {}
        : {
            shadowColor: '#18181b',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 8,
            elevation: 1,
          }),
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 12,
    },
    rowBorderTop: {
      borderTopWidth: 1,
      borderTopColor: mono.border,
    },
    iconBox: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: mono.elevated,
      borderWidth: 1,
      borderColor: mono.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowTextCol: {
      flex: 1,
    },
    rowTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: mono.text,
    },
    rowSubtitle: {
      fontSize: 12,
      color: mono.subtext,
      marginTop: 2,
    },
    toggleTrack: {
      width: 44,
      height: 24,
      borderRadius: 12,
      borderWidth: 1,
      justifyContent: 'center',
      paddingHorizontal: 2.5,
    },
    toggleKnob: {
      width: 17,
      height: 17,
      borderRadius: 8.5,
    },
    toggleKnobOn: {
      alignSelf: 'flex-end',
    },
    segmentedRow: {
      flexDirection: 'row',
      gap: 6,
      marginTop: 10,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderRadius: 10,
      backgroundColor: mono.elevated,
      borderWidth: 1,
      borderColor: mono.border,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: mono.heroBg,
      borderColor: mono.heroBg,
    },
    segmentText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: mono.subtext,
    },
    segmentTextActive: {
      color: mono.heroFg,
    },
    swatchRow: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 12,
    },
    swatchOuter: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchInner: {
      width: 22,
      height: 22,
      borderRadius: 11,
    },
    sliderSection: {
      paddingHorizontal: 16,
      paddingVertical: 6,
    },
    subHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: mono.border,
      backgroundColor: mono.bg,
    },
    subBackBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      width: 80,
    },
    subBackText: {
      fontSize: 14,
      fontWeight: '700',
      color: mono.text,
    },
    subTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: mono.text,
    },
    diagRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    diagLabel: {
      fontSize: 13.5,
      color: mono.subtext,
      fontWeight: '600',
    },
    diagValue: {
      fontSize: 13.5,
      color: mono.text,
      fontWeight: '700',
    },
    primaryActionBtn: {
      backgroundColor: mono.heroBg,
      paddingVertical: 13,
      borderRadius: 14,
      alignItems: 'center',
    },
    primaryActionBtnText: {
      color: mono.heroFg,
      fontSize: 13.5,
      fontWeight: '800',
    },
    tipBlock: {
      padding: 16,
    },
    faqItem: {
      padding: 16,
    },
    faqHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    resetBtn: {
      margin: 14,
      marginTop: 6,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: mono.elevated,
      borderWidth: 1,
      borderColor: mono.border,
      alignItems: 'center',
    },
    resetBtnConfirm: {
      backgroundColor: `${tokens.crimson}18`,
      borderColor: `${tokens.crimson}45`,
    },
    resetBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: mono.subtext,
    },
    resetBtnTextConfirm: {
      color: tokens.crimson,
    },
  });
