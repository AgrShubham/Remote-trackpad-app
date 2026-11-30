import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';

type CategoryFilter = 'all' | 'windows' | 'editing' | 'browser' | 'media';

interface MacroShortcut {
  id: string;
  category: 'windows' | 'editing' | 'browser' | 'media';
  title: string;
  description: string;
  keys: string[];
  actionType: 'shortcut' | 'key';
  isDanger?: boolean;
}

const KEY_DISPLAY_MAP: Record<string, string> = {
  ctrl: 'Ctrl',
  shift: 'Shift',
  alt: 'Alt',
  win: 'Win',
  esc: 'Esc',
  tab: 'Tab',
  left: '←',
  right: '→',
  media_volume_mute: 'Mute',
  media_play_pause: 'Play/Pause',
};

const formatKeyLabel = (raw: string) =>
  KEY_DISPLAY_MAP[raw.toLowerCase()] || raw.toUpperCase();

const MACRO_LIST: MacroShortcut[] = [
  // Windows & Navigation
  {
    id: 'alt_tab',
    category: 'windows',
    title: 'Switch App',
    description: 'Cycle open windows (Task Switcher)',
    keys: ['alt', 'tab'],
    actionType: 'shortcut',
  },
  {
    id: 'win_d',
    category: 'windows',
    title: 'Show Desktop',
    description: 'Minimize or restore all windows',
    keys: ['win', 'd'],
    actionType: 'shortcut',
  },
  {
    id: 'win_l',
    category: 'windows',
    title: 'Lock PC',
    description: 'Instantly lock workstation screen',
    keys: ['win', 'l'],
    actionType: 'shortcut',
    isDanger: true,
  },
  {
    id: 'win_e',
    category: 'windows',
    title: 'File Explorer',
    description: 'Open file manager window',
    keys: ['win', 'e'],
    actionType: 'shortcut',
  },
  {
    id: 'win_r',
    category: 'windows',
    title: 'Run Dialog',
    description: 'Open Windows Run prompt',
    keys: ['win', 'r'],
    actionType: 'shortcut',
  },
  {
    id: 'task_mgr',
    category: 'windows',
    title: 'Task Manager',
    description: 'Open Windows Task Manager',
    keys: ['ctrl', 'shift', 'esc'],
    actionType: 'shortcut',
    isDanger: true,
  },
  {
    id: 'snap_left',
    category: 'windows',
    title: 'Snap Left',
    description: 'Snap active window to left half',
    keys: ['win', 'left'],
    actionType: 'shortcut',
  },
  {
    id: 'snap_right',
    category: 'windows',
    title: 'Snap Right',
    description: 'Snap active window to right half',
    keys: ['win', 'right'],
    actionType: 'shortcut',
  },
  {
    id: 'alt_f4',
    category: 'windows',
    title: 'Close Window',
    description: 'Quit or close active application',
    keys: ['alt', 'f4'],
    actionType: 'shortcut',
    isDanger: true,
  },

  // Document & Text Editing
  {
    id: 'ctrl_c',
    category: 'editing',
    title: 'Copy',
    description: 'Copy selection to clipboard',
    keys: ['ctrl', 'c'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_v',
    category: 'editing',
    title: 'Paste',
    description: 'Paste clipboard contents',
    keys: ['ctrl', 'v'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_x',
    category: 'editing',
    title: 'Cut',
    description: 'Cut selection to clipboard',
    keys: ['ctrl', 'x'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_z',
    category: 'editing',
    title: 'Undo',
    description: 'Undo last edit or change',
    keys: ['ctrl', 'z'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_y',
    category: 'editing',
    title: 'Redo',
    description: 'Redo undone action',
    keys: ['ctrl', 'y'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_a',
    category: 'editing',
    title: 'Select All',
    description: 'Select all text or items in view',
    keys: ['ctrl', 'a'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_s',
    category: 'editing',
    title: 'Save File',
    description: 'Save current document or project',
    keys: ['ctrl', 's'],
    actionType: 'shortcut',
  },
  {
    id: 'ctrl_f',
    category: 'editing',
    title: 'Find',
    description: 'Search document or web page',
    keys: ['ctrl', 'f'],
    actionType: 'shortcut',
  },

  // Web Browser Shortcuts
  {
    id: 'new_tab',
    category: 'browser',
    title: 'New Tab',
    description: 'Open a fresh browser tab',
    keys: ['ctrl', 't'],
    actionType: 'shortcut',
  },
  {
    id: 'close_tab',
    category: 'browser',
    title: 'Close Tab',
    description: 'Close active browser tab',
    keys: ['ctrl', 'w'],
    actionType: 'shortcut',
    isDanger: true,
  },
  {
    id: 'reopen_tab',
    category: 'browser',
    title: 'Reopen Tab',
    description: 'Restore last closed tab',
    keys: ['ctrl', 'shift', 't'],
    actionType: 'shortcut',
  },
  {
    id: 'refresh_page',
    category: 'browser',
    title: 'Reload Page',
    description: 'Refresh current web page',
    keys: ['ctrl', 'r'],
    actionType: 'shortcut',
  },
  {
    id: 'address_bar',
    category: 'browser',
    title: 'Address Bar',
    description: 'Focus URL bar to type website',
    keys: ['ctrl', 'l'],
    actionType: 'shortcut',
  },
  {
    id: 'zoom_in',
    category: 'browser',
    title: 'Zoom In',
    description: 'Increase page zoom scale',
    keys: ['ctrl', '='],
    actionType: 'shortcut',
  },
  {
    id: 'zoom_out',
    category: 'browser',
    title: 'Zoom Out',
    description: 'Decrease page zoom scale',
    keys: ['ctrl', '-'],
    actionType: 'shortcut',
  },

  // Media & Utilities
  {
    id: 'screenshot',
    category: 'media',
    title: 'Screenshot',
    description: 'Windows Snipping tool area capture',
    keys: ['win', 'shift', 's'],
    actionType: 'shortcut',
  },
  {
    id: 'project_display',
    category: 'media',
    title: 'Project Display',
    description: 'Switch monitor mirror / extend modes',
    keys: ['win', 'p'],
    actionType: 'shortcut',
  },
  {
    id: 'media_mute',
    category: 'media',
    title: 'Toggle Mute',
    description: 'Mute / unmute PC system audio',
    keys: ['media_volume_mute'],
    actionType: 'key',
  },
  {
    id: 'media_play',
    category: 'media',
    title: 'Play / Pause',
    description: 'Toggle current media playback',
    keys: ['media_play_pause'],
    actionType: 'key',
  },
];

interface ShortcutsScreenProps {
  onBack?: () => void;
  accentColor?: string;
}

export const ShortcutsScreen: React.FC<ShortcutsScreenProps> = () => {
  const { isDark, tokens } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [lastExecutedId, setLastExecutedId] = useState<string | null>(null);

  // Matte monochromatic palette aligned with HomeScreen, MediaScreen & PresentationScreen
  const mono = {
    bg: isDark ? '#1e1e20' : '#f4f4f5',
    card: isDark ? '#27272a' : '#ffffff',
    elevated: isDark ? '#323236' : '#ececef',
    border: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.09)',
    text: isDark ? '#ececef' : '#18181b',
    subtext: isDark ? '#a1a1aa' : '#52525b',
    muted: isDark ? '#71717a' : '#71717a',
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

  const categories: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'windows', label: 'Windows' },
    { id: 'editing', label: 'Editing' },
    { id: 'browser', label: 'Browser' },
    { id: 'media', label: 'System & Media' },
  ];

  const filteredMacros =
    activeCategory === 'all'
      ? MACRO_LIST
      : MACRO_LIST.filter((m) => m.category === activeCategory);

  const handleExecute = (macro: MacroShortcut) => {
    hapticsService.light();
    setLastExecutedId(macro.id);
    setTimeout(() => setLastExecutedId(null), 400);

    if (macro.actionType === 'shortcut') {
      socketService.shortcut(macro.keys);
    } else {
      socketService.key(macro.keys[0], 'tap');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: mono.bg }]}>
      {/* Category Filter Strip */}
      <View style={[styles.filterRow, { borderBottomColor: mono.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {categories.map((c) => {
            const isSelected = activeCategory === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected ? mono.heroBg : mono.card,
                    borderColor: isSelected ? mono.heroBg : mono.border,
                  },
                ]}
                onPress={() => {
                  hapticsService.light();
                  setActiveCategory(c.id);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: isSelected ? mono.heroFg : mono.subtext },
                  ]}
                >
                  {c.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Macro Grid */}
      <ScrollView contentContainerStyle={styles.gridContent} showsVerticalScrollIndicator={false}>
        <View style={styles.macroGrid}>
          {filteredMacros.map((macro) => {
            const isExecuted = lastExecutedId === macro.id;

            return (
              <TouchableOpacity
                key={macro.id}
                style={[
                  styles.macroCard,
                  {
                    width: isLandscape ? '31.8%' : '48.2%',
                    backgroundColor: mono.card,
                    borderColor: isExecuted ? mono.heroBg : mono.border,
                  },
                  lightShadow,
                ]}
                onPress={() => handleExecute(macro)}
                activeOpacity={0.8}
              >
                {/* Keycap Pills Header */}
                <View style={styles.keycapsRow}>
                  {macro.keys.map((k, idx) => (
                    <React.Fragment key={idx}>
                      <View
                        style={[
                          styles.keycapBadge,
                          {
                            backgroundColor: mono.elevated,
                            borderColor: macro.isDanger ? `${tokens.crimson}40` : mono.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.keycapText,
                            { color: macro.isDanger ? tokens.crimson : mono.text },
                          ]}
                        >
                          {formatKeyLabel(k)}
                        </Text>
                      </View>
                      {idx < macro.keys.length - 1 && (
                        <Text style={[styles.plusSign, { color: mono.muted }]}>+</Text>
                      )}
                    </React.Fragment>
                  ))}
                </View>

                {/* Title & Description */}
                <Text style={[styles.macroTitle, { color: mono.text }]}>{macro.title}</Text>
                <Text style={[styles.macroDescription, { color: mono.subtext }]} numberOfLines={2}>
                  {macro.description}
                </Text>

                <View style={styles.cardFooter}>
                  <Text style={[styles.triggerHint, { color: isExecuted ? tokens.emerald : mono.muted }]}>
                    {isExecuted ? 'Sent ✓' : 'Tap to trigger ↵'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  filterScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  filterPill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  gridContent: {
    padding: 14,
    paddingBottom: 28,
  },
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  macroCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    justifyContent: 'space-between',
    minHeight: 132,
  },
  keycapsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginBottom: 10,
  },
  keycapBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  keycapText: {
    fontSize: 10,
    fontWeight: '700',
  },
  plusSign: {
    fontSize: 10,
    fontWeight: '700',
  },
  macroTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  macroDescription: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 8,
  },
  cardFooter: {
    marginTop: 'auto',
  },
  triggerHint: {
    fontSize: 10,
    fontWeight: '700',
  },
});
