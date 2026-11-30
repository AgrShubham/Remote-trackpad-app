import React, { useState, useRef, useEffect } from 'react';
import {
  Text,
  TouchableOpacity,
  StyleSheet,
  View,
} from 'react-native';
import { audioService } from '../services/AudioService';
import { hapticsService } from '../services/HapticsService';
import { settingsService } from '../services/SettingsService';
import { useTheme } from '../theme/ThemeContext';

interface KeycapProps {
  label: string;
  hint?: string;
  subLabel?: string;
  code: string;
  longPressCode?: string;
  longPressLabel?: string;
  widthFactor?: number;
  height?: number;
  isLatched?: boolean;
  hasLed?: boolean;
  ledOn?: boolean;
  accentColor?: string;
  shape?: 'rounded' | 'pill';
  type?: 'standard' | 'spacebar' | 'enter' | 'modifier' | 'utility';
  showPreviewBubble?: boolean;
  repeatOnHold?: boolean;
  onPress: (code: string) => void;
  onLongPress?: (code: string) => void;
}

export const Keycap: React.FC<KeycapProps> = ({
  label,
  hint,
  subLabel,
  code,
  longPressCode,
  longPressLabel,
  widthFactor = 1,
  height = 45,
  isLatched = false,
  hasLed = false,
  ledOn = false,
  accentColor,
  shape = 'rounded',
  type = 'standard',
  showPreviewBubble = false,
  repeatOnHold = false,
  onPress,
  onLongPress,
}) => {
  const { isDark, tokens, accent } = useTheme();
  const [isPressed, setIsPressed] = useState(false);
  const [isLongActive, setIsLongActive] = useState(false);

  const longTriggeredRef = useRef(false);
  const repeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = () => {
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const handlePressIn = () => {
    setIsPressed(true);
    setIsLongActive(false);
    longTriggeredRef.current = false;
    if (settingsService.getSettings().keyboardSoundEnabled) {
      audioService.playKey(
        type === 'spacebar' ? 'spacebar' : type === 'enter' ? 'enter' : 'standard'
      );
    }
    hapticsService.keyboard(type === 'spacebar');
  };

  const handlePressOut = () => {
    clearTimers();
    setIsPressed(false);
    setIsLongActive(false);
  };

  const handlePress = () => {
    if (longTriggeredRef.current) {
      longTriggeredRef.current = false;
      return;
    }
    onPress(code);
  };

  const handleLongPress = () => {
    if (repeatOnHold) {
      longTriggeredRef.current = true;
      hapticsService.light();
      onPress(code);
      clearTimers();
      repeatIntervalRef.current = setInterval(() => {
        onPress(code);
      }, 65);
      return;
    }

    if (longPressCode) {
      longTriggeredRef.current = true;
      setIsLongActive(true);
      hapticsService.medium();
      onPress(longPressCode);
      return;
    }

    if (onLongPress) {
      longTriggeredRef.current = true;
      setIsLongActive(true);
      hapticsService.medium();
      onLongPress(code);
    }
  };

  const isTonalKey = type === 'modifier' || type === 'utility';
  const isEnterKey = type === 'enter';
  const isSpacebar = type === 'spacebar';
  const isPill = shape === 'pill';

  const keyBg = isEnterKey
    ? accent.primary
    : isLatched
    ? accent.bgSoft
    : isTonalKey
    ? isDark
      ? '#26282e'
      : '#d5d9e2'
    : isSpacebar
    ? isDark
      ? '#34363e'
      : '#ffffff'
    : isDark
    ? '#32343a'
    : '#ffffff';

  const keyBgPressed = isEnterKey
    ? accent.primary
    : isTonalKey
    ? isDark
      ? '#353841'
      : '#c4c9d4'
    : isDark
    ? '#454852'
    : '#e5e7eb';

  const radius = isPill ? 999 : 8;
  const topHint = hint || subLabel;
  const bubbleText = isLongActive
    ? longPressLabel || topHint || longPressCode || label
    : label;

  return (
    <View style={[styles.wrapper, { flex: widthFactor, height }]}>
      {/* Gboard-style floating tap & long-press preview bubble */}
      {isPressed && showPreviewBubble && settingsService.getSettings().keyboardPreviewBubbles && (
        <View
          pointerEvents="none"
          style={[
            styles.previewBubble,
            {
              bottom: height + 6,
              backgroundColor: isLongActive
                ? accent.primary
                : isDark
                ? '#454854'
                : '#ffffff',
              borderColor: isLongActive
                ? accent.primary
                : isDark
                ? 'rgba(255,255,255,0.14)'
                : 'rgba(0,0,0,0.12)',
            },
          ]}
        >
          <Text
            style={[
              styles.previewBubbleText,
              {
                color: isLongActive ? '#ffffff' : tokens.textWhite,
              },
            ]}
          >
            {bubbleText}
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={[
          styles.keyTouchable,
          {
            borderRadius: radius,
            backgroundColor: isPressed ? keyBgPressed : keyBg,
            borderBottomWidth: isDark ? 1.5 : 2,
            borderBottomColor: isEnterKey
              ? accent.primary
              : isDark
              ? 'rgba(0,0,0,0.45)'
              : 'rgba(15,23,42,0.18)',
            borderColor: isLatched ? accent.border : 'transparent',
            borderWidth: isLatched ? 1 : 0,
          },
          isPressed && styles.keyPressed,
        ]}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        onLongPress={handleLongPress}
        delayLongPress={280}
        activeOpacity={1}
        focusable={false}
      >
        {/* Optional LED Status Indicator (e.g. Shift / Caps / Ctrl / Alt) */}
        {hasLed && (
          <View
            style={[
              styles.led,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.18)' },
              ledOn && {
                backgroundColor: accent.primary,
                shadowColor: accent.primary,
                shadowOpacity: 0.9,
                shadowRadius: 4,
              },
            ]}
          />
        )}

        {/* Top-Right Gboard Secondary Symbol Hint */}
        {topHint ? (
          <Text
            style={[
              styles.hintText,
              {
                color: isLatched
                  ? accent.primary
                  : isDark
                  ? 'rgba(236, 236, 239, 0.55)'
                  : 'rgba(24, 24, 27, 0.50)',
              },
            ]}
            numberOfLines={1}
          >
            {topHint}
          </Text>
        ) : null}

        <Text
          style={[
            styles.labelText,
            {
              color: isEnterKey
                ? '#ffffff'
                : isLatched
                ? accent.primary
                : isTonalKey
                ? isDark
                  ? '#d4d4d8'
                  : '#27272a'
                : tokens.textWhite,
            },
            isEnterKey && styles.labelTextEnter,
            isTonalKey && styles.labelTextTonal,
            isSpacebar && styles.labelTextSpace,
            accentColor && !isEnterKey ? { color: accentColor } : null,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 2.5,
    position: 'relative',
    alignItems: 'center',
  },
  keyTouchable: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
    position: 'relative',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 1.5,
  },
  keyPressed: {
    transform: [{ translateY: 0.8 }],
  },
  hintText: {
    position: 'absolute',
    top: 2.5,
    right: 4.5,
    fontSize: 9.5,
    fontWeight: '600',
    lineHeight: 11,
  },
  labelText: {
    fontSize: 19,
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  labelTextTonal: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  labelTextEnter: {
    fontSize: 17,
    fontWeight: '700',
  },
  labelTextSpace: {
    fontSize: 11,
    fontWeight: '600',
    opacity: 0.65,
    letterSpacing: 0.5,
  },
  led: {
    position: 'absolute',
    top: 5,
    left: 6,
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
  },
  previewBubble: {
    position: 'absolute',
    minWidth: 44,
    height: 48,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  previewBubbleText: {
    fontSize: 22,
    fontWeight: '500',
  },
});
