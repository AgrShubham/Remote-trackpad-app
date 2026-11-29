import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, PanResponder, GestureResponderEvent } from 'react-native';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';

interface CloverDpadProps {
  size?: number;
  xinputMode?: boolean;
}

type DirectionKey = 'up' | 'down' | 'left' | 'right';

export const CloverDpad: React.FC<CloverDpadProps> = ({ size = 122, xinputMode = false }) => {
  const { isDark, tokens, accent } = useTheme();
  const [activeDirs, setActiveDirs] = useState<DirectionKey[]>([]);
  const activeDirsRef = useRef<DirectionKey[]>([]);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const xinputModeRef = useRef(xinputMode);
  xinputModeRef.current = xinputMode;

  const syncDirections = (nextDirs: DirectionKey[]) => {
    const prev = activeDirsRef.current;
    const prevKey = [...prev].sort().join(',');
    const nextKey = [...nextDirs].sort().join(',');
    if (prevKey === nextKey) return;

    // Release directions no longer pressed
    prev.forEach((d) => {
      if (!nextDirs.includes(d)) {
        if (xinputModeRef.current) socketService.xinputButtonUp(d.toUpperCase());
        else socketService.gamepadButtonUp(d);
      }
    });
    // Press newly active directions
    nextDirs.forEach((d) => {
      if (!prev.includes(d)) {
        if (xinputModeRef.current) socketService.xinputButtonDown(d.toUpperCase());
        else socketService.gamepadButtonDown(d);
      }
    });

    activeDirsRef.current = nextDirs;
    setActiveDirs(nextDirs);
    if (nextDirs.length > 0) {
      hapticsService.dpad();
    }
  };

  const resolveTouchToDirections = (evt: GestureResponderEvent): DirectionKey[] => {
    const half = sizeRef.current / 2;
    const dx = evt.nativeEvent.locationX - half;
    const dy = evt.nativeEvent.locationY - half;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < sizeRef.current * 0.1) return [];

    const angle = Math.atan2(dy, dx); // -PI..PI, 0 = right, PI/2 = down
    const deg = (angle * 180) / Math.PI;

    // 8-way angle slicing for smooth thumb sliding
    if (deg >= -22.5 && deg < 22.5) return ['right'];
    if (deg >= 22.5 && deg < 67.5) return ['down', 'right'];
    if (deg >= 67.5 && deg < 112.5) return ['down'];
    if (deg >= 112.5 && deg < 157.5) return ['down', 'left'];
    if (deg >= 157.5 || deg < -157.5) return ['left'];
    if (deg >= -157.5 && deg < -112.5) return ['up', 'left'];
    if (deg >= -112.5 && deg < -67.5) return ['up'];
    return ['up', 'right'];
  };

  useEffect(() => {
    return () => {
      activeDirsRef.current.forEach((d) => socketService.gamepadButtonUp(d));
      activeDirsRef.current = [];
    };
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (evt) => {
        syncDirections(resolveTouchToDirections(evt));
      },
      onPanResponderMove: (evt) => {
        syncDirections(resolveTouchToDirections(evt));
      },
      onPanResponderRelease: () => {
        syncDirections([]);
      },
      onPanResponderTerminate: () => {
        syncDirections([]);
      },
    })
  ).current;

  const petalSize = Math.round(size * 0.36);
  const baseBg = isDark ? 'rgba(66, 66, 72, 0.85)' : 'rgba(226, 232, 240, 0.95)';
  const activeBg = accent.primary;
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.2)';
  const arrowCol = isDark ? '#e5e5ea' : tokens.textWhite;

  const renderPetal = (dir: DirectionKey, symbol: string, posStyle: any) => {
    const isActive = activeDirs.includes(dir);
    return (
      <View
        pointerEvents="none"
        style={[
          styles.petal,
          posStyle,
          {
            width: petalSize,
            height: petalSize,
            backgroundColor: isActive ? activeBg : baseBg,
            borderColor: isActive ? '#ffffff' : borderCol,
          },
        ]}
      >
        <Text style={[styles.arrow, { color: isActive ? '#ffffff' : arrowCol }]}>{symbol}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.container, { width: size, height: size }]} {...panResponder.panHandlers}>
      {renderPetal('up', '▲', styles.petalUp)}
      {renderPetal('down', '▼', styles.petalDown)}
      {renderPetal('left', '◀', styles.petalLeft)}
      {renderPetal('right', '▶', styles.petalRight)}
      <View
        pointerEvents="none"
        style={[
          styles.centerDisc,
          {
            width: size * 0.26,
            height: size * 0.26,
            backgroundColor: isDark ? '#2c2c30' : '#cbd5e1',
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  petal: {
    position: 'absolute',
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  petalUp: {
    top: 0,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  petalDown: {
    bottom: 0,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  petalLeft: {
    left: 0,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  petalRight: {
    right: 0,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
  },
  arrow: {
    fontSize: 11,
    fontWeight: '800',
  },
  centerDisc: {
    borderRadius: 999,
  },
});
