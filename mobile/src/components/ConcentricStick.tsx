import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  GestureResponderEvent,
  PanResponderGestureState,
  Animated,
} from 'react-native';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';

interface ConcentricStickProps {
  label: string;
  isRightStick?: boolean;
  size?: number;
  deadzone?: number;
  sensitivity?: number;
  sprintRingEnabled?: boolean;
  xinputMode?: boolean;
  onStickClick?: () => void;
  onAxesChange?: (x: number, y: number) => void;
}

export const ConcentricStick: React.FC<ConcentricStickProps> = ({
  label,
  isRightStick = false,
  size = 122,
  deadzone = 0.12,
  sensitivity = 1.0,
  sprintRingEnabled = true,
  xinputMode = false,
  onStickClick,
  onAxesChange,
}) => {
  const { isDark, tokens, accent } = useTheme();
  const [isSprinting, setIsSprinting] = useState(false);
  const [isEngaged, setIsEngaged] = useState(false);
  const knobPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // Fresh refs so PanResponder never captures stale tuning props
  const deadzoneRef = useRef(deadzone);
  deadzoneRef.current = deadzone;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;
  const isRightStickRef = useRef(isRightStick);
  isRightStickRef.current = isRightStick;
  const sprintEnabledRef = useRef(sprintRingEnabled);
  sprintEnabledRef.current = sprintRingEnabled;
  const xinputModeRef = useRef(xinputMode);
  xinputModeRef.current = xinputMode;
  const onStickClickRef = useRef(onStickClick);
  onStickClickRef.current = onStickClick;
  const onAxesChangeRef = useRef(onAxesChange);
  onAxesChangeRef.current = onAxesChange;

  const currentKeys = useRef<string[]>([]);
  const wasSprinting = useRef<boolean>(false);
  const touchStartTime = useRef<number>(0);
  const maxNormDist = useRef<number>(0);

  // Continuous 60fps camera aim loop for Right Stick
  const rightAxes = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafId = useRef<number | null>(null);

  const radius = size / 2;
  const knobRadius = Math.max(20, Math.round(size * 0.22));
  const maxDistance = Math.max(18, radius - knobRadius - 4);
  const maxDistanceRef = useRef(maxDistance);
  maxDistanceRef.current = maxDistance;

  const stopAimLoop = () => {
    if (rafId.current !== null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
    rightAxes.current = { x: 0, y: 0 };
  };

  const startAimLoop = () => {
    if (rafId.current !== null) return;
    const tick = () => {
      const { x, y } = rightAxes.current;
      const dz = deadzoneRef.current;
      const r = Math.sqrt(x * x + y * y);
      if (r > dz) {
        // Non-linear response curve for fine micro-aim + fast turns at full tilt
        const scaled = ((r - dz) / (1 - dz)) ** 1.35;
        const speed = 11 * sensitivityRef.current * scaled;
        const vx = (x / r) * speed;
        const vy = (y / r) * speed;
        socketService.move(vx, vy);
      }
      rafId.current = requestAnimationFrame(tick);
    };
    rafId.current = requestAnimationFrame(tick);
  };

  const syncKeys = (newKeys: string[]) => {
    const prevSorted = [...currentKeys.current].sort().join(',');
    const newSorted = [...newKeys].sort().join(',');

    if (prevSorted !== newSorted) {
      currentKeys.current = newKeys;
      socketService.gamepadStickSync(newKeys);
    }
  };

  const evaluateOctant = (normX: number, normY: number, r: number): string[] => {
    if (r < deadzoneRef.current) {
      if (wasSprinting.current) {
        wasSprinting.current = false;
        setIsSprinting(false);
      }
      return [];
    }

    const theta = Math.atan2(normY, normX);
    const PI_8 = Math.PI / 8;
    let keys: string[] = [];

    if (theta >= -PI_8 && theta < PI_8) {
      keys = ['d'];
    } else if (theta >= PI_8 && theta < 3 * PI_8) {
      keys = ['s', 'd'];
    } else if (theta >= 3 * PI_8 && theta < 5 * PI_8) {
      keys = ['s'];
    } else if (theta >= 5 * PI_8 && theta < 7 * PI_8) {
      keys = ['s', 'a'];
    } else if (theta >= 7 * PI_8 || theta < -7 * PI_8) {
      keys = ['a'];
    } else if (theta >= -7 * PI_8 && theta < -5 * PI_8) {
      keys = ['w', 'a'];
    } else if (theta >= -5 * PI_8 && theta < -3 * PI_8) {
      keys = ['w'];
    } else {
      keys = ['w', 'd'];
    }

    if (sprintEnabledRef.current && r > 0.84) {
      keys.push('shift');
      if (!wasSprinting.current) {
        wasSprinting.current = true;
        setIsSprinting(true);
        hapticsService.sprint();
      }
    } else if (wasSprinting.current) {
      wasSprinting.current = false;
      setIsSprinting(false);
    }

    return keys;
  };

  const resetStick = (allowTapClick: boolean) => {
    stopAimLoop();
    Animated.spring(knobPos, {
      toValue: { x: 0, y: 0 },
      friction: 7,
      tension: 120,
      useNativeDriver: false,
    }).start();

    setIsEngaged(false);
    wasSprinting.current = false;
    setIsSprinting(false);

    if (xinputModeRef.current) {
      socketService.xinputStick(isRightStickRef.current ? 'R' : 'L', 0, 0);
    } else if (!isRightStickRef.current) {
      syncKeys([]);
    }
    if (onAxesChangeRef.current) {
      onAxesChangeRef.current(0, 0);
    }

    // Quick tap on stick well triggers LS / RS click if bound
    if (
      allowTapClick &&
      onStickClickRef.current &&
      maxNormDist.current < 0.18 &&
      Date.now() - touchStartTime.current < 220
    ) {
      onStickClickRef.current();
    }
  };

  useEffect(() => {
    return () => {
      stopAimLoop();
      if (currentKeys.current.length > 0) {
        currentKeys.current = [];
        socketService.gamepadStickSync([]);
      }
    };
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: () => {
        touchStartTime.current = Date.now();
        maxNormDist.current = 0;
        setIsEngaged(true);
        hapticsService.dpad();
        if (isRightStickRef.current && !xinputModeRef.current) {
          startAimLoop();
        }
      },

      onPanResponderMove: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        const maxDist = maxDistanceRef.current;
        const dx = gestureState.dx;
        const dy = gestureState.dy;

        const dist = Math.sqrt(dx * dx + dy * dy);
        const clampedDist = Math.min(dist, maxDist);
        const angle = Math.atan2(dy, dx);

        const clampedX = Math.cos(angle) * clampedDist;
        const clampedY = Math.sin(angle) * clampedDist;
        knobPos.setValue({ x: clampedX, y: clampedY });

        const normR = clampedDist / maxDist;
        const normX = clampedX / maxDist;
        const normY = clampedY / maxDist;

        if (normR > maxNormDist.current) {
          maxNormDist.current = normR;
        }

        if (onAxesChangeRef.current) {
          onAxesChangeRef.current(normX, normY);
        }

        if (xinputModeRef.current) {
          const dz = deadzoneRef.current;
          if (normR < dz) {
            socketService.xinputStick(isRightStickRef.current ? 'R' : 'L', 0, 0);
          } else {
            socketService.xinputStick(isRightStickRef.current ? 'R' : 'L', normX, normY);
          }
        } else if (isRightStickRef.current) {
          rightAxes.current = { x: normX, y: normY };
        } else {
          const keys = evaluateOctant(normX, normY, normR);
          syncKeys(keys);
        }
      },

      onPanResponderRelease: () => resetStick(true),
      onPanResponderTerminate: () => resetStick(false),
    })
  ).current;

  const baseBg = isDark ? 'rgba(42, 42, 46, 0.72)' : 'rgba(226, 232, 240, 0.9)';
  const baseBorder = isEngaged
    ? accent.primary
    : isDark
    ? 'rgba(255, 255, 255, 0.18)'
    : 'rgba(15, 23, 42, 0.16)';
  const knobBg = isDark ? '#525258' : '#ffffff';
  const knobBorder = isSprinting
    ? '#f59e0b'
    : isEngaged
    ? accent.primary
    : isDark
    ? 'rgba(255, 255, 255, 0.32)'
    : 'rgba(15, 23, 42, 0.24)';

  return (
    <View
      style={[
        styles.well,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: baseBg,
          borderColor: baseBorder,
        },
      ]}
      {...panResponder.panHandlers}
    >
      {/* Subtle Inner Concentric Ring */}
      <View
        pointerEvents="none"
        style={[
          styles.innerRing,
          {
            width: size * 0.64,
            height: size * 0.64,
            borderRadius: (size * 0.64) / 2,
            borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
          },
        ]}
      />

      {/* Thumb Knob */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.knob,
          {
            width: knobRadius * 2,
            height: knobRadius * 2,
            borderRadius: knobRadius,
            backgroundColor: knobBg,
            borderColor: knobBorder,
            transform: knobPos.getTranslateTransform(),
          },
        ]}
      >
        <Text style={[styles.knobLabel, { color: isDark ? '#e5e5ea' : tokens.textWhite }]}>
          {label}
        </Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  well: {
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  innerRing: {
    position: 'absolute',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  knob: {
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
  },
  knobLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
