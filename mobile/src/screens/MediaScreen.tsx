import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path, Rect, Polygon } from 'react-native-svg';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';

interface MediaScreenProps {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const MediaScreen: React.FC<MediaScreenProps> = ({
  isFullscreen,
  onToggleFullscreen,
}) => {
  const { isDark, tokens } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const [volume, setVolume] = useState<number>(60);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Matte monochromatic palette aligned with HomeScreen
  const mono = {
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
  };

  const lightShadow = !isDark
    ? {
        shadowColor: '#18181b',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
      }
    : undefined;

  const trackRef = useRef<View>(null);
  const trackWidthRef = useRef<number>(240);
  const trackPageXRef = useRef<number>(0);
  const lastEmittedVolRef = useRef<number>(60);

  const triggerKey = (keyName: string) => {
    socketService.key(keyName, 'tap');
    hapticsService.light();
  };

  const handlePlayPause = () => {
    socketService.key('media_play_pause', 'tap');
    setIsPlaying(!isPlaying);
    hapticsService.medium();
  };

  const handleMuteToggle = () => {
    socketService.key('media_volume_mute', 'tap');
    setIsMuted(!isMuted);
    hapticsService.light();
  };

  const stepVolume = (delta: number) => {
    const nextVol = Math.max(0, Math.min(100, volume + delta));
    setVolume(nextVol);
    if (delta > 0) {
      socketService.key('media_volume_up', 'tap');
    } else {
      socketService.key('media_volume_down', 'tap');
    }
    hapticsService.light();
  };

  const updateVolumeFromPageX = (pageX: number) => {
    const w = trackWidthRef.current || 240;
    const x = pageX - trackPageXRef.current;
    const fraction = Math.max(0, Math.min(1, x / w));
    const newVol = Math.round(fraction * 100);
    setVolume(newVol);

    const diff = newVol - lastEmittedVolRef.current;
    if (Math.abs(diff) >= 4) {
      const steps = Math.min(Math.abs(Math.round(diff / 4)), 3);
      for (let i = 0; i < steps; i++) {
        socketService.key(diff > 0 ? 'media_volume_up' : 'media_volume_down', 'tap');
      }
      lastEmittedVolRef.current = newVol;
      hapticsService.light();
    }
  };

  const volumePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        updateVolumeFromPageX(evt.nativeEvent.pageX);
      },
      onPanResponderMove: (evt) => {
        updateVolumeFromPageX(evt.nativeEvent.pageX);
      },
    })
  ).current;

  return (
    <View style={[styles.container, { backgroundColor: mono.bg }, isFullscreen && styles.containerFullscreen]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isLandscape && { maxWidth: 680, width: '100%', alignSelf: 'center' },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Monochromatic Header */}
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={[styles.headerDot, { backgroundColor: mono.text }]} />
            <Text style={[styles.headerTitle, { color: mono.subtext }]}>MEDIA DECK</Text>
          </View>
          {onToggleFullscreen && (
            <TouchableOpacity
              style={[
                styles.fullscreenBtn,
                { backgroundColor: mono.card, borderColor: mono.border },
              ]}
              onPress={onToggleFullscreen}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.fullscreenBtnText, { color: mono.text }]}>
                {isFullscreen ? '✕ Exit' : '⛶ Fullscreen'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Master Volume Scrubber Card */}
        <View style={[styles.card, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLeft}>
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </Svg>
              <Text style={[styles.cardTitle, { color: mono.text }]}>Master Volume</Text>
            </View>
            <View
              style={[
                styles.volBadge,
                {
                  backgroundColor: isMuted ? `${tokens.crimson}18` : mono.elevated,
                  borderColor: isMuted ? `${tokens.crimson}40` : mono.border,
                },
              ]}
            >
              <Text style={[styles.volBadgeText, { color: isMuted ? tokens.crimson : mono.text }]}>
                {isMuted ? 'MUTED' : `${volume}%`}
              </Text>
            </View>
          </View>

          {/* Interactive Volume Track */}
          <View style={styles.sliderHitArea} {...volumePanResponder.panHandlers}>
            <View
              ref={trackRef}
              style={[styles.sliderTrack, { backgroundColor: mono.trackBg }]}
              onLayout={() => {
                trackRef.current?.measure((_x, _y, w, _h, pageX) => {
                  if (w > 0) {
                    trackWidthRef.current = w;
                    trackPageXRef.current = pageX;
                  }
                });
              }}
            >
              <View
                style={[
                  styles.sliderFill,
                  {
                    width: `${volume}%`,
                    backgroundColor: isMuted ? mono.muted : mono.text,
                  },
                ]}
              />
              <View
                style={[
                  styles.sliderThumb,
                  {
                    left: `${volume}%`,
                    backgroundColor: isMuted ? mono.muted : mono.text,
                    borderColor: mono.card,
                  },
                ]}
              />
            </View>
          </View>

          {/* Fine Tuning Buttons & Mute */}
          <View style={styles.volControlsRow}>
            <TouchableOpacity
              style={[styles.volStepBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => stepVolume(-4)}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.volStepText, { color: mono.text }]}>− 4%</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.muteBtn,
                {
                  backgroundColor: isMuted ? `${tokens.crimson}18` : mono.elevated,
                  borderColor: isMuted ? `${tokens.crimson}45` : mono.border,
                },
              ]}
              onPress={handleMuteToggle}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg
                width={14}
                height={14}
                viewBox="0 0 24 24"
                fill="none"
                stroke={isMuted ? tokens.crimson : mono.icon}
                strokeWidth={2}
              >
                <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <Path d="M23 9l-6 6" />
                <Path d="M17 9l6 6" />
              </Svg>
              <Text style={[styles.muteBtnText, { color: isMuted ? tokens.crimson : mono.text }]}>
                {isMuted ? 'Unmute' : 'Mute'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.volStepBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => stepVolume(4)}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.volStepText, { color: mono.text }]}>+ 4%</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Primary Playback Transport Pod */}
        <View style={[styles.card, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}>
          <Text style={[styles.podSectionLabel, { color: mono.subtext }]}>PLAYBACK TRANSPORT</Text>

          <View style={styles.mainTransportRow}>
            {/* Previous Track */}
            <TouchableOpacity
              style={[styles.skipBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('media_previous')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Polygon points="19 20 9 12 19 4 19 20" />
                <Path d="M5 19V5" />
              </Svg>
            </TouchableOpacity>

            {/* Monochromatic High-Contrast Play / Pause */}
            <TouchableOpacity
              style={[styles.playPauseBtn, { backgroundColor: mono.heroBg }]}
              onPress={handlePlayPause}
              activeOpacity={0.85}
              focusable={false}
            >
              {isPlaying ? (
                <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={mono.heroFg} strokeWidth={2}>
                  <Rect x="6" y="4" width="4" height="16" rx="1" fill={mono.heroFg} />
                  <Rect x="14" y="4" width="4" height="16" rx="1" fill={mono.heroFg} />
                </Svg>
              ) : (
                <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={mono.heroFg} strokeWidth={2}>
                  <Polygon points="6 4 20 12 6 20 6 4" fill={mono.heroFg} />
                </Svg>
              )}
            </TouchableOpacity>

            {/* Next Track */}
            <TouchableOpacity
              style={[styles.skipBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('media_next')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Polygon points="5 4 15 12 5 20 5 4" />
                <Path d="M19 5v14" />
              </Svg>
            </TouchableOpacity>
          </View>

          {/* Video Seek & Instant Scrub Row */}
          <View style={styles.seekRow}>
            <TouchableOpacity
              style={[styles.seekBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('left')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.seekBtnText, { color: mono.text }]}>« −10s</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.spaceBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('space')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.spaceBtnText, { color: mono.text }]}>Space ⎵</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.seekBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('right')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Text style={[styles.seekBtnText, { color: mono.text }]}>+10s »</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Streaming & Video Tools Card */}
        <View style={[styles.card, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}>
          <Text style={[styles.podSectionLabel, { color: mono.subtext }]}>STREAMING & CINEMA CONTROLS</Text>
          <View style={styles.toolsGrid}>
            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('f')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
              </Svg>
              <Text style={[styles.toolBtnTitle, { color: mono.text }]}>Fullscreen</Text>
              <View style={[styles.keyPill, { backgroundColor: mono.card, borderColor: mono.border }]}>
                <Text style={[styles.toolBtnKey, { color: mono.subtext }]}>F</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('c')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </Svg>
              <Text style={[styles.toolBtnTitle, { color: mono.text }]}>Subtitles</Text>
              <View style={[styles.keyPill, { backgroundColor: mono.card, borderColor: mono.border }]}>
                <Text style={[styles.toolBtnKey, { color: mono.subtext }]}>C</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={() => triggerKey('esc')}
              activeOpacity={0.8}
              focusable={false}
            >
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth={2}>
                <Path d="M18 6L6 18" />
                <Path d="M6 6l12 12" />
              </Svg>
              <Text style={[styles.toolBtnTitle, { color: mono.text }]}>Exit</Text>
              <View style={[styles.keyPill, { backgroundColor: mono.card, borderColor: mono.border }]}>
                <Text style={[styles.toolBtnKey, { color: mono.subtext }]}>Esc</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  containerFullscreen: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  scrollContent: {
    paddingBottom: 28,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  headerTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  fullscreenBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  fullscreenBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  volBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  volBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  sliderHitArea: {
    paddingVertical: 12,
    marginBottom: 8,
  },
  sliderTrack: {
    height: 6,
    borderRadius: 3,
    position: 'relative',
    justifyContent: 'center',
  },
  sliderFill: {
    height: '100%',
    borderRadius: 3,
  },
  sliderThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2.5,
    marginLeft: -9,
  },
  volControlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  volStepBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  volStepText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  muteBtn: {
    flex: 1.2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muteBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  podSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 16,
    textAlign: 'center',
  },
  mainTransportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    marginBottom: 20,
  },
  skipBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playPauseBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  seekRow: {
    flexDirection: 'row',
    gap: 8,
  },
  seekBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  spaceBtn: {
    flex: 1.25,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spaceBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  toolsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  toolBtn: {
    flex: 1,
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  toolBtnTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  keyPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  toolBtnKey: {
    fontSize: 10,
    fontWeight: '700',
  },
});
