import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  Animated,
  Easing,
  StatusBar,
  Image,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';

const APP_LOGO = require('../assets/images/app-logo.png');

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const { isDark } = useTheme();
  const bg = isDark ? '#07080c' : '#ffffff';

  const logoScale = useRef(new Animated.Value(0.92)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const containerFade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(containerFade, {
        toValue: 0,
        duration: 240,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }).start(() => onFinish());
    }, 1050);

    return () => clearTimeout(timer);
  }, [containerFade, logoOpacity, logoScale, onFinish]);

  return (
    <Animated.View style={[styles.container, { backgroundColor: bg, opacity: containerFade }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={bg}
      />
      <Animated.View
        style={[
          styles.logoWrap,
          {
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(24, 24, 27, 0.08)',
          },
        ]}
      >
        <Image source={APP_LOGO} style={styles.logoImage} resizeMode="cover" />
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    width: 108,
    height: 108,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
});
