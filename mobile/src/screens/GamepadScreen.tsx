import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  PanResponder,
  Dimensions,
  TextInput,
  LayoutChangeEvent,
  ScrollView,
  Share,
} from 'react-native';
import Orientation from 'react-native-orientation-locker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { socketService, ConnectionStatus } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';
import { ConcentricStick } from '../components/ConcentricStick';
import { CloverDpad } from '../components/CloverDpad';
import { MovableControl } from '../components/MovableControl';
import { RebindModal, ButtonBinding } from '../components/RebindModal';
import {
  ControlPos,
  LayoutMap,
  getDefaultGamepadLayout,
} from '../config/gamepadDefaultLayouts';
import {
  XboxControllerIcon,
  CrosshairIcon,
  SteeringWheelIcon,
  MouseBasicIcon,
  MissileFireIcon,
  SprintIcon,
  BoltIcon,
  GasPedalIcon,
  BrakePedalIcon,
  HandbrakeIcon,
  KeyboardMiniIcon,
  VolumeIcon,
} from '../components/GamepadIcons';

const GAMEPAD_BINDINGS_KEY = '@remote_mouse_gp_bindings';
const GAMEPAD_PRESET_KEY = '@remote_mouse_gp_preset_v2';
const GAMEPAD_PAGE_KEY = '@remote_mouse_gp_page_v2';
const GAMEPAD_DEADZONE_KEY = '@remote_mouse_gp_deadzone';
const GAMEPAD_SENSITIVITY_KEY = '@remote_mouse_gp_sensitivity';
const GAMEPAD_AMB_MOUSE_ENABLED_KEY = '@remote_mouse_gp_amb_enabled';
const GAMEPAD_AMB_MOUSE_SPEED_KEY = '@remote_mouse_gp_amb_speed';
const GAMEPAD_CUSTOM_LAYOUTS_KEY = '@remote_mouse_gp_custom_layouts_v1';
const GAMEPAD_XINPUT_MODE_KEY = '@remote_mouse_gp_xinput_mode';
const GAMEPAD_PROFILES_KEY = '@remote_mouse_gp_profiles_v1';

interface CustomGamepadProfile {
  id: string;
  name: string;
  preset: GamepadPreset;
  subPage: number;
  layout: LayoutMap;
}

export type GamepadPreset = 'xbox' | 'combat' | 'racing' | 'basic';

interface PresetMeta {
  id: GamepadPreset;
  title: string;
  subtitle: string;
  pages: number;
}

const BUILTIN_PRESETS: PresetMeta[] = [
  { id: 'xbox', title: 'Xbox', subtitle: 'Asymmetric & Symmetric', pages: 2 },
  { id: 'combat', title: 'Combat', subtitle: 'FPS & Action Aim', pages: 1 },
  { id: 'racing', title: 'Racing', subtitle: 'Stick & Arrow Steer', pages: 2 },
  { id: 'basic', title: 'Basic', subtitle: 'Trackpad & Media', pages: 3 },
];

const DEFAULT_BINDINGS: Record<string, ButtonBinding> = {
  A: { id: 'A', label: 'JUMP', key: 'space' },
  B: { id: 'B', label: 'CROUCH', key: 'c' },
  X: { id: 'X', label: 'RELOAD', key: 'r' },
  Y: { id: 'Y', label: 'USE', key: 'e' },
  LB: { id: 'LB', label: 'AIM', key: 'mouse_right' },
  RB: { id: 'RB', label: 'MELEE', key: 'v' },
  LT: { id: 'LT', label: 'BRAKE', key: 'q' },
  RT: { id: 'RT', label: 'FIRE', key: 'mouse_left' },
  LS: { id: 'LS', label: 'SPRINT', key: 'shift' },
  RS: { id: 'RS', label: 'LOCK', key: 'f' },
  SELECT: { id: 'SELECT', label: 'MAP', key: 'm' },
  START: { id: 'START', label: 'PAUSE', key: 'esc' },
};

interface GamepadScreenProps {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onBackToDashboard?: () => void;
}

export const GamepadScreen: React.FC<GamepadScreenProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onBackToDashboard,
}) => {
  const { isDark, accent } = useTheme();
  const [preset, setPreset] = useState<GamepadPreset>('xbox');
  const [subPage, setSubPage] = useState<number>(0);
  const [labelMode, setLabelMode] = useState<0 | 1 | 2>(0);
  const [bindings, setBindings] = useState<Record<string, ButtonBinding>>(DEFAULT_BINDINGS);
  const [activeIds, setActiveIds] = useState<Record<string, boolean>>({});
  const [connStatus, setConnStatus] = useState<ConnectionStatus>(socketService.getStatus());

  const [editMode, setEditMode] = useState(false);
  const editModeRef = useRef(false);
  editModeRef.current = editMode;
  const [selectedControlId, setSelectedControlId] = useState<string | null>(null);
  const selectedControlIdRef = useRef<string | null>(null);
  selectedControlIdRef.current = selectedControlId;
  const [editHudAtBottom, setEditHudAtBottom] = useState(false);
  const resizeTrackRef = useRef<{ x: number; width: number }>({ x: 0, width: 160 });
  const resizeTrackViewRef = useRef<View | null>(null);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() => {
    const win = Dimensions.get('window');
    return { width: Math.max(300, win.width - 24), height: Math.max(240, win.height - 150) };
  });

  const [savedLayouts, setSavedLayouts] = useState<Record<string, LayoutMap>>({});
  const [draftLayout, setDraftLayout] = useState<LayoutMap | null>(null);
  const [customProfiles, setCustomProfiles] = useState<CustomGamepadProfile[]>([]);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [profileStatusMsg, setProfileStatusMsg] = useState<string | null>(null);

  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [isTuningOpen, setIsTuningOpen] = useState(false);
  const [isQuickTextOpen, setIsQuickTextOpen] = useState(false);
  const [quickText, setQuickText] = useState('');

  const [isLandscape, setIsLandscape] = useState<boolean>(() => {
    const { width, height } = Dimensions.get('window');
    return width > height;
  });

  const [deadzone, setDeadzone] = useState<number>(0.12);
  const [stickSensitivity, setStickSensitivity] = useState<number>(1.0);
  const [ambientMouseEnabled, setAmbientMouseEnabled] = useState<boolean>(true);
  const [ambientMouseSpeed, setAmbientMouseSpeed] = useState<number>(1.4);
  const [xinputMode, setXinputMode] = useState<boolean>(false);

  const [rebindTarget, setRebindTarget] = useState<ButtonBinding | null>(null);
  const [rebindModalVisible, setRebindModalVisible] = useState(false);
  const longPressTimer = useRef<any>(null);

  // Slider measurement refs
  const deadzoneTrackRef = useRef<View>(null);
  const deadzoneWidthRef = useRef<number>(200);
  const deadzonePageXRef = useRef<number>(0);

  const sensTrackRef = useRef<View>(null);
  const sensWidthRef = useRef<number>(200);
  const sensPageXRef = useRef<number>(0);

  const ambSpeedTrackRef = useRef<View>(null);
  const ambSpeedWidthRef = useRef<number>(200);
  const ambSpeedPageXRef = useRef<number>(0);

  // ================= AMBIENT BACKGROUND TOUCHPAD =================
  const ambLastX = useRef(0);
  const ambLastY = useRef(0);
  const ambStartTime = useRef(0);
  const ambStartX = useRef(0);
  const ambStartY = useRef(0);
  const ambMaxTouches = useRef(0);
  const ambPrevTouches = useRef(0);
  const ambLastScrollY = useRef(0);
  const ambIsScrolling = useRef(false);

  const ambSpeedRef = useRef(ambientMouseSpeed);
  ambSpeedRef.current = ambientMouseSpeed;
  const ambEnabledRef = useRef(ambientMouseEnabled);
  ambEnabledRef.current = ambientMouseEnabled;

  const ambientPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !editModeRef.current && ambEnabledRef.current,
      onMoveShouldSetPanResponder: () => !editModeRef.current && ambEnabledRef.current,
      onPanResponderTerminationRequest: () => true,

      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        const count = touches.length;
        ambMaxTouches.current = count;
        ambPrevTouches.current = count;
        ambIsScrolling.current = false;
        ambStartTime.current = Date.now();

        if (count === 1) {
          ambStartX.current = touches[0].pageX;
          ambStartY.current = touches[0].pageY;
          ambLastX.current = touches[0].pageX;
          ambLastY.current = touches[0].pageY;
        } else if (count === 2) {
          ambLastScrollY.current = (touches[0].pageY + touches[1].pageY) / 2;
        }
      },

      onPanResponderMove: (evt) => {
        if (editModeRef.current) return;
        const touches = evt.nativeEvent.touches;
        const count = touches.length;
        if (count > ambMaxTouches.current) ambMaxTouches.current = count;

        if (count !== ambPrevTouches.current) {
          ambPrevTouches.current = count;
          if (count === 1) {
            ambLastX.current = touches[0].pageX;
            ambLastY.current = touches[0].pageY;
          } else if (count === 2) {
            ambLastScrollY.current = (touches[0].pageY + touches[1].pageY) / 2;
          }
          return;
        }

        if (count === 2) {
          const avgY = (touches[0].pageY + touches[1].pageY) / 2;
          const dy = ambLastScrollY.current - avgY;
          ambLastScrollY.current = avgY;
          if (Math.abs(dy) > 0.4) {
            ambIsScrolling.current = true;
            socketService.scroll(0, dy * 1.8);
          }
          return;
        }

        if (count === 1) {
          const x = touches[0].pageX;
          const y = touches[0].pageY;
          const rawDx = x - ambLastX.current;
          const rawDy = y - ambLastY.current;
          ambLastX.current = x;
          ambLastY.current = y;

          if (Math.abs(rawDx) > 0.1 || Math.abs(rawDy) > 0.1) {
            const dist = Math.sqrt(rawDx * rawDx + rawDy * rawDy);
            const accel = dist > 6 ? 2.1 : dist > 1.5 ? 1.35 : 1.0;
            socketService.move(rawDx * accel * ambSpeedRef.current, rawDy * accel * ambSpeedRef.current);
          }
        }
      },

      onPanResponderRelease: (evt) => {
        if (editModeRef.current) return;
        const duration = Date.now() - ambStartTime.current;
        if (ambMaxTouches.current === 2 && !ambIsScrolling.current && duration < 320) {
          socketService.click('right');
          hapticsService.light();
          return;
        }
        if (ambMaxTouches.current === 1) {
          const dx = Math.abs(evt.nativeEvent.pageX - ambStartX.current);
          const dy = Math.abs(evt.nativeEvent.pageY - ambStartY.current);
          if (Math.sqrt(dx * dx + dy * dy) < 10 && duration < 260) {
            socketService.click('left');
            hapticsService.light();
          }
        }
      },
    })
  ).current;

  // Dedicated Scroll Strip PanResponder (vertical & horizontal)
  const scrollLastPos = useRef(0);
  const createScrollStripResponder = (axis: 'vertical' | 'horizontal') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !editModeRef.current,
      onStartShouldSetPanResponderCapture: () => !editModeRef.current,
      onMoveShouldSetPanResponder: () => !editModeRef.current,
      onMoveShouldSetPanResponderCapture: () => !editModeRef.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        scrollLastPos.current = axis === 'vertical' ? evt.nativeEvent.pageY : evt.nativeEvent.pageX;
        hapticsService.light();
      },
      onPanResponderMove: (evt) => {
        const current = axis === 'vertical' ? evt.nativeEvent.pageY : evt.nativeEvent.pageX;
        const delta = scrollLastPos.current - current;
        scrollLastPos.current = current;
        if (Math.abs(delta) > 0.5) {
          if (axis === 'vertical') {
            socketService.scroll(0, delta * 1.5);
          } else {
            socketService.scroll(delta * 1.5, 0);
          }
        }
      },
    });

  const verticalScrollPan = useRef(createScrollStripResponder('vertical')).current;
  const horizontalScrollPan = useRef(createScrollStripResponder('horizontal')).current;

  // ================= LIFECYCLE =================
  useEffect(() => {
    // Default to Landscape when entering Gamepad
    try {
      Orientation.lockToLandscape();
      setIsLandscape(true);
    } catch (e) {}

    const dimSub = Dimensions.addEventListener('change', ({ window }) => {
      setIsLandscape(window.width > window.height);
    });
    const sockSub = socketService.subscribe((status) => {
      setConnStatus(status);
    });
    loadSavedSettings();

    return () => {
      dimSub?.remove();
      sockSub();
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
      socketService.gamepadReleaseAll();
      try {
        Orientation.lockToPortrait();
      } catch (e) {}
    };
  }, []);

  const loadSavedSettings = async () => {
    try {
      const [b, p, pg, dz, sens, ambEn, ambSp, layoutsJson, xinputPref, profilesJson] = await Promise.all([
        AsyncStorage.getItem(GAMEPAD_BINDINGS_KEY),
        AsyncStorage.getItem(GAMEPAD_PRESET_KEY),
        AsyncStorage.getItem(GAMEPAD_PAGE_KEY),
        AsyncStorage.getItem(GAMEPAD_DEADZONE_KEY),
        AsyncStorage.getItem(GAMEPAD_SENSITIVITY_KEY),
        AsyncStorage.getItem(GAMEPAD_AMB_MOUSE_ENABLED_KEY),
        AsyncStorage.getItem(GAMEPAD_AMB_MOUSE_SPEED_KEY),
        AsyncStorage.getItem(GAMEPAD_CUSTOM_LAYOUTS_KEY),
        AsyncStorage.getItem(GAMEPAD_XINPUT_MODE_KEY),
        AsyncStorage.getItem(GAMEPAD_PROFILES_KEY),
      ]);
      if (b) setBindings(JSON.parse(b));
      if (p && ['xbox', 'combat', 'racing', 'basic'].includes(p)) {
        setPreset(p as GamepadPreset);
      }
      if (pg) setSubPage(parseInt(pg, 10) || 0);
      if (dz) setDeadzone(parseFloat(dz));
      if (sens) setStickSensitivity(parseFloat(sens));
      if (ambEn !== null) setAmbientMouseEnabled(ambEn === 'true');
      if (ambSp) setAmbientMouseSpeed(parseFloat(ambSp));
      if (layoutsJson) setSavedLayouts(JSON.parse(layoutsJson));
      if (xinputPref !== null) setXinputMode(xinputPref === 'true');
      if (profilesJson) setCustomProfiles(JSON.parse(profilesJson));
    } catch (e) {}
  };

  // ================= CUSTOM LAYOUT STATE =================
  const layoutKey = `${preset}_${subPage}_${stageSize.width > stageSize.height ? 'land' : 'port'}`;

  const defaultLayout = useMemo(
    () => getDefaultGamepadLayout(preset, subPage, stageSize.width, stageSize.height),
    [preset, subPage, stageSize.width, stageSize.height]
  );

  const activeLayout: LayoutMap = useMemo(() => {
    const base = defaultLayout;
    const source = editMode && draftLayout ? draftLayout : savedLayouts[layoutKey];
    if (!source) return base;
    const merged: LayoutMap = { ...base };
    Object.keys(base).forEach((id) => {
      if (source[id]) {
        merged[id] = {
          x: Math.max(0, Math.min(stageSize.width - 40, source[id].x)),
          y: Math.max(0, Math.min(stageSize.height - 40, source[id].y)),
          scale: source[id].scale ?? 1,
        };
      }
    });
    return merged;
  }, [defaultLayout, editMode, draftLayout, savedLayouts, layoutKey, stageSize]);

  const enterEditMode = () => {
    socketService.gamepadReleaseAll();
    setActiveIds({});
    setDraftLayout({ ...activeLayout });
    setSelectedControlId(null);
    setEditMode(true);
    hapticsService.medium();
  };

  const handleControlPositionChange = (id: string, nextX: number, nextY: number) => {
    setDraftLayout((prev) => {
      const base = prev || activeLayout;
      const existing = base[id] || { x: nextX, y: nextY, scale: 1 };
      return {
        ...base,
        [id]: { ...existing, x: nextX, y: nextY },
      };
    });
  };

  const handleControlScaleChange = (id: string, rawScale: number) => {
    const clamped = Math.round(Math.max(0.65, Math.min(1.5, rawScale)) * 20) / 20;
    setDraftLayout((prev) => {
      const base = prev || activeLayout;
      const existing = base[id] || { x: 16, y: 16 };
      return {
        ...base,
        [id]: { ...existing, scale: clamped },
      };
    });
  };

  const updateResizeFromPageX = (pageX: number) => {
    const cid = selectedControlIdRef.current;
    if (!cid) return;
    const { x, width } = resizeTrackRef.current;
    if (width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (pageX - x) / width));
    const nextScale = 0.65 + ratio * (1.5 - 0.65);
    handleControlScaleChange(cid, nextScale);
  };

  const resizeSliderPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const pageX = e.nativeEvent?.pageX;
        if (typeof pageX !== 'number') return;
        if (resizeTrackViewRef.current) {
          resizeTrackViewRef.current.measureInWindow((wx, _wy, ww) => {
            if (ww > 0) resizeTrackRef.current = { x: wx, width: ww };
            updateResizeFromPageX(pageX);
          });
        } else {
          updateResizeFromPageX(pageX);
        }
        hapticsService.light();
      },
      onPanResponderMove: (e) => {
        const pageX = e.nativeEvent?.pageX;
        if (typeof pageX === 'number') {
          updateResizeFromPageX(pageX);
        }
      },
    })
  ).current;

  const saveEditLayout = async () => {
    const toSave = draftLayout || activeLayout;
    const updated = {
      ...savedLayouts,
      [layoutKey]: toSave,
    };
    setSavedLayouts(updated);
    setDraftLayout(null);
    setSelectedControlId(null);
    setEditMode(false);
    hapticsService.medium();
    try {
      await AsyncStorage.setItem(GAMEPAD_CUSTOM_LAYOUTS_KEY, JSON.stringify(updated));
    } catch (e) {}
  };

  const resetCurrentLayout = async () => {
    setDraftLayout({ ...defaultLayout });
    setSelectedControlId(null);
    const updated = { ...savedLayouts };
    delete updated[layoutKey];
    setSavedLayouts(updated);
    hapticsService.light();
    try {
      await AsyncStorage.setItem(GAMEPAD_CUSTOM_LAYOUTS_KEY, JSON.stringify(updated));
    } catch (e) {}
  };

  // ================= CUSTOM PROFILES (CREATE / LOAD / IMPORT / EXPORT) =================
  const saveCurrentAsProfile = async () => {
    const trimmed = newProfileName.trim() || `${currentMeta.title} Custom`;
    const newProf: CustomGamepadProfile = {
      id: `prof_${Date.now()}`,
      name: trimmed,
      preset,
      subPage,
      layout: { ...activeLayout },
    };
    const updated = [newProf, ...customProfiles].slice(0, 12);
    setCustomProfiles(updated);
    setNewProfileName('');
    setProfileStatusMsg(`Saved "${trimmed}"`);
    hapticsService.medium();
    try {
      await AsyncStorage.setItem(GAMEPAD_PROFILES_KEY, JSON.stringify(updated));
    } catch (e) {}
  };

  const applyProfile = async (prof: CustomGamepadProfile) => {
    const targetKey = `${prof.preset}_${prof.subPage}_${stageSize.width > stageSize.height ? 'land' : 'port'}`;
    const updatedLayouts = { ...savedLayouts, [targetKey]: prof.layout };
    setSavedLayouts(updatedLayouts);
    setPreset(prof.preset);
    setSubPage(prof.subPage);
    setIsProfileModalOpen(false);
    setIsDashboardOpen(false);
    hapticsService.medium();
    try {
      await AsyncStorage.setItem(GAMEPAD_CUSTOM_LAYOUTS_KEY, JSON.stringify(updatedLayouts));
    } catch (e) {}
  };

  const deleteProfile = async (id: string) => {
    const updated = customProfiles.filter((p) => p.id !== id);
    setCustomProfiles(updated);
    hapticsService.light();
    try {
      await AsyncStorage.setItem(GAMEPAD_PROFILES_KEY, JSON.stringify(updated));
    } catch (e) {}
  };

  const exportCurrentProfile = async () => {
    const payload: CustomGamepadProfile = {
      id: `export_${Date.now()}`,
      name: newProfileName.trim() || `${currentMeta.title} Profile`,
      preset,
      subPage,
      layout: activeLayout,
    };
    try {
      await Share.share({
        title: `Gamepad Profile: ${payload.name}`,
        message: JSON.stringify(payload),
      });
    } catch (e) {}
  };

  const importProfileFromJson = async () => {
    try {
      const parsed = JSON.parse(importJsonText.trim());
      if (
        !parsed ||
        !['xbox', 'combat', 'racing', 'basic'].includes(parsed.preset) ||
        typeof parsed.layout !== 'object'
      ) {
        setProfileStatusMsg('Invalid profile JSON.');
        return;
      }
      const imported: CustomGamepadProfile = {
        id: `imp_${Date.now()}`,
        name: String(parsed.name || 'Imported Profile').slice(0, 28),
        preset: parsed.preset,
        subPage: Number(parsed.subPage) || 0,
        layout: parsed.layout,
      };
      const updated = [imported, ...customProfiles].slice(0, 12);
      setCustomProfiles(updated);
      setImportJsonText('');
      setProfileStatusMsg(`Imported "${imported.name}"`);
      await AsyncStorage.setItem(GAMEPAD_PROFILES_KEY, JSON.stringify(updated));
      await applyProfile(imported);
    } catch {
      setProfileStatusMsg('Could not parse JSON. Paste a valid exported profile.');
    }
  };

  const selectPreset = (nextPreset: GamepadPreset) => {
    if (editMode) setEditMode(false);
    setDraftLayout(null);
    setPreset(nextPreset);
    setSubPage(0);
    setIsDashboardOpen(false);
    AsyncStorage.setItem(GAMEPAD_PRESET_KEY, nextPreset).catch(() => {});
    AsyncStorage.setItem(GAMEPAD_PAGE_KEY, '0').catch(() => {});
    hapticsService.light();
  };

  const selectSubPage = (idx: number) => {
    if (editMode) setEditMode(false);
    setDraftLayout(null);
    setSubPage(idx);
    AsyncStorage.setItem(GAMEPAD_PAGE_KEY, String(idx)).catch(() => {});
    hapticsService.light();
  };

  const toggleOrientation = () => {
    if (editMode) setEditMode(false);
    setDraftLayout(null);
    hapticsService.light();
    if (isLandscape) {
      try {
        Orientation.lockToPortrait();
      } catch (e) {}
      setIsLandscape(false);
    } else {
      try {
        Orientation.lockToLandscape();
      } catch (e) {}
      setIsLandscape(true);
    }
  };

  const saveBinding = async (id: string, newLabel: string, newKey: string) => {
    const base = bindings[id] || DEFAULT_BINDINGS[id];
    const updated = {
      ...bindings,
      [id]: { id, label: newLabel || base.label, key: newKey || base.key },
    };
    setBindings(updated);
    try {
      await AsyncStorage.setItem(GAMEPAD_BINDINGS_KEY, JSON.stringify(updated));
    } catch (e) {}
  };

  const getButtonText = (id: string): string => {
    const b = bindings[id] || DEFAULT_BINDINGS[id];
    if (!b) return id;
    if (labelMode === 0) return id;
    if (labelMode === 1) return b.label;
    return b.key.toUpperCase();
  };

  const setPressed = (id: string, pressed: boolean) => {
    setActiveIds((prev) => (prev[id] === pressed ? prev : { ...prev, [id]: pressed }));
  };

  const pressBoundIn = (id: string, kind: 'btn' | 'trigger' | 'bumper' = 'btn') => {
    if (editModeRef.current) return;
    setPressed(id, true);
    const b = bindings[id] || DEFAULT_BINDINGS[id];
    if (xinputMode) {
      socketService.xinputButtonDown(id);
    } else if (b) {
      socketService.gamepadButtonDown(b.key);
    }
    if (kind === 'trigger') hapticsService.gamepadTrigger();
    else if (kind === 'bumper') hapticsService.gamepadBumper();
    else hapticsService.gamepadButton();

    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      if (b && !editModeRef.current && !xinputMode) {
        setRebindTarget(b);
        setRebindModalVisible(true);
      }
    }, 750);
  };

  const pressBoundOut = (id: string) => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    setPressed(id, false);
    if (editModeRef.current) return;
    const b = bindings[id] || DEFAULT_BINDINGS[id];
    if (xinputMode) {
      socketService.xinputButtonUp(id);
    } else if (b) {
      socketService.gamepadButtonUp(b.key);
    }
  };

  const pressDirectIn = (uid: string, inputCode: string, tapOnly = false) => {
    if (editModeRef.current) return;
    setPressed(uid, true);
    if (tapOnly) {
      socketService.gamepadButtonDown(inputCode);
      setTimeout(() => socketService.gamepadButtonUp(inputCode), 45);
    } else {
      socketService.gamepadButtonDown(inputCode);
    }
    hapticsService.gamepadButton();
  };

  const pressDirectOut = (uid: string, inputCode: string, tapOnly = false) => {
    setPressed(uid, false);
    if (editModeRef.current) return;
    if (!tapOnly) {
      socketService.gamepadButtonUp(inputCode);
    }
  };

  // ================= SLIDER HANDLERS =================
  const updateDeadzoneFromPageX = (pageX: number) => {
    const frac = Math.max(0, Math.min(1, (pageX - deadzonePageXRef.current) / (deadzoneWidthRef.current || 200)));
    const val = parseFloat((0.05 + frac * 0.25).toFixed(2));
    setDeadzone(val);
    AsyncStorage.setItem(GAMEPAD_DEADZONE_KEY, val.toString()).catch(() => {});
  };
  const deadzonePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        updateDeadzoneFromPageX(e.nativeEvent.pageX);
        hapticsService.light();
      },
      onPanResponderMove: (e) => updateDeadzoneFromPageX(e.nativeEvent.pageX),
    })
  ).current;

  const updateSensFromPageX = (pageX: number) => {
    const frac = Math.max(0, Math.min(1, (pageX - sensPageXRef.current) / (sensWidthRef.current || 200)));
    const val = parseFloat((0.5 + frac * 2.0).toFixed(1));
    setStickSensitivity(val);
    AsyncStorage.setItem(GAMEPAD_SENSITIVITY_KEY, val.toString()).catch(() => {});
  };
  const sensPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        updateSensFromPageX(e.nativeEvent.pageX);
        hapticsService.light();
      },
      onPanResponderMove: (e) => updateSensFromPageX(e.nativeEvent.pageX),
    })
  ).current;

  const updateAmbSpeedFromPageX = (pageX: number) => {
    const frac = Math.max(0, Math.min(1, (pageX - ambSpeedPageXRef.current) / (ambSpeedWidthRef.current || 200)));
    const val = parseFloat((0.5 + frac * 2.5).toFixed(1));
    setAmbientMouseSpeed(val);
    AsyncStorage.setItem(GAMEPAD_AMB_MOUSE_SPEED_KEY, val.toString()).catch(() => {});
  };
  const ambSpeedPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        updateAmbSpeedFromPageX(e.nativeEvent.pageX);
        hapticsService.light();
      },
      onPanResponderMove: (e) => updateAmbSpeedFromPageX(e.nativeEvent.pageX),
    })
  ).current;

  // ================= THEME-AWARE PALETTE =================
  const palette = useMemo(
    () => ({
      canvasBg: isDark ? '#1e1e20' : '#f4f4f5',
      padBg: isDark ? 'rgba(72, 72, 76, 0.85)' : '#ffffff',
      padBorder: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(24, 24, 27, 0.16)',
      padActiveBg: accent.primary,
      padText: isDark ? '#ececef' : '#18181b',
      pillBg: isDark ? 'rgba(54, 54, 58, 0.92)' : '#ffffff',
      mutedText: isDark ? '#a1a1aa' : '#52525b',
      modalBg: isDark ? '#18181b' : '#ffffff',
      tileBg: isDark ? '#27272a' : '#ececef',
    }),
    [isDark, accent.primary]
  );

  const matteBtnStyle = (id: string, diameter = 52) => [
    styles.matteCircle,
    {
      width: diameter,
      height: diameter,
      borderRadius: diameter / 2,
      backgroundColor: activeIds[id] ? palette.padActiveBg : palette.padBg,
      borderColor: activeIds[id] ? '#ffffff' : palette.padBorder,
    },
  ];

  // Helper to wrap any control in MovableControl
  const wrapMovable = (id: string, node: React.ReactNode) => {
    const pos: ControlPos = activeLayout[id] || { x: 16, y: 16, scale: 1 };
    return (
      <MovableControl
        key={`${layoutKey}_${id}`}
        id={id}
        editMode={editMode}
        isSelected={selectedControlId === id}
        x={pos.x}
        y={pos.y}
        scale={pos.scale ?? 1}
        stageWidth={stageSize.width}
        stageHeight={stageSize.height}
        accentColor={isDark ? '#ffffff' : '#18181b'}
        onSelect={(cid) => setSelectedControlId(cid)}
        onPositionChange={handleControlPositionChange}
      >
        {node}
      </MovableControl>
    );
  };

  // ================= PRESET RENDERERS (ALL MOVABLE!) =================
  const renderControls = () => {
    const stickSize = isLandscape ? 114 : 104;
    const dpadSize = isLandscape ? 110 : 100;
    const abxyBtn = isLandscape ? 44 : 40;

    if (preset === 'xbox') {
      return (
        <>
          {wrapMovable(
            'LT',
            <TouchableOpacity
              style={matteBtnStyle('LT', subPage === 1 ? 52 : 54)}
              onPressIn={() => pressBoundIn('LT', 'trigger')}
              onPressOut={() => pressBoundOut('LT')}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['LT'] ? '#fff' : palette.padText }]}>
                {getButtonText('LT')}
              </Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'LB',
            <TouchableOpacity
              style={matteBtnStyle('LB', subPage === 1 ? 46 : 44)}
              onPressIn={() => pressBoundIn('LB', 'bumper')}
              onPressOut={() => pressBoundOut('LB')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['LB'] ? '#fff' : palette.padText }]}>
                {getButtonText('LB')}
              </Text>
            </TouchableOpacity>
          )}
          {wrapMovable('DPAD', <CloverDpad size={dpadSize} xinputMode={xinputMode} />)}
          {wrapMovable(
            'LS_CLICK',
            <TouchableOpacity
              style={matteBtnStyle('LS', 38)}
              onPressIn={() => pressBoundIn('LS')}
              onPressOut={() => pressBoundOut('LS')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['LS'] ? '#fff' : palette.padText }]}>
                {getButtonText('LS')}
              </Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'LS_STICK',
            <ConcentricStick
              label="LS"
              size={stickSize}
              deadzone={deadzone}
              sensitivity={stickSensitivity}
              xinputMode={xinputMode}
              onStickClick={() =>
                xinputMode
                  ? (socketService.xinputButtonDown('LS'), setTimeout(() => socketService.xinputButtonUp('LS'), 45))
                  : pressDirectIn('LS_TAP', bindings.LS?.key || 'shift', true)
              }
            />
          )}

          {wrapMovable(
            'RB',
            <TouchableOpacity
              style={matteBtnStyle('RB', subPage === 1 ? 46 : 44)}
              onPressIn={() => pressBoundIn('RB', 'bumper')}
              onPressOut={() => pressBoundOut('RB')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['RB'] ? '#fff' : palette.padText }]}>
                {getButtonText('RB')}
              </Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'RT',
            <TouchableOpacity
              style={matteBtnStyle('RT', subPage === 1 ? 52 : 54)}
              onPressIn={() => pressBoundIn('RT', 'trigger')}
              onPressOut={() => pressBoundOut('RT')}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['RT'] ? '#fff' : palette.padText }]}>
                {getButtonText('RT')}
              </Text>
            </TouchableOpacity>
          )}

          {wrapMovable(
            'ABXY',
            (() => {
              const abxyW = Math.round(abxyBtn * 2.8);
              const abxyH = Math.round(abxyBtn * 2.5);
              const cxDiamond = (abxyW - abxyBtn) / 2;
              const offsets: Record<'Y' | 'X' | 'B' | 'A', { left: number; top: number }> = {
                Y: { left: cxDiamond, top: 0 },
                X: { left: 0, top: Math.round(abxyBtn * 0.75) },
                B: { left: abxyW - abxyBtn, top: Math.round(abxyBtn * 0.75) },
                A: { left: cxDiamond, top: abxyH - abxyBtn },
              };
              return (
                <View style={{ width: abxyW, height: abxyH, position: 'relative' }}>
                  {(['Y', 'X', 'B', 'A'] as const).map((btn) => (
                    <TouchableOpacity
                      key={btn}
                      style={[
                        matteBtnStyle(btn, abxyBtn),
                        { position: 'absolute', left: offsets[btn].left, top: offsets[btn].top },
                      ]}
                      onPressIn={() => pressBoundIn(btn)}
                      onPressOut={() => pressBoundOut(btn)}
                      activeOpacity={1}
                    >
                      <Text style={[styles.matteLabel, { color: activeIds[btn] ? '#fff' : palette.padText }]}>
                        {getButtonText(btn)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              );
            })()
          )}

          {wrapMovable(
            'RS_STICK',
            <ConcentricStick
              label="RS"
              isRightStick
              size={stickSize}
              deadzone={deadzone}
              sensitivity={stickSensitivity}
              xinputMode={xinputMode}
              onStickClick={() =>
                xinputMode
                  ? (socketService.xinputButtonDown('RS'), setTimeout(() => socketService.xinputButtonUp('RS'), 45))
                  : pressDirectIn('RS_TAP', bindings.RS?.key || 'f', true)
              }
            />
          )}
          {wrapMovable(
            'RS_CLICK',
            <TouchableOpacity
              style={matteBtnStyle('RS', 38)}
              onPressIn={() => pressBoundIn('RS')}
              onPressOut={() => pressBoundOut('RS')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['RS'] ? '#fff' : palette.padText }]}>
                {getButtonText('RS')}
              </Text>
            </TouchableOpacity>
          )}

          {wrapMovable(
            'SELECT',
            <TouchableOpacity
              style={matteBtnStyle('SELECT', 36)}
              onPressIn={() => pressBoundIn('SELECT')}
              onPressOut={() => pressBoundOut('SELECT')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['SELECT'] ? '#fff' : palette.padText }]}>◀</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'LINK',
            <View style={{ alignItems: 'center', gap: 4 }}>
              <TouchableOpacity
                style={[
                  styles.linkCircleBtn,
                  {
                    backgroundColor: palette.pillBg,
                    borderColor: connStatus === 'connected' ? '#22c55e' : palette.padBorder,
                  },
                ]}
                onPress={() => setIsDashboardOpen(true)}
                activeOpacity={0.85}
              >
                <XboxControllerIcon size={18} color={connStatus === 'connected' ? '#22c55e' : palette.padText} />
              </TouchableOpacity>
              <View style={[styles.linkStatusPill, { backgroundColor: palette.pillBg, borderColor: palette.padBorder }]}>
                <Text style={[styles.linkStatusText, { color: connStatus === 'connected' ? '#22c55e' : palette.padText }]}>
                  {connStatus === 'connected' ? 'Linked' : 'Unlinked'}
                </Text>
              </View>
            </View>
          )}
          {wrapMovable(
            'START',
            <TouchableOpacity
              style={matteBtnStyle('START', 36)}
              onPressIn={() => pressBoundIn('START')}
              onPressOut={() => pressBoundOut('START')}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['START'] ? '#fff' : palette.padText }]}>▶</Text>
            </TouchableOpacity>
          )}
        </>
      );
    }

    if (preset === 'combat') {
      return (
        <>
          {wrapMovable(
            'C_MENU',
            <TouchableOpacity
              style={matteBtnStyle('C_MENU', 48)}
              onPressIn={() => pressDirectIn('C_MENU', 'esc', true)}
              onPressOut={() => pressDirectOut('C_MENU', 'esc', true)}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['C_MENU'] ? '#fff' : palette.padText }]}>≡</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_MAP',
            <TouchableOpacity
              style={matteBtnStyle('C_MAP', 40)}
              onPressIn={() => pressDirectIn('C_MAP', 'm', true)}
              onPressOut={() => pressDirectOut('C_MAP', 'm', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_MAP'] ? '#fff' : palette.padText }]}>M</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_CROUCH',
            <TouchableOpacity
              style={matteBtnStyle('C_CROUCH', 42)}
              onPressIn={() => pressDirectIn('C_CROUCH', 'c', true)}
              onPressOut={() => pressDirectOut('C_CROUCH', 'c', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_CROUCH'] ? '#fff' : palette.padText }]}>C</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'MOVE_STICK',
            <ConcentricStick label="MOVE" size={stickSize} deadzone={deadzone} sensitivity={stickSensitivity} />
          )}
          {wrapMovable(
            'C_BOLT',
            <TouchableOpacity
              style={matteBtnStyle('C_BOLT', 44)}
              onPressIn={() => pressDirectIn('C_BOLT', 'shift')}
              onPressOut={() => pressDirectOut('C_BOLT', 'shift')}
              activeOpacity={1}
            >
              <BoltIcon size={18} color={activeIds['C_BOLT'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_HEAL',
            <TouchableOpacity
              style={matteBtnStyle('C_HEAL', 40)}
              onPressIn={() => pressDirectIn('C_HEAL', 'h', true)}
              onPressOut={() => pressDirectOut('C_HEAL', 'h', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_HEAL'] ? '#fff' : palette.padText }]}>H</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_X',
            <TouchableOpacity
              style={matteBtnStyle('C_X', 40)}
              onPressIn={() => pressDirectIn('C_X', 'e', true)}
              onPressOut={() => pressDirectOut('C_X', 'e', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_X'] ? '#fff' : palette.padText }]}>X</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_AIM',
            <TouchableOpacity
              style={matteBtnStyle('C_AIM', 50)}
              onPressIn={() => pressDirectIn('C_AIM', 'mouse_right')}
              onPressOut={() => pressDirectOut('C_AIM', 'mouse_right')}
              activeOpacity={1}
            >
              <CrosshairIcon size={22} color={activeIds['C_AIM'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_RELOAD',
            <TouchableOpacity
              style={matteBtnStyle('C_RELOAD', 40)}
              onPressIn={() => pressDirectIn('C_RELOAD', 'r', true)}
              onPressOut={() => pressDirectOut('C_RELOAD', 'r', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_RELOAD'] ? '#fff' : palette.padText }]}>R</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_FIRE',
            <TouchableOpacity
              style={matteBtnStyle('C_FIRE', 62)}
              onPressIn={() => pressDirectIn('C_FIRE', 'mouse_left')}
              onPressOut={() => pressDirectOut('C_FIRE', 'mouse_left')}
              activeOpacity={1}
            >
              <MissileFireIcon size={26} color={activeIds['C_FIRE'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_B',
            <TouchableOpacity
              style={matteBtnStyle('C_B', 38)}
              onPressIn={() => pressDirectIn('C_B', 'ctrl', true)}
              onPressOut={() => pressDirectOut('C_B', 'ctrl', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['C_B'] ? '#fff' : palette.padText }]}>B</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_WALK',
            <TouchableOpacity
              style={matteBtnStyle('C_WALK', 46)}
              onPressIn={() => pressDirectIn('C_WALK', 'space')}
              onPressOut={() => pressDirectOut('C_WALK', 'space')}
              activeOpacity={1}
            >
              <SprintIcon size={20} color={activeIds['C_WALK'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'C_SPRINT',
            <TouchableOpacity
              style={matteBtnStyle('C_SPRINT', 60)}
              onPressIn={() => pressDirectIn('C_SPRINT', 'shift')}
              onPressOut={() => pressDirectOut('C_SPRINT', 'shift')}
              activeOpacity={1}
            >
              <SprintIcon size={26} color={activeIds['C_SPRINT'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
        </>
      );
    }

    if (preset === 'racing') {
      return (
        <>
          {wrapMovable(
            'LB',
            <TouchableOpacity
              style={matteBtnStyle('LB', 46)}
              onPressIn={() => pressBoundIn('LB', 'bumper')}
              onPressOut={() => pressBoundOut('LB')}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['LB'] ? '#fff' : palette.padText }]}>LB</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_NITRO',
            <TouchableOpacity
              style={matteBtnStyle('R_NITRO', 48)}
              onPressIn={() => pressDirectIn('R_NITRO', 'shift')}
              onPressOut={() => pressDirectOut('R_NITRO', 'shift')}
              activeOpacity={1}
            >
              <BoltIcon size={20} color={activeIds['R_NITRO'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}

          {subPage === 1 ? (
            <>
              {wrapMovable(
                'R_LEFT',
                <TouchableOpacity
                  style={matteBtnStyle('R_LEFT', 64)}
                  onPressIn={() => pressDirectIn('R_LEFT', 'a')}
                  onPressOut={() => pressDirectOut('R_LEFT', 'a')}
                  activeOpacity={1}
                >
                  <Text style={[styles.arrowSteerLabel, { color: activeIds['R_LEFT'] ? '#fff' : palette.padText }]}>◀</Text>
                </TouchableOpacity>
              )}
              {wrapMovable(
                'R_RIGHT',
                <TouchableOpacity
                  style={matteBtnStyle('R_RIGHT', 64)}
                  onPressIn={() => pressDirectIn('R_RIGHT', 'd')}
                  onPressOut={() => pressDirectOut('R_RIGHT', 'd')}
                  activeOpacity={1}
                >
                  <Text style={[styles.arrowSteerLabel, { color: activeIds['R_RIGHT'] ? '#fff' : palette.padText }]}>▶</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            wrapMovable(
              'STEER_STICK',
              <ConcentricStick
                label="STEER"
                size={stickSize}
                deadzone={deadzone}
                sensitivity={stickSensitivity}
                sprintRingEnabled={false}
              />
            )
          )}

          {wrapMovable(
            'R_CAM',
            <TouchableOpacity
              style={matteBtnStyle('R_CAM', 44)}
              onPressIn={() => pressDirectIn('R_CAM', 'c', true)}
              onPressOut={() => pressDirectOut('R_CAM', 'c', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['R_CAM'] ? '#fff' : palette.padText }]}>CAM</Text>
            </TouchableOpacity>
          )}

          {wrapMovable(
            'RB',
            <TouchableOpacity
              style={matteBtnStyle('RB', 46)}
              onPressIn={() => pressBoundIn('RB', 'bumper')}
              onPressOut={() => pressBoundOut('RB')}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['RB'] ? '#fff' : palette.padText }]}>RB</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_HBRAKE',
            <TouchableOpacity
              style={matteBtnStyle('R_HBRAKE', 52)}
              onPressIn={() => pressDirectIn('R_HBRAKE', 'space')}
              onPressOut={() => pressDirectOut('R_HBRAKE', 'space')}
              activeOpacity={1}
            >
              <HandbrakeIcon size={22} color={activeIds['R_HBRAKE'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_GUP',
            <TouchableOpacity
              style={matteBtnStyle('R_GUP', 38)}
              onPressIn={() => pressDirectIn('R_GUP', 'e', true)}
              onPressOut={() => pressDirectOut('R_GUP', 'e', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['R_GUP'] ? '#fff' : palette.padText }]}>▲</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_GDN',
            <TouchableOpacity
              style={matteBtnStyle('R_GDN', 38)}
              onPressIn={() => pressDirectIn('R_GDN', 'q', true)}
              onPressOut={() => pressDirectOut('R_GDN', 'q', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['R_GDN'] ? '#fff' : palette.padText }]}>▼</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_BRAKE',
            <TouchableOpacity
              style={matteBtnStyle('R_BRAKE', 58)}
              onPressIn={() => pressDirectIn('R_BRAKE', 's')}
              onPressOut={() => pressDirectOut('R_BRAKE', 's')}
              activeOpacity={1}
            >
              <BrakePedalIcon size={24} color={activeIds['R_BRAKE'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'R_GAS',
            <TouchableOpacity
              style={matteBtnStyle('R_GAS', 72)}
              onPressIn={() => pressDirectIn('R_GAS', 'w')}
              onPressOut={() => pressDirectOut('R_GAS', 'w')}
              activeOpacity={1}
            >
              <GasPedalIcon size={28} color={activeIds['R_GAS'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
        </>
      );
    }

    // Preset: 'basic' (3 pages)
    const mouseBtnW = Math.max(120, Math.floor((stageSize.width - 28) / 2));

    if (subPage === 1) {
      const barW = Math.min(stageSize.width - 28, 480);
      return (
        <>
          {wrapMovable(
            'B_PREV',
            <TouchableOpacity
              style={matteBtnStyle('B_PREV', 50)}
              onPressIn={() => pressDirectIn('B_PREV', 'left', true)}
              onPressOut={() => pressDirectOut('B_PREV', 'left', true)}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['B_PREV'] ? '#fff' : palette.padText }]}>◀</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'B_NEXT',
            <TouchableOpacity
              style={matteBtnStyle('B_NEXT', 50)}
              onPressIn={() => pressDirectIn('B_NEXT', 'right', true)}
              onPressOut={() => pressDirectOut('B_NEXT', 'right', true)}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['B_NEXT'] ? '#fff' : palette.padText }]}>▶</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'H_SCROLL',
            <View
              style={[
                styles.horizontalScrollBar,
                { width: barW, backgroundColor: palette.padBg, borderColor: palette.padBorder },
              ]}
              {...horizontalScrollPan.panHandlers}
            >
              <Text style={[styles.scrollHintText, { color: palette.mutedText }]}>
                ◀  HORIZONTAL SCROLL / SCRUB  ▶
              </Text>
            </View>
          )}
          {wrapMovable(
            'B_VOLDN',
            <TouchableOpacity
              style={matteBtnStyle('B_VOLDN', 46)}
              onPressIn={() => pressDirectIn('B_VOLDN', 'down', true)}
              onPressOut={() => pressDirectOut('B_VOLDN', 'down', true)}
              activeOpacity={1}
            >
              <VolumeIcon size={20} up={false} color={activeIds['B_VOLDN'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'B_F',
            <TouchableOpacity
              style={matteBtnStyle('B_F', 42)}
              onPressIn={() => pressDirectIn('B_F', 'f', true)}
              onPressOut={() => pressDirectOut('B_F', 'f', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['B_F'] ? '#fff' : palette.padText }]}>F</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'B_KBD',
            <TouchableOpacity
              style={matteBtnStyle('B_KBD', 48)}
              onPress={() => setIsQuickTextOpen(true)}
              activeOpacity={0.85}
            >
              <KeyboardMiniIcon size={20} color={palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'B_V',
            <TouchableOpacity
              style={matteBtnStyle('B_V', 42)}
              onPressIn={() => pressDirectIn('B_V', 'v', true)}
              onPressOut={() => pressDirectOut('B_V', 'v', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['B_V'] ? '#fff' : palette.padText }]}>V</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'B_VOLUP',
            <TouchableOpacity
              style={matteBtnStyle('B_VOLUP', 46)}
              onPressIn={() => pressDirectIn('B_VOLUP', 'up', true)}
              onPressOut={() => pressDirectOut('B_VOLUP', 'up', true)}
              activeOpacity={1}
            >
              <VolumeIcon size={20} up={true} color={activeIds['B_VOLUP'] ? '#fff' : palette.padText} />
            </TouchableOpacity>
          )}
        </>
      );
    }

    if (subPage === 2) {
      return (
        <>
          {wrapMovable(
            'BM_P',
            <TouchableOpacity
              style={matteBtnStyle('BM_P', 40)}
              onPressIn={() => pressDirectIn('BM_P', 'p', true)}
              onPressOut={() => pressDirectOut('BM_P', 'p', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['BM_P'] ? '#fff' : palette.padText }]}>P</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'BM_L',
            <TouchableOpacity
              style={matteBtnStyle('BM_L', 40)}
              onPressIn={() => pressDirectIn('BM_L', 'l', true)}
              onPressOut={() => pressDirectOut('BM_L', 'l', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['BM_L'] ? '#fff' : palette.padText }]}>L</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'BM_LEFT',
            <TouchableOpacity
              style={matteBtnStyle('BM_LEFT', 54)}
              onPressIn={() => pressDirectIn('BM_LEFT', 'left', true)}
              onPressOut={() => pressDirectOut('BM_LEFT', 'left', true)}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['BM_LEFT'] ? '#fff' : palette.padText }]}>◀</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'BM_KBD',
            <TouchableOpacity
              style={matteBtnStyle('BM_KBD', 44)}
              onPress={() => setIsQuickTextOpen(true)}
              activeOpacity={0.85}
            >
              <KeyboardMiniIcon size={18} color={palette.padText} />
            </TouchableOpacity>
          )}
          {wrapMovable(
            'V_SCROLL',
            <View
              style={[styles.verticalScrollPill, { backgroundColor: palette.padBg, borderColor: palette.padBorder }]}
              {...verticalScrollPan.panHandlers}
            >
              <Text style={[styles.scrollPillText, { color: palette.mutedText }]}>↕</Text>
            </View>
          )}
          {wrapMovable(
            'BM_RIGHT',
            <TouchableOpacity
              style={matteBtnStyle('BM_RIGHT', 54)}
              onPressIn={() => pressDirectIn('BM_RIGHT', 'right', true)}
              onPressOut={() => pressDirectOut('BM_RIGHT', 'right', true)}
              activeOpacity={1}
            >
              <Text style={[styles.matteLabel, { color: activeIds['BM_RIGHT'] ? '#fff' : palette.padText }]}>▶</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'BM_E',
            <TouchableOpacity
              style={matteBtnStyle('BM_E', 38)}
              onPressIn={() => pressDirectIn('BM_E', 'e', true)}
              onPressOut={() => pressDirectOut('BM_E', 'e', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['BM_E'] ? '#fff' : palette.padText }]}>E</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'BM_M',
            <TouchableOpacity
              style={matteBtnStyle('BM_M', 38)}
              onPressIn={() => pressDirectIn('BM_M', 'm', true)}
              onPressOut={() => pressDirectOut('BM_M', 'm', true)}
              activeOpacity={1}
            >
              <Text style={[styles.smallLabel, { color: activeIds['BM_M'] ? '#fff' : palette.padText }]}>M</Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'M_LEFT',
            <TouchableOpacity
              style={[
                styles.mouseWideBtn,
                {
                  width: mouseBtnW,
                  backgroundColor: activeIds['M_LEFT'] ? palette.padActiveBg : palette.padBg,
                  borderColor: palette.padBorder,
                },
              ]}
              onPressIn={() => pressDirectIn('M_LEFT', 'mouse_left')}
              onPressOut={() => pressDirectOut('M_LEFT', 'mouse_left')}
              activeOpacity={1}
            >
              <Text style={[styles.mouseBtnText, { color: activeIds['M_LEFT'] ? '#fff' : palette.padText }]}>
                Mouse-Left
              </Text>
            </TouchableOpacity>
          )}
          {wrapMovable(
            'M_RIGHT',
            <TouchableOpacity
              style={[
                styles.mouseWideBtn,
                {
                  width: mouseBtnW,
                  backgroundColor: activeIds['M_RIGHT'] ? palette.padActiveBg : palette.padBg,
                  borderColor: palette.padBorder,
                },
              ]}
              onPressIn={() => pressDirectIn('M_RIGHT', 'mouse_right')}
              onPressOut={() => pressDirectOut('M_RIGHT', 'mouse_right')}
              activeOpacity={1}
            >
              <Text style={[styles.mouseBtnText, { color: activeIds['M_RIGHT'] ? '#fff' : palette.padText }]}>
                Mouse-Right
              </Text>
            </TouchableOpacity>
          )}
        </>
      );
    }

    // Basic Page 0
    return (
      <>
        {wrapMovable(
          'B_KBD',
          <TouchableOpacity
            style={matteBtnStyle('B_KBD', 46)}
            onPress={() => setIsQuickTextOpen(true)}
            activeOpacity={0.85}
          >
            <KeyboardMiniIcon size={20} color={palette.padText} />
          </TouchableOpacity>
        )}
        {wrapMovable(
          'V_SCROLL',
          <View
            style={[styles.verticalScrollPill, { backgroundColor: palette.padBg, borderColor: palette.padBorder }]}
            {...verticalScrollPan.panHandlers}
          >
            <Text style={[styles.scrollPillText, { color: palette.mutedText }]}>↕</Text>
          </View>
        )}
        {wrapMovable(
          'LCTRL',
          <TouchableOpacity
            style={matteBtnStyle('LCTRL', 44)}
            onPressIn={() => pressDirectIn('LCTRL', 'ctrl')}
            onPressOut={() => pressDirectOut('LCTRL', 'ctrl')}
            activeOpacity={1}
          >
            <Text style={[styles.microLabel, { color: activeIds['LCTRL'] ? '#fff' : palette.padText }]}>LCTRL</Text>
          </TouchableOpacity>
        )}
        {wrapMovable(
          'LALT',
          <TouchableOpacity
            style={matteBtnStyle('LALT', 44)}
            onPressIn={() => pressDirectIn('LALT', 'alt')}
            onPressOut={() => pressDirectOut('LALT', 'alt')}
            activeOpacity={1}
          >
            <Text style={[styles.microLabel, { color: activeIds['LALT'] ? '#fff' : palette.padText }]}>LALT</Text>
          </TouchableOpacity>
        )}
        {wrapMovable(
          'M_LEFT',
          <TouchableOpacity
            style={[
              styles.mouseWideBtn,
              {
                width: mouseBtnW,
                backgroundColor: activeIds['M_LEFT'] ? palette.padActiveBg : palette.padBg,
                borderColor: palette.padBorder,
              },
            ]}
            onPressIn={() => pressDirectIn('M_LEFT', 'mouse_left')}
            onPressOut={() => pressDirectOut('M_LEFT', 'mouse_left')}
            activeOpacity={1}
          >
            <Text style={[styles.mouseBtnText, { color: activeIds['M_LEFT'] ? '#fff' : palette.padText }]}>
              Mouse-Left
            </Text>
          </TouchableOpacity>
        )}
        {wrapMovable(
          'M_RIGHT',
          <TouchableOpacity
            style={[
              styles.mouseWideBtn,
              {
                width: mouseBtnW,
                backgroundColor: activeIds['M_RIGHT'] ? palette.padActiveBg : palette.padBg,
                borderColor: palette.padBorder,
              },
            ]}
            onPressIn={() => pressDirectIn('M_RIGHT', 'mouse_right')}
            onPressOut={() => pressDirectOut('M_RIGHT', 'mouse_right')}
            activeOpacity={1}
          >
            <Text style={[styles.mouseBtnText, { color: activeIds['M_RIGHT'] ? '#fff' : palette.padText }]}>
              Mouse-Right
            </Text>
          </TouchableOpacity>
        )}
      </>
    );
  };

  const currentMeta = BUILTIN_PRESETS.find((p) => p.id === preset) || BUILTIN_PRESETS[0];

  const renderPresetIcon = (id: GamepadPreset, color: string) => {
    switch (id) {
      case 'xbox':
        return <XboxControllerIcon size={28} color={color} />;
      case 'combat':
        return <CrosshairIcon size={26} color={color} />;
      case 'racing':
        return <SteeringWheelIcon size={28} color={color} />;
      case 'basic':
        return <MouseBasicIcon size={26} color={color} />;
    }
  };

  const handleStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 50 && height > 50) {
      setStageSize((prev) =>
        Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2
          ? prev
          : { width, height }
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.canvasBg }, isFullscreen && styles.containerFullscreen]}>
      {/* Unobstructed Background Ambient Touchpad Layer */}
      <View style={StyleSheet.absoluteFill} {...ambientPanResponder.panHandlers} />

      {/* Constant-height Top Bar (keeps stage height identical in Play & Edit modes) */}
      <View style={[styles.topBar, { justifyContent: 'center' }]} pointerEvents="box-none">
        {!editMode ? (
          <View
            style={[
              styles.centerControlPill,
              { backgroundColor: palette.pillBg, borderColor: palette.padBorder },
            ]}
          >
            {Array.from({ length: currentMeta.pages }).map((_, idx) => {
              const active = subPage === idx;
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => selectSubPage(idx)}
                  hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                  style={[
                    styles.pageDot,
                    {
                      backgroundColor: active ? palette.padText : 'transparent',
                      borderColor: palette.padText,
                    },
                  ]}
                />
              );
            })}
            <View
              style={[
                styles.signalRing,
                { borderColor: connStatus === 'connected' ? '#22c55e' : palette.mutedText },
              ]}
            >
              <View
                style={[
                  styles.signalCore,
                  { backgroundColor: connStatus === 'connected' ? '#22c55e' : palette.mutedText },
                ]}
              />
            </View>
            <View style={[styles.pillDivider, { backgroundColor: palette.padBorder }]} />
            <TouchableOpacity
              onPress={() => {
                setIsDashboardOpen(true);
                hapticsService.light();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.75}
            >
              <Text style={[styles.topPillText, { color: palette.padText }]}>⚙</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.topBarSpacer} />
        )}
      </View>

      {/* Main Freeform Stage (never shrinks during Edit Mode) */}
      <View style={styles.stage} pointerEvents="box-none" onLayout={handleStageLayout}>
        {renderControls()}
      </View>

      {/* Single Compact Floating Edit & Resize HUD (non-intrusive, top-center or bottom-center) */}
      {editMode && (
        <View
          style={[
            styles.floatingEditHud,
            editHudAtBottom ? { bottom: 10 } : { top: 6 },
            {
              backgroundColor: isDark ? 'rgba(18, 18, 21, 0.94)' : 'rgba(255, 255, 255, 0.95)',
              borderColor: palette.padBorder,
            },
          ]}
        >
          <View style={styles.floatingHudTop}>
            <Text style={[styles.editBannerText, { color: palette.padText }]} numberOfLines={1}>
              {selectedControlId
                ? `${selectedControlId} · ${Math.round((activeLayout[selectedControlId]?.scale ?? 1) * 100)}%`
                : 'Tap any control to resize · Drag to move'}
            </Text>

            <View style={styles.topBarRight}>
              <TouchableOpacity
                style={[styles.hudIconPill, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                onPress={() => {
                  hapticsService.light();
                  setEditHudAtBottom((v) => !v);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.topPillText, { color: palette.padText }]}>
                  {editHudAtBottom ? '↑' : '↓'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.topPill, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                onPress={resetCurrentLayout}
                activeOpacity={0.8}
              >
                <Text style={[styles.topPillText, { color: palette.padText }]}>Reset</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.topPill,
                  {
                    backgroundColor: isDark ? '#ffffff' : '#18181b',
                    borderColor: isDark ? '#ffffff' : '#18181b',
                  },
                ]}
                onPress={saveEditLayout}
                activeOpacity={0.85}
              >
                <Text style={[styles.topPillText, { color: isDark ? '#111114' : '#ffffff' }]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>

          {selectedControlId && (
            (() => {
              const curScale = activeLayout[selectedControlId]?.scale ?? 1;
              const ratio = Math.max(0, Math.min(1, (curScale - 0.65) / (1.5 - 0.65)));
              const strongInk = isDark ? '#ffffff' : '#18181b';
              return (
                <View style={styles.floatingHudResizeRow}>
                  <TouchableOpacity
                    style={[styles.resizeStepBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                    onPress={() => {
                      hapticsService.light();
                      handleControlScaleChange(selectedControlId, curScale - 0.05);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.resizeStepText, { color: palette.padText }]}>−</Text>
                  </TouchableOpacity>

                  <View
                    ref={resizeTrackViewRef}
                    style={[styles.resizeSliderTrack, { backgroundColor: palette.tileBg }]}
                    onLayout={(e) => {
                      const w = e.nativeEvent.layout.width;
                      if (w > 0) resizeTrackRef.current = { ...resizeTrackRef.current, width: w };
                    }}
                    {...resizeSliderPanResponder.panHandlers}
                  >
                    <View
                      style={[
                        styles.resizeSliderFill,
                        { width: `${Math.round(ratio * 100)}%`, backgroundColor: strongInk },
                      ]}
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.resizeStepBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                    onPress={() => {
                      hapticsService.light();
                      handleControlScaleChange(selectedControlId, curScale + 0.05);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.resizeStepText, { color: palette.padText }]}>+</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.resizeResetBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                    onPress={() => {
                      hapticsService.light();
                      handleControlScaleChange(selectedControlId, 1);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.resizeResetText, { color: palette.padText }]}>100%</Text>
                  </TouchableOpacity>
                </View>
              );
            })()
          )}
        </View>
      )}

      {/* ================= DASHBOARD PRESET MODAL ================= */}
      <Modal
        visible={isDashboardOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDashboardOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsDashboardOpen(false)}
        >
          <TouchableOpacity
            style={[
              styles.dashboardCard,
              {
                backgroundColor: isDark ? '#121215' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.12)',
              },
            ]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: palette.padText }]}>Gamepad Settings</Text>
                <Text style={[styles.modalSubtitle, { color: palette.mutedText }]}>
                  Layout, tuning &amp; controller preferences
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                onPress={() => setIsDashboardOpen(false)}
                activeOpacity={0.75}
              >
                <Text style={[styles.modalClose, { color: palette.padText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: isLandscape ? 235 : 440 }} showsVerticalScrollIndicator={false}>
              <Text style={[styles.sectionLabel, { color: palette.mutedText }]}>LAYOUT PRESET</Text>
              <View style={styles.builtInGrid}>
                {BUILTIN_PRESETS.map((item) => {
                  const selected = preset === item.id;
                  const activeBg = isDark ? '#ffffff' : '#18181b';
                  const activeFg = isDark ? '#111114' : '#ffffff';
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.builtInTile,
                        {
                          backgroundColor: selected ? activeBg : palette.tileBg,
                          borderColor: selected ? activeBg : palette.padBorder,
                        },
                      ]}
                      onPress={() => selectPreset(item.id)}
                      activeOpacity={0.8}
                    >
                      {renderPresetIcon(item.id, selected ? activeFg : palette.padText)}
                      <Text
                        style={[
                          styles.builtInTitle,
                          { color: selected ? activeFg : palette.padText },
                        ]}
                      >
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.sectionLabel, { color: palette.mutedText, marginTop: 16 }]}>
                CUSTOMIZE
              </Text>
              <View style={styles.settingsGroup}>
                <TouchableOpacity
                  style={[styles.settingsRowBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                  onPress={() => {
                    setIsDashboardOpen(false);
                    enterEditMode();
                  }}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.settingsRowLabel, { color: palette.padText }]}>Move &amp; Resize Buttons</Text>
                  <Text style={[styles.settingsRowMeta, { color: palette.mutedText }]}>Edit Layout ›</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.settingsRowBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                  onPress={() => {
                    setIsDashboardOpen(false);
                    setIsTuningOpen(true);
                  }}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.settingsRowLabel, { color: palette.padText }]}>Stick &amp; Aim Tuning</Text>
                  <Text style={[styles.settingsRowMeta, { color: palette.mutedText }]}>Deadzone · Speed ›</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.settingsRowBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                  onPress={() => {
                    setIsDashboardOpen(false);
                    setProfileStatusMsg(null);
                    setIsProfileModalOpen(true);
                  }}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.settingsRowLabel, { color: palette.padText }]}>Saved Layout Profiles</Text>
                  <Text style={[styles.settingsRowMeta, { color: palette.mutedText }]}>{customProfiles.length} Saved ›</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.sectionLabel, { color: palette.mutedText, marginTop: 16 }]}>
                INPUT &amp; DISPLAY
              </Text>
              <View style={styles.settingsGroup}>
                <TouchableOpacity
                  style={[styles.settingsRowBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                  onPress={() => {
                    const next = !xinputMode;
                    socketService.gamepadReleaseAll();
                    socketService.xinputReleaseAll();
                    setXinputMode(next);
                    AsyncStorage.setItem(GAMEPAD_XINPUT_MODE_KEY, String(next)).catch(() => {});
                    hapticsService.medium();
                  }}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.settingsRowLabel, { color: palette.padText }]}>Controller Protocol</Text>
                  <View
                    style={[
                      styles.settingsStatusPill,
                      {
                        backgroundColor: xinputMode
                          ? isDark ? '#ffffff' : '#18181b'
                          : palette.modalBg,
                        borderColor: palette.padBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.settingsStatusText,
                        {
                          color: xinputMode
                            ? isDark ? '#111114' : '#ffffff'
                            : palette.padText,
                        },
                      ]}
                    >
                      {xinputMode ? 'XInput (Xbox 360)' : 'Keyboard / Mouse'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.settingsGridRow}>
                  <TouchableOpacity
                    style={[styles.settingsGridBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                    onPress={toggleOrientation}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.settingsGridLabel, { color: palette.mutedText }]}>ORIENTATION</Text>
                    <Text style={[styles.settingsGridValue, { color: palette.padText }]}>
                      {isLandscape ? 'Landscape' : 'Portrait'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.settingsGridBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                    onPress={() => {
                      const next = ((labelMode + 1) % 3) as 0 | 1 | 2;
                      setLabelMode(next);
                      hapticsService.light();
                    }}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.settingsGridLabel, { color: palette.mutedText }]}>LABELS</Text>
                    <Text style={[styles.settingsGridValue, { color: palette.padText }]}>
                      {labelMode === 0 ? 'Buttons' : labelMode === 1 ? 'Actions' : 'Keys'}
                    </Text>
                  </TouchableOpacity>

                  {onToggleFullscreen && (
                    <TouchableOpacity
                      style={[styles.settingsGridBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                      onPress={onToggleFullscreen}
                      activeOpacity={0.78}
                    >
                      <Text style={[styles.settingsGridLabel, { color: palette.mutedText }]}>FULLSCREEN</Text>
                      <Text style={[styles.settingsGridValue, { color: palette.padText }]}>
                        {isFullscreen ? 'On' : 'Off'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {onBackToDashboard && (
                <TouchableOpacity
                  style={[
                    styles.settingsRowBtn,
                    {
                      marginTop: 14,
                      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.08)',
                      borderColor: 'rgba(239, 68, 68, 0.30)',
                      justifyContent: 'center',
                    },
                  ]}
                  onPress={() => {
                    setIsDashboardOpen(false);
                    hapticsService.light();
                    onBackToDashboard();
                  }}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.settingsRowLabel, { color: '#ef4444' }]}>Back to Control Hub</Text>
                </TouchableOpacity>
              )}

              <Text style={[styles.tipText, { color: palette.mutedText }]}>
                Long-press any button (A/B/X/Y, LB/RB, LT/RT, LS/RS) during play to rebind its PC key.
              </Text>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ================= TUNING MODAL ================= */}
      <Modal
        visible={isTuningOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsTuningOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsTuningOpen(false)}
        >
          <TouchableOpacity
            style={[styles.dashboardCard, { backgroundColor: palette.modalBg, borderColor: palette.padBorder }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.padText }]}>Controller Tuning</Text>
              <TouchableOpacity onPress={() => setIsTuningOpen(false)}>
                <Text style={[styles.modalClose, { color: palette.mutedText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.sliderBlock}>
              <View style={styles.sliderLabelRow}>
                <Text style={[styles.sliderLabel, { color: palette.padText }]}>Stick Deadzone</Text>
                <Text style={[styles.sliderVal, { color: accent.primary }]}>{Math.round(deadzone * 100)}%</Text>
              </View>
              <View
                ref={deadzoneTrackRef}
                onLayout={() => {
                  deadzoneTrackRef.current?.measure((_x, _y, width, _h, pageX) => {
                    deadzoneWidthRef.current = width;
                    deadzonePageXRef.current = pageX;
                  });
                }}
                style={[styles.sliderTrack, { backgroundColor: palette.tileBg }]}
                {...deadzonePan.panHandlers}
              >
                <View
                  style={[
                    styles.sliderFill,
                    { width: `${((deadzone - 0.05) / 0.25) * 100}%`, backgroundColor: accent.primary },
                  ]}
                />
              </View>
            </View>

            <View style={styles.sliderBlock}>
              <View style={styles.sliderLabelRow}>
                <Text style={[styles.sliderLabel, { color: palette.padText }]}>Right Stick Aim Speed</Text>
                <Text style={[styles.sliderVal, { color: accent.primary }]}>{stickSensitivity.toFixed(1)}×</Text>
              </View>
              <View
                ref={sensTrackRef}
                onLayout={() => {
                  sensTrackRef.current?.measure((_x, _y, width, _h, pageX) => {
                    sensWidthRef.current = width;
                    sensPageXRef.current = pageX;
                  });
                }}
                style={[styles.sliderTrack, { backgroundColor: palette.tileBg }]}
                {...sensPan.panHandlers}
              >
                <View
                  style={[
                    styles.sliderFill,
                    { width: `${((stickSensitivity - 0.5) / 2.0) * 100}%`, backgroundColor: accent.primary },
                  ]}
                />
              </View>
            </View>

            <View style={styles.sliderBlock}>
              <View style={styles.sliderLabelRow}>
                <Text style={[styles.sliderLabel, { color: palette.padText }]}>Ambient Canvas Touchpad</Text>
                <TouchableOpacity
                  style={[
                    styles.togglePill,
                    { backgroundColor: ambientMouseEnabled ? accent.primary : palette.tileBg },
                  ]}
                  onPress={() => {
                    const next = !ambientMouseEnabled;
                    setAmbientMouseEnabled(next);
                    AsyncStorage.setItem(GAMEPAD_AMB_MOUSE_ENABLED_KEY, String(next)).catch(() => {});
                    hapticsService.light();
                  }}
                >
                  <Text style={{ color: ambientMouseEnabled ? '#fff' : palette.mutedText, fontSize: 11, fontWeight: '700' }}>
                    {ambientMouseEnabled ? 'ON' : 'OFF'}
                  </Text>
                </TouchableOpacity>
              </View>

              {ambientMouseEnabled && (
                <>
                  <View style={[styles.sliderLabelRow, { marginTop: 8 }]}>
                    <Text style={[styles.sliderLabel, { color: palette.mutedText, fontSize: 11 }]}>
                      Touchpad Speed
                    </Text>
                    <Text style={[styles.sliderVal, { color: accent.primary }]}>
                      {ambientMouseSpeed.toFixed(1)}×
                    </Text>
                  </View>
                  <View
                    ref={ambSpeedTrackRef}
                    onLayout={() => {
                      ambSpeedTrackRef.current?.measure((_x, _y, width, _h, pageX) => {
                        ambSpeedWidthRef.current = width;
                        ambSpeedPageXRef.current = pageX;
                      });
                    }}
                    style={[styles.sliderTrack, { backgroundColor: palette.tileBg }]}
                    {...ambSpeedPan.panHandlers}
                  >
                    <View
                      style={[
                        styles.sliderFill,
                        { width: `${((ambientMouseSpeed - 0.5) / 2.5) * 100}%`, backgroundColor: accent.primary },
                      ]}
                    />
                  </View>
                </>
              )}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ================= QUICK TEXT INPUT MODAL ================= */}
      <Modal
        visible={isQuickTextOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsQuickTextOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsQuickTextOpen(false)}
        >
          <TouchableOpacity
            style={[styles.dashboardCard, { backgroundColor: palette.modalBg, borderColor: palette.padBorder }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.padText }]}>Quick Type to Host</Text>
              <TouchableOpacity onPress={() => setIsQuickTextOpen(false)}>
                <Text style={[styles.modalClose, { color: palette.mutedText }]}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[
                styles.quickInput,
                { color: palette.padText, backgroundColor: palette.tileBg, borderColor: palette.padBorder },
              ]}
              placeholder="Type text and press Send..."
              placeholderTextColor={palette.mutedText}
              value={quickText}
              onChangeText={setQuickText}
              autoFocus
              returnKeyType="send"
              onSubmitEditing={() => {
                if (quickText.trim()) {
                  socketService.text(quickText);
                  setQuickText('');
                }
                setIsQuickTextOpen(false);
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.quickActionBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                onPress={() => {
                  socketService.key('enter', 'tap');
                  hapticsService.light();
                }}
              >
                <Text style={[styles.quickActionText, { color: palette.padText }]}>Send Enter ↵</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickActionBtn, { backgroundColor: accent.primary, borderColor: accent.primary }]}
                onPress={() => {
                  if (quickText.trim()) {
                    socketService.text(quickText);
                    setQuickText('');
                  }
                  setIsQuickTextOpen(false);
                }}
              >
                <Text style={[styles.quickActionText, { color: '#fff' }]}>Send Text</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ================= CUSTOM PROFILES MODAL ================= */}
      <Modal
        visible={isProfileModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsProfileModalOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsProfileModalOpen(false)}
        >
          <TouchableOpacity
            style={[styles.dashboardCard, { backgroundColor: palette.modalBg, borderColor: palette.padBorder }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.padText }]}>Custom Profiles</Text>
              <TouchableOpacity onPress={() => setIsProfileModalOpen(false)}>
                <Text style={[styles.modalClose, { color: palette.mutedText }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: isLandscape ? 230 : 420 }} showsVerticalScrollIndicator={false}>
              <Text style={[styles.sectionLabel, { color: palette.mutedText }]}>Save Current Layout</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput
                  style={[
                    styles.quickInput,
                    { flex: 1, color: palette.padText, backgroundColor: palette.tileBg, borderColor: palette.padBorder },
                  ]}
                  placeholder="Profile name (e.g. GTA V)"
                  placeholderTextColor={palette.mutedText}
                  value={newProfileName}
                  onChangeText={setNewProfileName}
                />
                <TouchableOpacity
                  style={[styles.quickActionBtn, { flex: 0, backgroundColor: accent.primary, borderColor: accent.primary }]}
                  onPress={saveCurrentAsProfile}
                >
                  <Text style={[styles.quickActionText, { color: '#fff' }]}>Save</Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.quickActionRow, { marginBottom: 12 }]}>
                <TouchableOpacity
                  style={[styles.quickActionBtn, { backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                  onPress={exportCurrentProfile}
                >
                  <Text style={[styles.quickActionText, { color: palette.padText }]}>📤 Export JSON</Text>
                </TouchableOpacity>
              </View>

              {customProfiles.length > 0 && (
                <>
                  <Text style={[styles.sectionLabel, { color: palette.mutedText }]}>Saved Profiles</Text>
                  <View style={{ gap: 8, marginBottom: 12 }}>
                    {customProfiles.map((prof) => (
                      <View
                        key={prof.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: palette.tileBg,
                          borderColor: palette.padBorder,
                          borderWidth: 1,
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                        }}
                      >
                        <TouchableOpacity style={{ flex: 1 }} onPress={() => applyProfile(prof)}>
                          <Text style={{ color: palette.padText, fontWeight: '700', fontSize: 13 }}>
                            {prof.name}
                          </Text>
                          <Text style={{ color: palette.mutedText, fontSize: 10.5 }}>
                            {prof.preset.toUpperCase()} • Page {prof.subPage + 1}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => deleteProfile(prof.id)} style={{ padding: 6 }}>
                          <Text style={{ color: '#ef4444', fontWeight: '800', fontSize: 13 }}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              )}

              <Text style={[styles.sectionLabel, { color: palette.mutedText }]}>Import Profile JSON</Text>
              <TextInput
                style={[
                  styles.quickInput,
                  { color: palette.padText, backgroundColor: palette.tileBg, borderColor: palette.padBorder, minHeight: 56 },
                ]}
                placeholder="Paste exported profile JSON here..."
                placeholderTextColor={palette.mutedText}
                value={importJsonText}
                onChangeText={setImportJsonText}
                multiline
              />
              <TouchableOpacity
                style={[styles.quickActionBtn, { marginTop: 8, backgroundColor: palette.tileBg, borderColor: palette.padBorder }]}
                onPress={importProfileFromJson}
              >
                <Text style={[styles.quickActionText, { color: accent.primary }]}>📥 Import &amp; Apply</Text>
              </TouchableOpacity>

              {profileStatusMsg && (
                <Text style={[styles.tipText, { color: accent.primary, fontWeight: '700' }]}>
                  {profileStatusMsg}
                </Text>
              )}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <RebindModal
        visible={rebindModalVisible}
        binding={rebindTarget}
        onClose={() => setRebindModalVisible(false)}
        onSave={saveBinding}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
  },
  containerFullscreen: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 30,
    marginBottom: 4,
  },
  topBarSpacer: {
    height: 26,
  },
  floatingEditHud: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 410,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    zIndex: 60,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  floatingHudTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  floatingHudResizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hudIconPill: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBannerText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  topPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pageDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  centerControlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillDivider: {
    width: 1,
    height: 14,
  },
  pageDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  signalRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signalCore: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  stage: {
    flex: 1,
    position: 'relative',
  },
  linkCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkStatusPill: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  linkStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  matteCircle: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
  },
  matteLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  smallLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  microLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  arrowSteerLabel: {
    fontSize: 22,
    fontWeight: '800',
  },
  horizontalScrollBar: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollHintText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  verticalScrollPill: {
    width: 34,
    height: 82,
    borderRadius: 17,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollPillText: {
    fontSize: 16,
    fontWeight: '800',
  },
  mouseWideBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mouseBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dashboardCard: {
    width: '100%',
    maxWidth: 430,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalClose: {
    fontSize: 14,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  builtInGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  builtInTile: {
    flex: 1,
    height: 76,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    padding: 6,
  },
  builtInTitle: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  settingsGroup: {
    gap: 8,
  },
  settingsRowBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsRowLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  settingsRowMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  settingsStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  settingsStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  settingsGridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  settingsGridBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  settingsGridLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  settingsGridValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  resizeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 4,
    zIndex: 30,
  },
  resizeIdBadge: {
    minWidth: 68,
  },
  resizeIdText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  resizePctText: {
    fontSize: 10,
    fontWeight: '600',
  },
  resizeStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resizeStepText: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
  },
  resizeSliderTrack: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  resizeSliderFill: {
    height: '100%',
    borderRadius: 5,
  },
  resizeResetBtn: {
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resizeResetText: {
    fontSize: 11,
    fontWeight: '700',
  },
  resizeHintText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 4,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickActionBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tipText: {
    fontSize: 11,
    marginTop: 12,
    lineHeight: 16,
  },
  sliderBlock: {
    marginBottom: 14,
  },
  sliderLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sliderLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  sliderVal: {
    fontSize: 12,
    fontWeight: '800',
  },
  sliderTrack: {
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
    borderRadius: 6,
  },
  togglePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  quickInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
});
