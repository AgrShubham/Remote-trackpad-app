import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, PanResponder, StyleSheet, View } from 'react-native';
import { hapticsService } from '../services/HapticsService';

interface MovableControlProps {
  id: string;
  editMode: boolean;
  isSelected?: boolean;
  x: number;
  y: number;
  scale?: number;
  stageWidth: number;
  stageHeight: number;
  accentColor: string;
  onSelect?: (id: string) => void;
  onPositionChange: (id: string, nextX: number, nextY: number) => void;
  children: React.ReactNode;
}

export const MovableControl: React.FC<MovableControlProps> = ({
  id,
  editMode,
  isSelected = false,
  x,
  y,
  scale = 1,
  stageWidth,
  stageHeight,
  accentColor,
  onSelect,
  onPositionChange,
  children,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const sizeRef = useRef({ width: 56, height: 56 });
  const dragOffset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // Fresh refs for PanResponder
  const editModeRef = useRef(editMode);
  editModeRef.current = editMode;
  const posRef = useRef({ x, y });
  posRef.current = { x, y };
  const stageRef = useRef({ width: stageWidth, height: stageHeight });
  stageRef.current = { width: stageWidth, height: stageHeight };
  const idRef = useRef(id);
  idRef.current = id;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onChangeRef = useRef(onPositionChange);
  onChangeRef.current = onPositionChange;

  useEffect(() => {
    dragOffset.setValue({ x: 0, y: 0 });
  }, [x, y, editMode, dragOffset]);

  const clampPos = (rawX: number, rawY: number) => {
    const maxX = Math.max(0, stageRef.current.width - sizeRef.current.width);
    const maxY = Math.max(0, stageRef.current.height - sizeRef.current.height);
    return {
      cx: Math.round(Math.max(0, Math.min(maxX, rawX))),
      cy: Math.round(Math.max(0, Math.min(maxY, rawY))),
    };
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => editModeRef.current,
      onStartShouldSetPanResponderCapture: () => editModeRef.current,
      onMoveShouldSetPanResponder: () => editModeRef.current,
      onMoveShouldSetPanResponderCapture: () => editModeRef.current,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: () => {
        setIsDragging(true);
        dragOffset.setValue({ x: 0, y: 0 });
        if (onSelectRef.current) {
          onSelectRef.current(idRef.current);
        }
        hapticsService.light();
      },

      onPanResponderMove: (_evt, gestureState) => {
        const { cx, cy } = clampPos(
          posRef.current.x + gestureState.dx,
          posRef.current.y + gestureState.dy
        );
        dragOffset.setValue({
          x: cx - posRef.current.x,
          y: cy - posRef.current.y,
        });
      },

      onPanResponderRelease: (_evt, gestureState) => {
        const { cx, cy } = clampPos(
          posRef.current.x + gestureState.dx,
          posRef.current.y + gestureState.dy
        );
        dragOffset.setValue({ x: 0, y: 0 });
        setIsDragging(false);
        onChangeRef.current(idRef.current, cx, cy);
        hapticsService.light();
      },

      onPanResponderTerminate: () => {
        dragOffset.setValue({ x: 0, y: 0 });
        setIsDragging(false);
      },
    })
  ).current;

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      sizeRef.current = { width, height };
    }
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      {...(editMode ? panResponder.panHandlers : {})}
      style={[
        styles.wrapper,
        {
          left: x,
          top: y,
          zIndex: isDragging ? 50 : isSelected && editMode ? 30 : editMode ? 20 : 2,
          transform: [
            ...dragOffset.getTranslateTransform(),
            { scale },
          ],
        },
        editMode && {
          borderWidth: isSelected ? 2 : 1.25,
          borderStyle: isSelected ? 'solid' : 'dashed',
          borderColor: isDragging || isSelected ? accentColor : 'rgba(161, 161, 170, 0.55)',
          borderRadius: 14,
          padding: 2,
          backgroundColor: isDragging
            ? 'rgba(255, 255, 255, 0.14)'
            : isSelected
            ? 'rgba(255, 255, 255, 0.09)'
            : 'rgba(255, 255, 255, 0.02)',
        },
      ]}
    >
      <View pointerEvents={editMode ? 'none' : 'auto'}>{children}</View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
  },
});
