import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { settingsService } from '../services/SettingsService';

interface PresentationScreenProps {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onBack?: () => void;
  accentColor?: string;
}

export const PresentationScreen: React.FC<PresentationScreenProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onBack,
}) => {
  const { isDark, tokens } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  // Matte monochromatic palette aligned with HomeScreen & MediaScreen
  const mono = {
    bg: isDark ? '#1e1e20' : '#f4f4f5',
    card: isDark ? '#27272a' : '#ffffff',
    elevated: isDark ? '#323236' : '#ececef',
    border: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.09)',
    text: isDark ? '#ececef' : '#18181b',
    subtext: isDark ? '#a1a1aa' : '#52525b',
    icon: isDark ? '#e4e4e7' : '#27272a',
    heroBg: isDark ? '#ececef' : '#18181b',
    heroFg: isDark ? '#18181b' : '#ffffff',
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

  // Timer State (Target in seconds, default 15 minutes = 900s)
  const [targetSeconds, setTargetSeconds] = useState<number>(900);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(900);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [blankScreenActive, setBlankScreenActive] = useState<boolean>(false);
  const [whiteScreenActive, setWhiteScreenActive] = useState<boolean>(false);

  const alerted5Min = useRef<boolean>(false);
  const alerted1Min = useRef<boolean>(false);
  const timerIntervalRef = useRef<any>(null);

  useEffect(() => {
    if (isTimerRunning) {
      timerIntervalRef.current = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(timerIntervalRef.current);
            setIsTimerRunning(false);
            if (settingsService.getSettings().presentationTimerHaptics) {
              hapticsService.warning();
            }
            return 0;
          }

          if (prev === 300 && !alerted5Min.current) {
            alerted5Min.current = true;
            if (settingsService.getSettings().presentationTimerHaptics) {
              hapticsService.medium();
              setTimeout(() => hapticsService.medium(), 250);
            }
          }

          if (prev === 60 && !alerted1Min.current) {
            alerted1Min.current = true;
            if (settingsService.getSettings().presentationTimerHaptics) {
              hapticsService.medium();
              setTimeout(() => hapticsService.medium(), 200);
              setTimeout(() => hapticsService.medium(), 400);
            }
          }

          return prev - 1;
        });
      }, 1000);
    } else if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [isTimerRunning]);

  const toggleTimer = () => {
    hapticsService.light();
    setIsTimerRunning(!isTimerRunning);
  };

  const resetTimer = () => {
    hapticsService.light();
    setIsTimerRunning(false);
    setSecondsRemaining(targetSeconds);
    alerted5Min.current = false;
    alerted1Min.current = false;
  };

  const selectDuration = (secs: number) => {
    hapticsService.light();
    setIsTimerRunning(false);
    setTargetSeconds(secs);
    setSecondsRemaining(secs);
    alerted5Min.current = false;
    alerted1Min.current = false;
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleNextSlide = () => {
    socketService.key('right', 'tap');
    hapticsService.medium();
  };

  const handlePrevSlide = () => {
    socketService.key('left', 'tap');
    hapticsService.light();
  };

  const handleStartSlideshow = () => {
    socketService.key('f5', 'tap');
    hapticsService.light();
  };

  const handleFromCurrentSlide = () => {
    socketService.shortcut(['shift', 'f5']);
    hapticsService.light();
  };

  const handleEndSlideshow = () => {
    socketService.key('esc', 'tap');
    setBlankScreenActive(false);
    setWhiteScreenActive(false);
    hapticsService.light();
  };

  const handleToggleBlackScreen = () => {
    socketService.key('b', 'tap');
    setBlankScreenActive(!blankScreenActive);
    setWhiteScreenActive(false);
    hapticsService.light();
  };

  const handleToggleWhiteScreen = () => {
    socketService.key('w', 'tap');
    setWhiteScreenActive(!whiteScreenActive);
    setBlankScreenActive(false);
    hapticsService.light();
  };

  return (
    <View style={[styles.container, { backgroundColor: mono.bg }]}>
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
            {isFullscreen && onBack && (
              <TouchableOpacity
                style={[styles.pillBtn, { backgroundColor: mono.card, borderColor: mono.border }]}
                onPress={() => {
                  hapticsService.light();
                  onBack();
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.pillBtnText, { color: mono.text }]}>← Back</Text>
              </TouchableOpacity>
            )}
            <View style={[styles.headerDot, { backgroundColor: mono.text }]} />
            <Text style={[styles.headerTitle, { color: mono.subtext }]}>PRESENTATION DECK</Text>
          </View>

          {onToggleFullscreen && (
            <TouchableOpacity
              style={[styles.pillBtn, { backgroundColor: mono.card, borderColor: mono.border }]}
              onPress={onToggleFullscreen}
              activeOpacity={0.8}
            >
              <Text style={[styles.pillBtnText, { color: mono.text }]}>
                {isFullscreen ? '✕ Exit' : '⛶ Fullscreen'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Rehearsal Countdown Timer Card */}
        <View style={[styles.timerCard, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}>
          <View style={styles.timerHeader}>
            <View style={styles.timerStatusCol}>
              <Text style={[styles.sectionLabel, { color: mono.subtext }]}>REHEARSAL TIMER</Text>
              <Text
                style={[
                  styles.timerStateBadge,
                  { color: isTimerRunning ? tokens.emerald : mono.subtext },
                ]}
              >
                {isTimerRunning ? '● RUNNING' : '❚❚ PAUSED'}
              </Text>
            </View>
            <View style={[styles.hapticBadge, { backgroundColor: mono.elevated, borderColor: mono.border }]}>
              <Text style={[styles.hapticBadgeText, { color: mono.subtext }]}>Alerts at 5m & 1m</Text>
            </View>
          </View>

          {/* Big Digital Clock */}
          <Text
            style={[
              styles.timerDigits,
              { color: secondsRemaining <= 60 ? tokens.crimson : mono.text },
            ]}
          >
            {formatTime(secondsRemaining)}
          </Text>

          {/* Duration Preset Selector */}
          <View style={styles.presetRow}>
            {[
              { label: '5m', sec: 300 },
              { label: '10m', sec: 600 },
              { label: '15m', sec: 900 },
              { label: '20m', sec: 1200 },
              { label: '30m', sec: 1800 },
            ].map((p) => {
              const isSelected = targetSeconds === p.sec;
              return (
                <TouchableOpacity
                  key={p.label}
                  style={[
                    styles.presetBtn,
                    {
                      backgroundColor: isSelected ? mono.heroBg : mono.elevated,
                      borderColor: isSelected ? mono.heroBg : mono.border,
                    },
                  ]}
                  onPress={() => selectDuration(p.sec)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.presetBtnText,
                      { color: isSelected ? mono.heroFg : mono.text },
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Timer Controls */}
          <View style={styles.timerControlsRow}>
            <TouchableOpacity
              style={[styles.timerMainBtn, { backgroundColor: mono.heroBg }]}
              onPress={toggleTimer}
              activeOpacity={0.85}
            >
              <Text style={[styles.timerMainBtnText, { color: mono.heroFg }]}>
                {isTimerRunning ? 'Pause Timer ❚❚' : 'Start Timer ▶'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.timerResetBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={resetTimer}
              activeOpacity={0.8}
            >
              <Text style={[styles.timerResetBtnText, { color: mono.text }]}>Reset ↺</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Slideshow Shortcuts Toolbar */}
        <View style={[styles.hotkeysCard, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}>
          <Text style={[styles.sectionLabel, { color: mono.subtext, marginBottom: 10 }]}>
            SLIDESHOW SHORTCUTS
          </Text>
          <View style={styles.hotkeysGrid}>
            <TouchableOpacity
              style={[styles.hotkeyBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={handleStartSlideshow}
              activeOpacity={0.8}
            >
              <Text style={[styles.hotkeyKey, { color: mono.text }]}>F5</Text>
              <Text style={[styles.hotkeyLabel, { color: mono.subtext }]}>Start Show</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.hotkeyBtn, { backgroundColor: mono.elevated, borderColor: mono.border }]}
              onPress={handleFromCurrentSlide}
              activeOpacity={0.8}
            >
              <Text style={[styles.hotkeyKey, { color: mono.text }]}>⇧ F5</Text>
              <Text style={[styles.hotkeyLabel, { color: mono.subtext }]}>Current</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.hotkeyBtn,
                {
                  backgroundColor: blankScreenActive ? mono.heroBg : mono.elevated,
                  borderColor: blankScreenActive ? mono.heroBg : mono.border,
                },
              ]}
              onPress={handleToggleBlackScreen}
              activeOpacity={0.8}
            >
              <Text style={[styles.hotkeyKey, { color: blankScreenActive ? mono.heroFg : mono.text }]}>B</Text>
              <Text style={[styles.hotkeyLabel, { color: blankScreenActive ? mono.heroFg : mono.subtext }]}>
                {blankScreenActive ? 'Unhide' : 'Black'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.hotkeyBtn,
                {
                  backgroundColor: whiteScreenActive ? mono.heroBg : mono.elevated,
                  borderColor: whiteScreenActive ? mono.heroBg : mono.border,
                },
              ]}
              onPress={handleToggleWhiteScreen}
              activeOpacity={0.8}
            >
              <Text style={[styles.hotkeyKey, { color: whiteScreenActive ? mono.heroFg : mono.text }]}>W</Text>
              <Text style={[styles.hotkeyLabel, { color: whiteScreenActive ? mono.heroFg : mono.subtext }]}>
                {whiteScreenActive ? 'Unhide' : 'White'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.hotkeyBtn,
                { backgroundColor: `${tokens.crimson}14`, borderColor: `${tokens.crimson}35` },
              ]}
              onPress={handleEndSlideshow}
              activeOpacity={0.8}
            >
              <Text style={[styles.hotkeyKey, { color: tokens.crimson }]}>Esc</Text>
              <Text style={[styles.hotkeyLabel, { color: tokens.crimson }]}>End</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Giant Thumb-Friendly Slide Trigger Pads */}
        <View style={styles.padsSection}>
          <TouchableOpacity
            style={[styles.prevSlidePad, { backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}
            onPress={handlePrevSlide}
            activeOpacity={0.8}
          >
            <Svg
              width="34"
              height="34"
              viewBox="0 0 24 24"
              fill="none"
              stroke={mono.icon}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <Path d="M15 18l-6-6 6-6" />
            </Svg>
            <Text style={[styles.prevSlideText, { color: mono.text }]}>PREV SLIDE</Text>
            <Text style={[styles.slideKeyHint, { color: mono.subtext }]}>Left / PgUp</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.nextSlidePad, { backgroundColor: mono.heroBg, borderColor: mono.heroBg }]}
            onPress={handleNextSlide}
            activeOpacity={0.85}
          >
            <Svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke={mono.heroFg}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <Path d="M9 18l6-6-6-6" />
            </Svg>
            <Text style={[styles.nextSlideText, { color: mono.heroFg }]}>NEXT SLIDE</Text>
            <Text style={[styles.nextSlideKeyHint, { color: mono.heroFg, opacity: 0.7 }]}>
              Right / PgDn / Space
            </Text>
          </TouchableOpacity>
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
  pillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  pillBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timerCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  timerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 6,
  },
  timerStatusCol: {
    gap: 2,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.0,
  },
  timerStateBadge: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  hapticBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  hapticBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  timerDigits: {
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
    marginVertical: 6,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
    width: '100%',
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timerControlsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  timerMainBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerMainBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  timerResetBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerResetBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  hotkeysCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
  },
  hotkeysGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  hotkeyBtn: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 3,
  },
  hotkeyKey: {
    fontSize: 13,
    fontWeight: '800',
  },
  hotkeyLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  padsSection: {
    flexDirection: 'row',
    gap: 10,
    minHeight: 165,
  },
  prevSlidePad: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    gap: 4,
  },
  prevSlideText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  slideKeyHint: {
    fontSize: 10,
    fontWeight: '600',
  },
  nextSlidePad: {
    flex: 1.45,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    gap: 4,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  nextSlideText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  nextSlideKeyHint: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
