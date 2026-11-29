import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { CyberTokens } from '../theme/cyberTokens';
import { useTheme } from '../theme/ThemeContext';
import { ConnectionStatus, socketService } from '../services/SocketService';
import { hapticsService } from '../services/HapticsService';

export type ControlDeckType =
  | 'touchpad'
  | 'keyboard'
  | 'gamepad'
  | 'media'
  | 'presentation'
  | 'shortcuts';

interface HomeScreenProps {
  connectionStatus: ConnectionStatus;
  serverName: string;
  serverIp: string;
  latency: number;
  onOpenDeck: (deck: ControlDeckType) => void;
  onOpenServerSwitcher: () => void;
  accentColor?: string;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  connectionStatus,
  serverName,
  serverIp,
  latency,
  onOpenDeck,
  onOpenServerSwitcher,
  accentColor: propAccentColor,
}) => {
  const { isDark, tokens, toggleTheme, accent } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const accentColor = propAccentColor || accent.primary;
  const isConnected = connectionStatus === 'connected';
  const isConnecting = connectionStatus === 'connecting';

  // Matte monochromatic surfaces matching Dark & Studio Light modes
  const mono = {
    bg: isDark ? '#1e1e20' : '#f4f4f5',
    card: isDark ? '#27272a' : '#ffffff',
    elevated: isDark ? '#323236' : '#ececef',
    border: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(24, 24, 27, 0.09)',
    text: isDark ? '#ececef' : '#18181b',
    subtext: isDark ? '#a1a1aa' : '#52525b',
    icon: isDark ? '#e4e4e7' : '#27272a',
  };

  const lightShadow = !isDark
    ? {
        shadowColor: '#18181b',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 2,
      }
    : undefined;

  const handleDeckPress = (deck: ControlDeckType) => {
    hapticsService.light();
    onOpenDeck(deck);
  };

  const handleQuickAction = (execute: () => void) => {
    hapticsService.light();
    execute();
  };

  const cardWidth = isLandscape ? '31.8%' : '48%';

  return (
    <View style={[styles.container, { backgroundColor: mono.bg }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={mono.bg}
      />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isLandscape && { paddingHorizontal: 20, paddingBottom: 96 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top App Branding Bar with Instant Theme Switcher */}
        <View style={styles.topBar}>
          <View style={styles.titleRow}>
            <View style={[styles.brandDot, { backgroundColor: accentColor }]} />
            <Text style={[styles.brandTitle, { color: mono.text }]}>Remote Mouse</Text>
            <View style={[styles.proBadge, { borderColor: mono.border, backgroundColor: mono.elevated }]}>
              <Text style={[styles.proBadgeText, { color: mono.subtext }]}>PRO</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.themeToggleBtn,
              { backgroundColor: mono.card, borderColor: mono.border },
            ]}
            onPress={() => {
              hapticsService.light();
              toggleTheme();
            }}
            activeOpacity={0.8}
            focusable={false}
            accessibilityLabel="Switch light and dark theme"
          >
            <Text style={[styles.themeToggleLabel, { color: mono.text }]}>
              {isDark ? '☀ Light' : '☾ Dark'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Hero Connection Card */}
        <TouchableOpacity
          style={[
            styles.heroCard,
            {
              backgroundColor: mono.card,
              borderColor: isConnected ? accentColor : mono.border,
            },
            lightShadow,
            isLandscape && styles.heroCardLandscape,
          ]}
          onPress={() => {
            hapticsService.light();
            onOpenServerSwitcher();
          }}
          activeOpacity={0.85}
        >
          <View style={isLandscape ? { flex: 1, marginRight: 16 } : undefined}>
            <View style={styles.heroHeaderRow}>
              <View style={styles.heroLeftIndicator}>
                <View
                  style={[
                    styles.heroStatusDot,
                    isConnected && { backgroundColor: CyberTokens.statusConnected },
                    isConnecting && { backgroundColor: CyberTokens.statusConnecting },
                    !isConnected && !isConnecting && { backgroundColor: CyberTokens.statusDisconnected },
                  ]}
                />
                <Text style={[styles.heroStatusBadge, { color: mono.subtext }]}>
                  {isConnected
                    ? 'ONLINE • TURBO UDP'
                    : isConnecting
                    ? 'CONNECTING...'
                    : 'DISCONNECTED'}
                </Text>
              </View>

              {isConnected && (
                <View style={[styles.latencyTag, { borderColor: mono.border, backgroundColor: mono.elevated }]}>
                  <Text
                    style={[
                      styles.latencyTagText,
                      { color: latency <= 15 ? CyberTokens.statusConnected : CyberTokens.statusConnecting },
                    ]}
                  >
                    {latency > 0 ? `${latency}ms` : '<1ms'}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.heroBody}>
              <Text style={[styles.heroServerTitle, { color: mono.text }]} numberOfLines={1}>
                {isConnected ? serverName || serverIp || 'Connected Host' : 'No Host Connected'}
              </Text>
              <Text style={[styles.heroServerSubtitle, { color: mono.subtext }]} numberOfLines={1}>
                {isConnected
                  ? `${serverIp || 'Localhost'}:${socketService.getPort()}`
                  : 'Tap to scan Wi-Fi or switch Windows / Android TV host'}
              </Text>
            </View>
          </View>

          <View style={styles.heroFooter}>
            <View style={[styles.heroActionBtn, { backgroundColor: mono.elevated, borderColor: mono.border, borderWidth: 1 }]}>
              <Text style={[styles.heroActionBtnText, { color: mono.text }]}>
                {isConnected ? 'Switch Host ⇄' : 'Scan & Connect'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Section Title: Control Decks */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: mono.text }]}>Control Decks</Text>
          <Text style={[styles.sectionSubtitle, { color: mono.subtext }]}>
            Select a surface to pilot your PC or TV
          </Text>
        </View>

        {/* Adaptive Bento Grid: 2 columns Portrait, 3 columns Landscape */}
        <View style={styles.bentoGrid}>
          {/* 1. Touchpad */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }, lightShadow]}
            onPress={() => handleDeckPress('touchpad')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Rect x="3" y="3" width="18" height="18" rx="4" stroke={mono.icon} strokeWidth="2" />
                <Path d="M12 15v6M3 15h18" stroke={mono.icon} strokeWidth="1.8" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Touchpad</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Precision cursor, scroll &amp; quick keyboard toggle
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>UDP Stream</Text>
            </View>
          </TouchableOpacity>

          {/* 2. Keyboard */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }]}
            onPress={() => handleDeckPress('keyboard')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Rect x="2" y="5" width="20" height="14" rx="3" stroke={mono.icon} strokeWidth="2" />
                <Path d="M6 9h1M10 9h1M14 9h1M18 9h1M6 13h1M10 13h4M17 13h1" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Keyboard</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Full QWERTY deck with modifiers &amp; trackpad
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>PC &amp; TV Keys</Text>
            </View>
          </TouchableOpacity>

          {/* 3. Gamepad */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }]}
            onPress={() => handleDeckPress('gamepad')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Rect x="2" y="6" width="20" height="12" rx="6" stroke={mono.icon} strokeWidth="2" />
                <Path d="M6 12h4M8 10v4M15 11h.01M17 13h.01" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Gamepad</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Customizable layouts, sticks, combat &amp; racing
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>Pro Studio</Text>
            </View>
          </TouchableOpacity>

          {/* 4. Media Remote */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }]}
            onPress={() => handleDeckPress('media')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" stroke={mono.icon} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Media</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Volume slider, playback, scrubbing &amp; mute
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>Playback</Text>
            </View>
          </TouchableOpacity>

          {/* 5. Presentation */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }]}
            onPress={() => handleDeckPress('presentation')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Rect x="3" y="3" width="18" height="12" rx="2" stroke={mono.icon} strokeWidth="2" />
                <Path d="M7 21l5-6 5 6M12 15v6M9 9l3 3 3-3" stroke={mono.icon} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Presentation</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Rehearsal timer, interval alerts &amp; slide keys
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>Slides</Text>
            </View>
          </TouchableOpacity>

          {/* 6. Shortcuts */}
          <TouchableOpacity
            style={[styles.bentoCard, { width: cardWidth, backgroundColor: mono.card, borderColor: mono.border }]}
            onPress={() => handleDeckPress('shortcuts')}
            activeOpacity={0.8}
          >
            <View style={[styles.bentoIconBox, { backgroundColor: mono.elevated }]}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Rect x="4" y="4" width="6" height="6" rx="1.5" stroke={mono.icon} strokeWidth="2" />
                <Rect x="14" y="4" width="6" height="6" rx="1.5" stroke={mono.icon} strokeWidth="2" />
                <Rect x="4" y="14" width="6" height="6" rx="1.5" stroke={mono.icon} strokeWidth="2" />
                <Rect x="14" y="14" width="6" height="6" rx="1.5" stroke={mono.icon} strokeWidth="2" />
              </Svg>
            </View>
            <Text style={[styles.bentoTitle, { color: mono.text }]}>Macros</Text>
            <Text style={[styles.bentoDescription, { color: mono.subtext }]} numberOfLines={2}>
              Windows, Browser, Editing &amp; System shortcuts
            </Text>
            <View style={[styles.bentoPillTag, { backgroundColor: mono.elevated }]}>
              <Text style={[styles.bentoPillText, { color: mono.subtext }]}>Shortcuts</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Quick PC Actions Strip */}
        <View style={[styles.quickToolsSection, { backgroundColor: mono.card, borderColor: mono.border }]}>
          <Text style={[styles.quickToolsTitle, { color: mono.subtext }]}>Quick System Tools</Text>
          <View style={styles.quickToolsRow}>
            <TouchableOpacity
              style={[styles.quickActionTile, { backgroundColor: mono.elevated }]}
              onPress={() => handleQuickAction(() => socketService.shortcut(['win', 'l']))}
            >
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth="2">
                <Rect x="5" y="11" width="14" height="10" rx="2" />
                <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </Svg>
              <Text style={[styles.quickActionLabel, { color: mono.subtext }]}>Lock PC</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickActionTile, { backgroundColor: mono.elevated }]}
              onPress={() => handleQuickAction(() => socketService.shortcut(['win', 'd']))}
            >
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth="2">
                <Rect x="3" y="4" width="18" height="12" rx="2" />
                <Path d="M8 20h8M12 16v4" />
              </Svg>
              <Text style={[styles.quickActionLabel, { color: mono.subtext }]}>Desktop</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickActionTile, { backgroundColor: mono.elevated }]}
              onPress={() => handleQuickAction(() => socketService.shortcut(['win', 'tab']))}
            >
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth="2">
                <Rect x="3" y="3" width="8" height="8" rx="1.5" />
                <Rect x="13" y="3" width="8" height="8" rx="1.5" />
                <Rect x="3" y="13" width="8" height="8" rx="1.5" />
                <Rect x="13" y="13" width="8" height="8" rx="1.5" />
              </Svg>
              <Text style={[styles.quickActionLabel, { color: mono.subtext }]}>Tasks</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickActionTile, { backgroundColor: mono.elevated }]}
              onPress={() => handleQuickAction(() => socketService.key('media_volume_mute', 'tap'))}
            >
              <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={mono.icon} strokeWidth="2">
                <Path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
              </Svg>
              <Text style={[styles.quickActionLabel, { color: mono.subtext }]}>Mute</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 116,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  proBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  proBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  themeToggleBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  themeToggleLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 18,
  },
  heroCardLandscape: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroLeftIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroStatusBadge: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  latencyTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  latencyTagText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  heroBody: {
    marginBottom: 10,
  },
  heroServerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  heroServerSubtitle: {
    fontSize: 12,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroActionBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  heroActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 18,
  },
  bentoCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  bentoIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bentoTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  bentoDescription: {
    fontSize: 11,
    lineHeight: 15,
    minHeight: 30,
    marginBottom: 8,
  },
  bentoPillTag: {
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  bentoPillText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  quickToolsSection: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  quickToolsTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  quickToolsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickActionTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 5,
  },
  quickActionLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
