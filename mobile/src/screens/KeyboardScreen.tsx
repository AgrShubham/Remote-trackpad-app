import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  GestureResponderEvent,
  ScrollView,
  Modal,
  useWindowDimensions,
} from 'react-native';
import Svg, { Rect, Circle, Defs, Pattern, Path } from 'react-native-svg';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { settingsService, AppSettings, KeyboardHeightOption } from '../services/SettingsService';
import { useTheme } from '../theme/ThemeContext';
import { Keycap } from '../components/Keycap';

interface KeyboardScreenProps {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onBack?: () => void;
}

export const KeyboardScreen: React.FC<KeyboardScreenProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onBack,
}) => {
  const { isDark, tokens, accent } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const [typedText, setTypedText] = useState('');
  const [activeDeck, setActiveDeck] = useState<'qwerty' | 'symbols1' | 'symbols2' | 'fn_nav'>('qwerty');
  const [isShiftActive, setIsShiftActive] = useState(false);
  const [isCapsActive, setIsCapsActive] = useState(false);
  const [isCtrlLatched, setIsCtrlLatched] = useState(false);
  const [isAltLatched, setIsAltLatched] = useState(false);
  const [isQuickTextOpen, setIsQuickTextOpen] = useState(false);
  const [isKbdSettingsOpen, setIsKbdSettingsOpen] = useState(false);
  const [kbdSettings, setKbdSettings] = useState<AppSettings>(() => settingsService.getSettings());

  // Trackpad States
  const [speed, setSpeed] = useState<number>(kbdSettings.pointerSpeed);
  const [leftActive, setLeftActive] = useState<boolean>(false);
  const [rightActive, setRightActive] = useState<boolean>(false);

  React.useEffect(() => {
    const unsub = settingsService.subscribe((next) => {
      setKbdSettings(next);
      setSpeed(next.pointerSpeed);
    });
    return unsub;
  }, []);

  const keyHeight =
    kbdSettings.keyboardKeyHeight === 'compact'
      ? 38
      : kbdSettings.keyboardKeyHeight === 'tall'
      ? 50
      : 44;

  // Precision Trackpad Gesture Engine
  const lastTouchTime = useRef<number>(0);
  const lastTouchX = useRef<number>(0);
  const lastTouchY = useRef<number>(0);
  const touchStartTime = useRef<number>(0);
  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const maxTouches = useRef<number>(0);
  const prevTouchCount = useRef<number>(0);
  const isScrolling = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);

  const lastScrollY = useRef<number>(0);
  const inertiaRaf = useRef<number | null>(null);

  const speedRef = useRef<number>(speed);
  speedRef.current = speed;

  const cancelInertia = () => {
    if (inertiaRaf.current !== null) {
      cancelAnimationFrame(inertiaRaf.current);
      inertiaRaf.current = null;
    }
  };

  const startInertia = (initialVy: number) => {
    cancelInertia();
    let vy = initialVy;
    const loop = () => {
      if (Math.abs(vy) < 0.05) {
        inertiaRaf.current = null;
        return;
      }
      socketService.scroll(0, vy);
      vy *= 0.92;
      inertiaRaf.current = requestAnimationFrame(loop);
    };
    inertiaRaf.current = requestAnimationFrame(loop);
  };

  // Center Vertical Scroll Strip PanResponder (single finger direct wheel)
  const scrollStripLastY = useRef<number>(0);
  const scrollStripPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        scrollStripLastY.current = evt.nativeEvent.pageY;
        hapticsService.light();
      },
      onPanResponderMove: (evt) => {
        const delta = scrollStripLastY.current - evt.nativeEvent.pageY;
        scrollStripLastY.current = evt.nativeEvent.pageY;
        if (Math.abs(delta) > 0.4) {
          socketService.scroll(0, delta * 2.2);
        }
      },
    })
  ).current;

  // Velocity Ballistics
  const computeAcceleratedDelta = (rawDx: number, rawDy: number) => {
    const dist = Math.sqrt(rawDx * rawDx + rawDy * rawDy);
    if (dist < 0.05) return { dx: 0, dy: 0 };

    const multiplier = speedRef.current;
    let factor: number;
    if (dist < 1.5) {
      factor = 1.0;
    } else if (dist < 6.0) {
      factor = 1.0 + Math.pow((dist - 1.5) / 4.5, 1.2) * 1.2;
    } else {
      factor = 2.2 + Math.min(Math.pow((dist - 6.0) / 6.0, 1.1) * 1.3, 1.3);
    }

    return {
      dx: rawDx * factor * multiplier,
      dy: rawDy * factor * multiplier,
    };
  };

  const trackpadPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,

      onPanResponderGrant: (evt: GestureResponderEvent) => {
        cancelInertia();
        const now = Date.now();
        const touches = evt.nativeEvent.touches;
        const numTouches = touches.length;

        maxTouches.current = numTouches;
        prevTouchCount.current = numTouches;
        isScrolling.current = false;

        touchStartTime.current = now;
        lastTouchTime.current = now;

        if (numTouches === 1) {
          const x = touches[0].pageX;
          const y = touches[0].pageY;
          touchStartX.current = x;
          touchStartY.current = y;
          lastTouchX.current = x;
          lastTouchY.current = y;
        } else if (numTouches === 2) {
          const avgY = (touches[0].pageY + touches[1].pageY) / 2;
          lastScrollY.current = avgY;
        }
      },

      onPanResponderMove: (evt: GestureResponderEvent) => {
        const now = Date.now();
        const touches = evt.nativeEvent.touches;
        const numTouches = touches.length;

        if (numTouches > maxTouches.current) {
          maxTouches.current = numTouches;
        }

        if (numTouches !== prevTouchCount.current) {
          prevTouchCount.current = numTouches;
          if (numTouches === 1) {
            lastTouchX.current = touches[0].pageX;
            lastTouchY.current = touches[0].pageY;
            lastTouchTime.current = now;
          } else if (numTouches === 2) {
            lastScrollY.current = (touches[0].pageY + touches[1].pageY) / 2;
          }
          return;
        }

        // Two-Finger Natural Scrolling
        if (numTouches === 2) {
          const avgY = (touches[0].pageY + touches[1].pageY) / 2;
          const deltaY = lastScrollY.current - avgY;
          lastScrollY.current = avgY;

          if (Math.abs(deltaY) > 0.4) {
            isScrolling.current = true;
            const scrollScale = 1.8;
            socketService.scroll(0, deltaY * scrollScale);
          }
          return;
        }

        // Single-Finger Precision Cursor Tracking
        if (numTouches === 1) {
          const x = touches[0].pageX;
          const y = touches[0].pageY;
          const rawDx = x - lastTouchX.current;
          const rawDy = y - lastTouchY.current;

          lastTouchX.current = x;
          lastTouchY.current = y;
          lastTouchTime.current = now;

          if (Math.abs(rawDx) > 0.1 || Math.abs(rawDy) > 0.1) {
            const { dx, dy } = computeAcceleratedDelta(rawDx, rawDy);
            socketService.move(dx, dy);
          }
        }
      },

      onPanResponderRelease: (evt: GestureResponderEvent) => {
        const now = Date.now();
        const duration = now - touchStartTime.current;
        const highestTouchCount = maxTouches.current;

        // Two-Finger Tap -> Right Click
        if (highestTouchCount === 2 && !isScrolling.current && duration < 320) {
          socketService.click('right');
          hapticsService.light();
          return;
        }

        // Single-Finger Tap -> Left Click
        if (highestTouchCount === 1) {
          const totalDx = Math.abs(evt.nativeEvent.pageX - touchStartX.current);
          const totalDy = Math.abs(evt.nativeEvent.pageY - touchStartY.current);
          const totalDist = Math.sqrt(totalDx * totalDx + totalDy * totalDy);

          if (totalDist < 8 && duration < 280) {
            socketService.click('left');
            hapticsService.light();
          }
        }
      },
    })
  ).current;

  const handleSendText = () => {
    if (typedText) {
      socketService.text(typedText);
      setTypedText('');
      hapticsService.light();
    }
  };

  const handleKeyPress = (code: string) => {
    const isShifted = isShiftActive !== isCapsActive;

    // Modifiers
    if (code === 'shift') {
      setIsShiftActive(!isShiftActive);
      return;
    }
    if (code === 'caps_lock') {
      setIsCapsActive(!isCapsActive);
      socketService.key('caps_lock', 'tap');
      return;
    }
    if (code === 'ctrl') {
      const next = !isCtrlLatched;
      setIsCtrlLatched(next);
      if (next) socketService.key('ctrl', 'press');
      else socketService.key('ctrl', 'release');
      return;
    }
    if (code === 'alt') {
      const next = !isAltLatched;
      setIsAltLatched(next);
      if (next) socketService.key('alt', 'press');
      else socketService.key('alt', 'release');
      return;
    }

    // Quick PC shortcut macros
    if (code === 'shortcut_copy') {
      socketService.shortcut(['ctrl', 'c']);
      hapticsService.light();
      return;
    }
    if (code === 'shortcut_paste') {
      socketService.shortcut(['ctrl', 'v']);
      hapticsService.light();
      return;
    }
    if (code === 'shortcut_undo') {
      socketService.shortcut(['ctrl', 'z']);
      hapticsService.light();
      return;
    }
    if (code === 'shortcut_select_all') {
      socketService.shortcut(['ctrl', 'a']);
      hapticsService.light();
      return;
    }
    if (code === 'shortcut_win_d') {
      socketService.shortcut(['win', 'd']);
      hapticsService.light();
      return;
    }
    if (code === 'shortcut_alt_tab') {
      socketService.shortcut(['alt', 'tab']);
      hapticsService.light();
      return;
    }

    // Special Keys
    const specialKeys = [
      'enter', 'backspace', 'tab', 'esc', 'space',
      'up', 'down', 'left', 'right', 'delete',
      'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
      'home', 'end', 'page_up', 'page_down', 'print_screen', 'insert', 'pause', 'cmd',
    ];

    if (specialKeys.includes(code.toLowerCase())) {
      socketService.key(code.toLowerCase(), 'tap');
    } else {
      let charToSend = code;
      if (charToSend.length === 1) {
        charToSend = isShifted ? charToSend.toUpperCase() : charToSend.toLowerCase();
      }
      socketService.key(charToSend, 'tap');
    }

    if (isShiftActive) {
      setIsShiftActive(false);
    }
    if (isCtrlLatched) {
      setIsCtrlLatched(false);
      socketService.key('ctrl', 'release');
    }
    if (isAltLatched) {
      setIsAltLatched(false);
      socketService.key('alt', 'release');
    }
  };

  const mainContent = (
    <>
      {/* ================= 1. UPPER PRECISION TRACKPAD ================= */}
      {kbdSettings.keyboardShowMiniTrackpad && (
      <View
        style={[
          styles.trackpadSection,
          { backgroundColor: isDark ? '#27272a' : tokens.cardBase, borderColor: tokens.borderSubtle },
          isLandscape && { flex: 0, height: 115 },
        ]}
      >
        <View style={[styles.touchSurface, { backgroundColor: tokens.bgSurface }]} {...trackpadPanResponder.panHandlers}>
          {/* Subtle Dot Matrix Pattern */}
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <Pattern id="kb-trackpad-dots" width="16" height="16" patternUnits="userSpaceOnUse">
                  <Circle cx="8" cy="8" r="1.1" fill={isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)'} />
                </Pattern>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#kb-trackpad-dots)" />
            </Svg>
          </View>

          {/* Centered Ergonomic Gesture Guide */}
          <View style={[styles.gestureHintBadge, { backgroundColor: isDark ? 'rgba(18, 20, 31, 0.85)' : 'rgba(255, 255, 255, 0.90)', borderColor: tokens.borderSubtle }]} pointerEvents="none">
            <Text style={[styles.gestureHintText, { color: tokens.textSecondary }]}>
              • 1 Finger: Move & Tap Click  • 2 Fingers: Drag Scroll & Right-Click
            </Text>
          </View>
        </View>

        {/* Integrated Trackpad Action Strip (Click buttons + Vertical Scroll Wheel + Speed) */}
        <View style={[styles.trackpadActionStrip, { backgroundColor: tokens.cardElevated, borderTopColor: tokens.borderSubtle }]}>
          <TouchableOpacity
            style={[styles.clickBtn, leftActive && styles.clickBtnActive]}
            onPressIn={() => {
              setLeftActive(true);
              socketService.mouseDown('left');
              hapticsService.light();
            }}
            onPressOut={() => {
              setLeftActive(false);
              socketService.mouseUp('left');
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.clickBtnText}>🖱️ Left</Text>
          </TouchableOpacity>

          {/* Direct Vertical Scroll Slider */}
          <View style={[styles.scrollStrip, { backgroundColor: accent.bgSoft, borderColor: tokens.borderSubtle }]} {...scrollStripPanResponder.panHandlers}>
            <Text style={[styles.scrollStripText, { color: accent.primary }]}>↕ SCROLL</Text>
          </View>

          <TouchableOpacity
            style={[styles.clickBtn, rightActive && styles.clickBtnActive]}
            onPressIn={() => {
              setRightActive(true);
              socketService.mouseDown('right');
              hapticsService.light();
            }}
            onPressOut={() => {
              setRightActive(false);
              socketService.mouseUp('right');
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.clickBtnText}>Right 🖱️</Text>
          </TouchableOpacity>

          {/* Sensitivity Speed Pill */}
          <TouchableOpacity
            style={styles.speedPill}
            onPress={() => {
              const next = speed === 1.0 ? 1.4 : speed === 1.4 ? 2.0 : 1.0;
              setSpeed(next);
              hapticsService.light();
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.speedPillText}>{speed}×</Text>
          </TouchableOpacity>
        </View>
      </View>
      )}

      {/* ================= 2. GBOARD-STYLE TOP PC TOOLBAR STRIP ================= */}
      <View
        style={[
          styles.utilityRibbon,
          {
            backgroundColor: isDark ? '#1a1b1f' : '#e4e6eb',
            borderColor: tokens.borderSubtle,
          },
        ]}
      >
        {/* Left Anchor: Fn & Nav Grid (like Gboard's 4-square menu) */}
        <TouchableOpacity
          style={[
            styles.toolbarIconBtn,
            {
              backgroundColor: activeDeck === 'fn_nav' ? accent.bgSoft : tokens.cardBase,
              borderColor: activeDeck === 'fn_nav' ? accent.border : tokens.borderSubtle,
            },
          ]}
          onPress={() => {
            setActiveDeck(activeDeck === 'fn_nav' ? 'qwerty' : 'fn_nav');
            hapticsService.light();
          }}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.toolbarIconText,
              { color: activeDeck === 'fn_nav' ? accent.primary : tokens.textWhite },
            ]}
          >
            {activeDeck === 'fn_nav' ? 'ABC' : '⊞ Fn'}
          </Text>
        </TouchableOpacity>

        {/* Center Scrollable PC Modifiers & Utility Keys */}
        <ScrollView
          horizontal
          style={styles.toolbarScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.toolbarScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.toolbarKeyWrap}>
            <Keycap label="Esc" code="esc" height={32} type="utility" accentColor={tokens.crimson} onPress={handleKeyPress} />
          </View>
          <View style={styles.toolbarKeyWrap}>
            <Keycap label="Tab" code="tab" height={32} type="utility" onPress={handleKeyPress} />
          </View>
          <View style={styles.toolbarKeyWrap}>
            <Keycap
              label="Ctrl"
              code="ctrl"
              height={32}
              type="modifier"
              hasLed
              ledOn={isCtrlLatched}
              isLatched={isCtrlLatched}
              onPress={handleKeyPress}
            />
          </View>
          <View style={styles.toolbarKeyWrap}>
            <Keycap
              label="Alt"
              code="alt"
              height={32}
              type="modifier"
              hasLed
              ledOn={isAltLatched}
              isLatched={isAltLatched}
              onPress={handleKeyPress}
            />
          </View>
          <View style={styles.toolbarKeyWrap}>
            <Keycap
              label="Caps"
              code="caps_lock"
              height={32}
              type="utility"
              hasLed
              ledOn={isCapsActive}
              isLatched={isCapsActive}
              onPress={handleKeyPress}
            />
          </View>
          <View style={styles.toolbarKeyWrap}>
            <Keycap label="Del" code="delete" height={32} type="utility" onPress={handleKeyPress} />
          </View>
        </ScrollView>

        {/* Right Anchors: Direct Text & Gboard Keyboard Settings */}
        <TouchableOpacity
          style={[
            styles.toolbarIconBtn,
            {
              backgroundColor: isQuickTextOpen ? accent.bgSoft : tokens.cardBase,
              borderColor: isQuickTextOpen ? accent.border : tokens.borderSubtle,
            },
          ]}
          onPress={() => {
            setIsQuickTextOpen(!isQuickTextOpen);
            hapticsService.light();
          }}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.toolbarIconText,
              { color: isQuickTextOpen ? accent.primary : tokens.textWhite },
            ]}
          >
            Text
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.toolbarGearBtn,
            {
              backgroundColor: isKbdSettingsOpen ? accent.bgSoft : tokens.cardBase,
              borderColor: isKbdSettingsOpen ? accent.border : tokens.borderSubtle,
            },
          ]}
          onPress={() => {
            hapticsService.light();
            setIsKbdSettingsOpen(true);
          }}
          activeOpacity={0.8}
        >
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
            <Circle cx={12} cy={12} r={3.2} stroke={isKbdSettingsOpen ? accent.primary : tokens.textWhite} strokeWidth={2} />
            <Path
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"
              stroke={isKbdSettingsOpen ? accent.primary : tokens.textWhite}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
      </View>

      {/* Expandable Direct Text Drawer */}
      {isQuickTextOpen && (
        <View style={styles.quickTextDrawer}>
          <TextInput
            style={[
              styles.textInput,
              {
                backgroundColor: tokens.cardBase,
                borderColor: tokens.borderSubtle,
                color: tokens.textWhite,
              },
            ]}
            placeholder="Type or dictate text to send to PC..."
            placeholderTextColor={tokens.textMuted}
            value={typedText}
            onChangeText={setTypedText}
            onSubmitEditing={handleSendText}
            returnKeyType="send"
            autoFocus={true}
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: accent.primary }]}
            onPress={handleSendText}
            activeOpacity={0.85}
          >
            <Text style={styles.sendBtnText}>Send ↵</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ================= 3. BOTTOM-DOCKED GBOARD KEYBOARD CHASSIS ================= */}
      <View
        style={[
          styles.keyboardChassis,
          {
            backgroundColor: isDark ? '#1a1b1f' : '#e4e6eb',
            borderColor: tokens.borderSubtle,
          },
        ]}
      >
        {activeDeck === 'qwerty' ? (
          <>
            {/* Row 1: Gboard Number Row (configurable in Keyboard Settings) */}
            {kbdSettings.keyboardShowNumberRow && (
              <View style={styles.row}>
                {[
                  { l: '1', h: '!' },
                  { l: '2', h: '@' },
                  { l: '3', h: '#' },
                  { l: '4', h: '$' },
                  { l: '5', h: '%' },
                  { l: '6', h: '^' },
                  { l: '7', h: '&' },
                  { l: '8', h: '*' },
                  { l: '9', h: '(' },
                  { l: '0', h: ')' },
                ].map((item) => (
                  <Keycap
                    key={item.l}
                    label={item.l}
                    hint={kbdSettings.keyboardShowLongPressHints ? item.h : undefined}
                    code={item.l}
                    longPressCode={item.h}
                    height={keyHeight}
                    showPreviewBubble={kbdSettings.keyboardPreviewBubbles}
                    onPress={handleKeyPress}
                  />
                ))}
              </View>
            )}

            {/* Row 2: Q - P with Gboard secondary symbol hints */}
            <View style={styles.row}>
              {[
                { l: 'Q', h: '%' },
                { l: 'W', h: '\\' },
                { l: 'E', h: '|' },
                { l: 'R', h: '=' },
                { l: 'T', h: '[' },
                { l: 'Y', h: ']' },
                { l: 'U', h: '<' },
                { l: 'I', h: '>' },
                { l: 'O', h: '{' },
                { l: 'P', h: '}' },
              ].map((item) => (
                <Keycap
                  key={item.l}
                  label={isShiftActive !== isCapsActive ? item.l : item.l.toLowerCase()}
                  hint={kbdSettings.keyboardShowLongPressHints ? item.h : undefined}
                  code={item.l.toLowerCase()}
                  longPressCode={item.h}
                  height={keyHeight + 2}
                  showPreviewBubble={kbdSettings.keyboardPreviewBubbles}
                  onPress={handleKeyPress}
                />
              ))}
            </View>

            {/* Row 3: Centered Gboard Home Row (A - L, 0.5u side spacers) */}
            <View style={styles.row}>
              <View style={styles.spacerHalf} />
              {[
                { l: 'A', h: '@' },
                { l: 'S', h: '#' },
                { l: 'D', h: '$' },
                { l: 'F', h: '_' },
                { l: 'G', h: '&' },
                { l: 'H', h: '-' },
                { l: 'J', h: '+' },
                { l: 'K', h: '(' },
                { l: 'L', h: ')' },
              ].map((item) => (
                <Keycap
                  key={item.l}
                  label={isShiftActive !== isCapsActive ? item.l : item.l.toLowerCase()}
                  hint={kbdSettings.keyboardShowLongPressHints ? item.h : undefined}
                  code={item.l.toLowerCase()}
                  longPressCode={item.h}
                  height={keyHeight + 2}
                  showPreviewBubble={kbdSettings.keyboardPreviewBubbles}
                  onPress={handleKeyPress}
                />
              ))}
              <View style={styles.spacerHalf} />
            </View>

            {/* Row 4: Shift (long-press Caps), Z - M, Backspace (hold-repeat) */}
            <View style={styles.row}>
              <Keycap
                label={isCapsActive ? '⇪' : '⇧'}
                code="shift"
                longPressCode="caps_lock"
                longPressLabel="Caps"
                widthFactor={1.45}
                height={keyHeight + 2}
                type="modifier"
                hasLed
                ledOn={isShiftActive || isCapsActive}
                isLatched={isShiftActive || isCapsActive}
                onPress={handleKeyPress}
              />
              {[
                { l: 'Z', h: '*' },
                { l: 'X', h: '"' },
                { l: 'C', h: "'" },
                { l: 'V', h: ':' },
                { l: 'B', h: ';' },
                { l: 'N', h: '!' },
                { l: 'M', h: '?' },
              ].map((item) => (
                <Keycap
                  key={item.l}
                  label={isShiftActive !== isCapsActive ? item.l : item.l.toLowerCase()}
                  hint={kbdSettings.keyboardShowLongPressHints ? item.h : undefined}
                  code={item.l.toLowerCase()}
                  longPressCode={item.h}
                  height={keyHeight + 2}
                  showPreviewBubble={kbdSettings.keyboardPreviewBubbles}
                  onPress={handleKeyPress}
                />
              ))}
              <Keycap
                label="⌫"
                code="backspace"
                widthFactor={1.45}
                height={keyHeight + 2}
                type="utility"
                repeatOnHold
                onPress={handleKeyPress}
              />
            </View>

            {/* Row 5: Gboard Bottom Row (?123, ',', Win/Super, Space, '.', Enter) */}
            <View style={styles.row}>
              <Keycap
                label="?123"
                code="deck_symbols1"
                widthFactor={1.45}
                height={45}
                shape="pill"
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('symbols1');
                }}
              />
              <Keycap
                label=","
                code=","
                widthFactor={0.95}
                height={45}
                type="utility"
                showPreviewBubble
                onPress={handleKeyPress}
              />
              <Keycap
                label="⊞"
                code="cmd"
                longPressCode="shortcut_win_d"
                longPressLabel="Win+D"
                widthFactor={1.05}
                height={45}
                shape="pill"
                type="utility"
                showPreviewBubble
                onPress={handleKeyPress}
              />
              <Keycap
                label="Space"
                code="space"
                widthFactor={3.75}
                height={45}
                type="spacebar"
                onPress={handleKeyPress}
              />
              <Keycap
                label="."
                hint="?"
                code="."
                longPressCode="?"
                widthFactor={0.95}
                height={45}
                type="utility"
                showPreviewBubble
                onPress={handleKeyPress}
              />
              <Keycap
                label="↵"
                code="enter"
                widthFactor={1.5}
                height={45}
                shape="pill"
                type="enter"
                onPress={handleKeyPress}
              />
            </View>
          </>
        ) : activeDeck === 'symbols1' ? (
          <>
            {/* Symbol Page 1 (?123) matching Gboard */}
            <View style={styles.row}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((n) => (
                <Keycap key={n} label={n} code={n} height={44} showPreviewBubble onPress={handleKeyPress} />
              ))}
            </View>
            <View style={styles.row}>
              {['@', '#', '$', '_', '&', '-', '+', '(', ')', '/'].map((s) => (
                <Keycap key={s} label={s} code={s} height={46} showPreviewBubble onPress={handleKeyPress} />
              ))}
            </View>
            <View style={styles.row}>
              <Keycap
                label="=\<"
                code="deck_symbols2"
                widthFactor={1.45}
                height={46}
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('symbols2');
                }}
              />
              {['*', '"', "'", ':', ';', '!', '?'].map((s) => (
                <Keycap key={s} label={s} code={s} height={46} showPreviewBubble onPress={handleKeyPress} />
              ))}
              <Keycap
                label="⌫"
                code="backspace"
                widthFactor={1.45}
                height={46}
                type="utility"
                repeatOnHold
                onPress={handleKeyPress}
              />
            </View>
            <View style={styles.row}>
              <Keycap
                label="ABC"
                code="deck_qwerty"
                widthFactor={1.45}
                height={45}
                shape="pill"
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('qwerty');
                }}
              />
              <Keycap label="," code="," widthFactor={0.95} height={45} type="utility" onPress={handleKeyPress} />
              <Keycap label="⊞" code="cmd" widthFactor={1.05} height={45} shape="pill" type="utility" onPress={handleKeyPress} />
              <Keycap label="Space" code="space" widthFactor={3.75} height={45} type="spacebar" onPress={handleKeyPress} />
              <Keycap label="." code="." widthFactor={0.95} height={45} type="utility" onPress={handleKeyPress} />
              <Keycap label="↵" code="enter" widthFactor={1.5} height={45} shape="pill" type="enter" onPress={handleKeyPress} />
            </View>
          </>
        ) : activeDeck === 'symbols2' ? (
          <>
            {/* Symbol Page 2 (=\<) matching Gboard */}
            <View style={styles.row}>
              {['~', '`', '|', '^', '=', '{', '}', '\\', '[', ']'].map((s) => (
                <Keycap key={s} label={s} code={s} height={44} showPreviewBubble onPress={handleKeyPress} />
              ))}
            </View>
            <View style={styles.row}>
              {['<', '>', '%', '£', '€', '¥', '¢', '°', '§', '•'].map((s) => (
                <Keycap key={s} label={s} code={s} height={46} showPreviewBubble onPress={handleKeyPress} />
              ))}
            </View>
            <View style={styles.row}>
              <Keycap
                label="?123"
                code="deck_symbols1"
                widthFactor={1.45}
                height={46}
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('symbols1');
                }}
              />
              {['÷', '×', '√', 'π', '©', '®', '™'].map((s) => (
                <Keycap key={s} label={s} code={s} height={46} showPreviewBubble onPress={handleKeyPress} />
              ))}
              <Keycap
                label="⌫"
                code="backspace"
                widthFactor={1.45}
                height={46}
                type="utility"
                repeatOnHold
                onPress={handleKeyPress}
              />
            </View>
            <View style={styles.row}>
              <Keycap
                label="ABC"
                code="deck_qwerty"
                widthFactor={1.45}
                height={45}
                shape="pill"
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('qwerty');
                }}
              />
              <Keycap label="," code="," widthFactor={0.95} height={45} type="utility" onPress={handleKeyPress} />
              <Keycap label="⊞" code="cmd" widthFactor={1.05} height={45} shape="pill" type="utility" onPress={handleKeyPress} />
              <Keycap label="Space" code="space" widthFactor={3.75} height={45} type="spacebar" onPress={handleKeyPress} />
              <Keycap label="." code="." widthFactor={0.95} height={45} type="utility" onPress={handleKeyPress} />
              <Keycap label="↵" code="enter" widthFactor={1.5} height={45} shape="pill" type="enter" onPress={handleKeyPress} />
            </View>
          </>
        ) : (
          /* ================= Function Keys & Navigation Deck (⊞ Fn) ================= */
          <>
            {/* Row 1: F1 - F6 */}
            <View style={styles.row}>
              {['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].map((f) => (
                <Keycap key={f} label={f.toUpperCase()} code={f} height={44} type="utility" onPress={handleKeyPress} />
              ))}
            </View>

            {/* Row 2: F7 - F12 */}
            <View style={styles.row}>
              {['f7', 'f8', 'f9', 'f10', 'f11', 'f12'].map((f) => (
                <Keycap key={f} label={f.toUpperCase()} code={f} height={44} type="utility" onPress={handleKeyPress} />
              ))}
            </View>

            {/* Row 3: PC Document Control */}
            <View style={styles.row}>
              <Keycap label="PrtSc" code="print_screen" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="Ins" code="insert" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="Home" code="home" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="End" code="end" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="PgUp" code="page_up" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="PgDn" code="page_down" height={42} type="utility" onPress={handleKeyPress} />
            </View>

            {/* Row 4: Essential Windows Shortcuts */}
            <View style={styles.row}>
              <Keycap label="Win+D" code="shortcut_win_d" height={42} type="utility" accentColor={accent.primary} onPress={handleKeyPress} />
              <Keycap label="Alt+Tab" code="shortcut_alt_tab" height={42} type="utility" accentColor={accent.primary} onPress={handleKeyPress} />
              <Keycap label="Ctrl+C" code="shortcut_copy" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="Ctrl+V" code="shortcut_paste" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="Ctrl+Z" code="shortcut_undo" height={42} type="utility" onPress={handleKeyPress} />
              <Keycap label="Ctrl+A" code="shortcut_select_all" height={42} type="utility" onPress={handleKeyPress} />
            </View>

            {/* Row 5: Directional Navigation & Enter */}
            <View style={styles.row}>
              <Keycap
                label="ABC"
                code="deck_qwerty"
                widthFactor={1.3}
                height={44}
                shape="pill"
                type="modifier"
                onPress={() => {
                  hapticsService.light();
                  setActiveDeck('qwerty');
                }}
              />
              <Keycap label="◀" code="left" widthFactor={1.25} height={44} type="utility" onPress={handleKeyPress} />
              <Keycap label="▲" code="up" widthFactor={1.25} height={44} type="utility" onPress={handleKeyPress} />
              <Keycap label="▼" code="down" widthFactor={1.25} height={44} type="utility" onPress={handleKeyPress} />
              <Keycap label="▶" code="right" widthFactor={1.25} height={44} type="utility" onPress={handleKeyPress} />
              <Keycap label="↵" code="enter" widthFactor={1.6} height={44} shape="pill" type="enter" onPress={handleKeyPress} />
            </View>
          </>
        )}
      </View>
    </>
  );

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#1e1e20' : tokens.bgObsidian }, isFullscreen && styles.containerFullscreen]}>
      {isLandscape ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 14 }}
          keyboardShouldPersistTaps="handled"
        >
          {mainContent}
        </ScrollView>
      ) : (
        mainContent
      )}

      {/* ================= GBOARD KEYBOARD SETTINGS MODAL ================= */}
      <Modal
        visible={isKbdSettingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsKbdSettingsOpen(false)}
      >
        <TouchableOpacity
          style={styles.kbdModalBackdrop}
          activeOpacity={1}
          onPress={() => setIsKbdSettingsOpen(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.kbdModalCard,
              {
                backgroundColor: isDark ? '#121215' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(24,24,27,0.12)',
              },
            ]}
          >
            <View style={styles.kbdModalHeader}>
              <View>
                <Text style={[styles.kbdModalTitle, { color: isDark ? '#f8fafc' : '#18181b' }]}>
                  Keyboard Settings
                </Text>
                <Text style={[styles.kbdModalSub, { color: tokens.textSecondary }]}>
                  Customize layout, keycap height &amp; feedback
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.kbdCloseBtn,
                  {
                    backgroundColor: isDark ? '#1b1b20' : '#f4f4f5',
                    borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.12)',
                  },
                ]}
                onPress={() => setIsKbdSettingsOpen(false)}
                activeOpacity={0.75}
              >
                <Text style={{ color: isDark ? '#f8fafc' : '#18181b', fontWeight: '700', fontSize: 13 }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: isLandscape ? 230 : 440 }} showsVerticalScrollIndicator={false}>
              <Text style={[styles.kbdSectionLabel, { color: tokens.textSecondary }]}>LAYOUT</Text>
              <View style={styles.kbdSettingsGroup}>
                {[
                  {
                    label: 'Number Row (1–0)',
                    value: kbdSettings.keyboardShowNumberRow,
                    key: 'keyboardShowNumberRow' as const,
                  },
                  {
                    label: 'Long-Press Symbol Hints',
                    value: kbdSettings.keyboardShowLongPressHints,
                    key: 'keyboardShowLongPressHints' as const,
                  },
                  {
                    label: 'Upper Mini-Trackpad',
                    value: kbdSettings.keyboardShowMiniTrackpad,
                    key: 'keyboardShowMiniTrackpad' as const,
                  },
                ].map((item) => {
                  const tileBg = isDark ? '#1b1b20' : '#f4f4f5';
                  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(24,24,27,0.10)';
                  const activeBg = isDark ? '#ffffff' : '#18181b';
                  const activeFg = isDark ? '#111114' : '#ffffff';
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.kbdRowBtn, { backgroundColor: tileBg, borderColor: borderCol }]}
                      onPress={() => {
                        hapticsService.light();
                        settingsService.updateSettings({ [item.key]: !item.value });
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.kbdRowLabel, { color: isDark ? '#f8fafc' : '#18181b' }]}>
                        {item.label}
                      </Text>
                      <View
                        style={[
                          styles.kbdTogglePill,
                          {
                            backgroundColor: item.value ? activeBg : isDark ? '#121215' : '#ffffff',
                            borderColor: borderCol,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: item.value ? activeFg : tokens.textSecondary,
                          }}
                        >
                          {item.value ? 'On' : 'Off'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}

                {/* Keyboard Height Selector */}
                <View
                  style={[
                    styles.kbdSegmentWrap,
                    {
                      backgroundColor: isDark ? '#1b1b20' : '#f4f4f5',
                      borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(24,24,27,0.10)',
                    },
                  ]}
                >
                  <Text style={[styles.kbdRowLabel, { color: isDark ? '#f8fafc' : '#18181b', marginBottom: 8 }]}>
                    Keyboard Height
                  </Text>
                  <View style={styles.kbdSegmentRow}>
                    {(['compact', 'normal', 'tall'] as KeyboardHeightOption[]).map((opt) => {
                      const active = kbdSettings.keyboardKeyHeight === opt;
                      const activeBg = isDark ? '#ffffff' : '#18181b';
                      const activeFg = isDark ? '#111114' : '#ffffff';
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[
                            styles.kbdSegmentBtn,
                            {
                              backgroundColor: active ? activeBg : isDark ? '#121215' : '#ffffff',
                              borderColor: active
                                ? activeBg
                                : isDark
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(24,24,27,0.10)',
                            },
                          ]}
                          onPress={() => {
                            hapticsService.light();
                            settingsService.updateSettings({ keyboardKeyHeight: opt });
                          }}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? activeFg : tokens.textSecondary,
                              textTransform: 'capitalize',
                            }}
                          >
                            {opt}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              <Text style={[styles.kbdSectionLabel, { color: tokens.textSecondary, marginTop: 14 }]}>
                FEEDBACK &amp; TRACKPAD
              </Text>
              <View style={styles.kbdSettingsGroup}>
                {[
                  {
                    label: 'Pop-up on Keypress',
                    value: kbdSettings.keyboardPreviewBubbles,
                    key: 'keyboardPreviewBubbles' as const,
                  },
                  {
                    label: 'Keypress Haptics',
                    value: kbdSettings.hapticsEnabled,
                    key: 'hapticsEnabled' as const,
                  },
                  {
                    label: 'Keypress Sound',
                    value: kbdSettings.keyboardSoundEnabled,
                    key: 'keyboardSoundEnabled' as const,
                  },
                ].map((item) => {
                  const tileBg = isDark ? '#1b1b20' : '#f4f4f5';
                  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(24,24,27,0.10)';
                  const activeBg = isDark ? '#ffffff' : '#18181b';
                  const activeFg = isDark ? '#111114' : '#ffffff';
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.kbdRowBtn, { backgroundColor: tileBg, borderColor: borderCol }]}
                      onPress={() => {
                        hapticsService.light();
                        settingsService.updateSettings({ [item.key]: !item.value });
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.kbdRowLabel, { color: isDark ? '#f8fafc' : '#18181b' }]}>
                        {item.label}
                      </Text>
                      <View
                        style={[
                          styles.kbdTogglePill,
                          {
                            backgroundColor: item.value ? activeBg : isDark ? '#121215' : '#ffffff',
                            borderColor: borderCol,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: item.value ? activeFg : tokens.textSecondary,
                          }}
                        >
                          {item.value ? 'On' : 'Off'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.kbdModalFooter}>
                <TouchableOpacity
                  style={[
                    styles.kbdFooterBtn,
                    {
                      backgroundColor: isDark ? '#1b1b20' : '#f4f4f5',
                      borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.12)',
                    },
                  ]}
                  onPress={() => {
                    hapticsService.light();
                    settingsService.updateSettings({
                      keyboardShowNumberRow: true,
                      keyboardShowLongPressHints: true,
                      keyboardShowMiniTrackpad: true,
                      keyboardKeyHeight: 'normal',
                      keyboardPreviewBubbles: true,
                      hapticsEnabled: true,
                      keyboardSoundEnabled: true,
                    });
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: isDark ? '#f8fafc' : '#18181b' }}>
                    Reset Defaults
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.kbdFooterBtn,
                    {
                      backgroundColor: isDark ? '#ffffff' : '#18181b',
                      borderColor: isDark ? '#ffffff' : '#18181b',
                    },
                  ]}
                  onPress={() => setIsKbdSettingsOpen(false)}
                  activeOpacity={0.85}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: isDark ? '#111114' : '#ffffff' }}>
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1e1e20',
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 4,
    justifyContent: 'space-between',
  },
  containerFullscreen: {
    paddingHorizontal: 2,
    paddingTop: 1,
    paddingBottom: 2,
  },

  // Upper Precision Trackpad (flex: 1)
  trackpadSection: {
    flex: 1,
    backgroundColor: '#27272a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  touchSurface: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: '#0e1017',
  },
  gestureHintBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(18, 20, 31, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  gestureHintText: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  // Trackpad Bottom Action Strip
  trackpadActionStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 40,
    backgroundColor: '#151724',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  clickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  clickBtnActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.25)',
  },
  clickBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  scrollStrip: {
    width: 82,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(96, 165, 250, 0.08)',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  scrollStripText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#60a5fa',
    letterSpacing: 0.5,
  },
  speedPill: {
    paddingHorizontal: 9,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.08)',
  },
  speedPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
  },

  // Gboard-Style Top PC Toolbar Strip
  utilityRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  toolbarIconBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  toolbarIconText: {
    fontSize: 11,
    fontWeight: '700',
  },
  toolbarScroll: {
    flex: 1,
  },
  toolbarScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  toolbarKeyWrap: {
    width: 48,
    height: 32,
  },

  // Quick Text Drawer
  quickTextDrawer: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
    marginBottom: 5,
  },
  textInput: {
    flex: 1,
    height: 38,
    backgroundColor: '#161722',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sendBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },

  // Docked Gboard Keyboard Chassis
  keyboardChassis: {
    width: '100%',
    borderRadius: 14,
    paddingHorizontal: 3,
    paddingVertical: 6,
    borderWidth: 1,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3.5,
  },
  spacerHalf: {
    flex: 0.5,
  },
  toolbarGearBtn: {
    width: 34,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
  },
  kbdModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  kbdModalCard: {
    width: '100%',
    maxWidth: 410,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  kbdModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  kbdModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  kbdModalSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  kbdCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdSectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  kbdSettingsGroup: {
    gap: 8,
  },
  kbdRowBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kbdRowLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  kbdTogglePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  kbdSegmentWrap: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  kbdSegmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kbdSegmentBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdModalFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  kbdFooterBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
