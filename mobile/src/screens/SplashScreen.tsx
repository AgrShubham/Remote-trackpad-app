import React, { useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  StatusBar,
  Image,
} from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import { DarkTokens } from '../theme/cyberTokens';

const APP_LOGO = require('../assets/images/app-logo.png');

const { width } = Dimensions.get('window');

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const { isDark, tokens, accent } = useTheme();
  const styles = useMemo(() => createStyles(tokens, accent, isDark), [tokens, accent, isDark]);
  const pulseAnim = useRef(new Animated.Value(0.95)).current;
  const ringScale1 = useRef(new Animated.Value(0.85)).current;
  const ringOpacity1 = useRef(new Animated.Value(0.75)).current;
  const ringScale2 = useRef(new Animated.Value(0.65)).current;
  const ringOpacity2 = useRef(new Animated.Value(0.85)).current;
  const contentFade = useRef(new Animated.Value(1)).current;
  const containerFade = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // 1. Pulse Logo Loop
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.94,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // 3. Radar Wave 1 Loop
    const ring1Loop = Animated.loop(
      Animated.parallel([
        Animated.timing(ringScale1, {
          toValue: 1.8,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity1, {
          toValue: 0,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    ring1Loop.start();

    // 4. Radar Wave 2 Loop (Offset)
    const ring2Loop = Animated.loop(
      Animated.sequence([
        Animated.delay(450),
        Animated.parallel([
          Animated.timing(ringScale2, {
            toValue: 1.6,
            duration: 1400,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(ringOpacity2, {
            toValue: 0,
            duration: 1400,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    ring2Loop.start();

    // 5. Progress Bar
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 1400,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    // 6. Transition Out after ~1.6 seconds
    const timer = setTimeout(() => {
      Animated.timing(containerFade, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(() => {
        pulseLoop.stop();
        ring1Loop.stop();
        ring2Loop.stop();
        onFinish();
      });
    }, 1600);

    return () => {
      clearTimeout(timer);
      pulseLoop.stop();
      ring1Loop.stop();
      ring2Loop.stop();
    };
  }, []);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: containerFade }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={tokens.bgObsidian}
      />

      {/* Background Radial Glow */}
      <View style={styles.glowBg}>
        <Svg width={width} height={width} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={accent.primary} stopOpacity={isDark ? '0.28' : '0.16'} />
              <Stop offset="55%" stopColor={tokens.cyan} stopOpacity={isDark ? '0.08' : '0.05'} />
              <Stop offset="100%" stopColor={tokens.bgObsidian} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="100" cy="100" r="100" fill="url(#splashGlow)" />
        </Svg>
      </View>

      <Animated.View style={[styles.contentWrapper, { opacity: contentFade }]}>
        {/* Animated Radar + Official Brand Logo */}
        <View style={styles.radarContainer}>
          {/* Radar Ring 1 */}
          <Animated.View
            style={[
              styles.radarRing,
              {
                borderColor: accent.primary,
                transform: [{ scale: ringScale1 }],
                opacity: ringOpacity1,
              },
            ]}
          />

          {/* Radar Ring 2 */}
          <Animated.View
            style={[
              styles.radarRing,
              {
                borderColor: tokens.cyan,
                transform: [{ scale: ringScale2 }],
                opacity: ringOpacity2,
              },
            ]}
          />

          {/* Official Logo Container */}
          <Animated.View
            style={[
              styles.logoFrame,
              {
                transform: [{ scale: pulseAnim }],
              },
            ]}
          >
            <Image source={APP_LOGO} style={styles.logoImage} resizeMode="cover" fadeDuration={0} />
          </Animated.View>
        </View>

        {/* Branding Typography */}
        <View style={styles.titleSection}>
          <Text style={styles.brandTitle}>Remote Trackpad Pro</Text>
          <View style={styles.subtitlePill}>
            <View style={[styles.subtitleDot, { backgroundColor: accent.primary }]} />
            <Text style={styles.brandSubtitle}>HIGH-PRECISION WIRELESS INTERFACE</Text>
          </View>
        </View>

        {/* Loading Progress Subsystem */}
        <View style={styles.loadingSection}>
          <View style={styles.progressBarTrack}>
            <Animated.View style={[styles.progressBarFill, { width: progressWidth }]} />
          </View>
          <Text style={styles.statusCaption}>INITIALIZING ULTRA-LOW LATENCY ENGINE</Text>
        </View>
      </Animated.View>

      {/* Footer Version Tag */}
      <View style={styles.footer}>
        <Text style={styles.footerVersion}>v2.0.0 • HARDWARE ACCELERATED UDP</Text>
      </View>
    </Animated.View>
  );
};

const createStyles = (
  tokens: typeof DarkTokens,
  accent: { primary: string; glow: string; border: string; bgSoft: string },
  isDark: boolean
) =>
  StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: tokens.bgObsidian,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99999,
  },
  glowBg: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarContainer: {
    width: 156,
    height: 156,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
  },
  radarRing: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 40,
    borderWidth: 1.5,
  },
  logoFrame: {
    width: 108,
    height: 108,
    borderRadius: 28,
    backgroundColor: tokens.cardBase,
    borderWidth: 1.5,
    borderColor: accent.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: accent.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: isDark ? 0.65 : 0.25,
    shadowRadius: 24,
    elevation: 14,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 38,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: tokens.textWhite,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  subtitlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    backgroundColor: accent.bgSoft,
    borderWidth: 1,
    borderColor: accent.border,
  },
  subtitleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 7,
  },
  brandSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: accent.primary,
    letterSpacing: 1.6,
  },
  loadingSection: {
    width: 264,
    alignItems: 'center',
  },
  progressBarTrack: {
    width: 216,
    height: 3.5,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 27, 0.08)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: accent.primary,
    borderRadius: 2,
  },
  statusCaption: {
    fontSize: 9,
    fontWeight: '600',
    color: tokens.textMuted,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 24,
  },
  footerVersion: {
    fontSize: 10,
    fontWeight: '600',
    color: tokens.textMuted,
    letterSpacing: 1.4,
  },
  });

