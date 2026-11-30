import React, { useState, useEffect, useRef } from 'react';
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
  Platform,
  BackHandler,
  ToastAndroid,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { CyberTokens } from './theme/cyberTokens';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import { socketService, ConnectionStatus } from './services/SocketService';
import { autoConnectService } from './services/AutoConnectService';
import { hapticsService } from './services/HapticsService';
import { settingsService, ACCENT_PALETTES, AppSettings } from './services/SettingsService';
import { ConnectionModal } from './components/ConnectionModal';
import { SettingsScreen } from './screens/SettingsScreen';
import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ConnectionGateModal } from './components/ConnectionGateModal';
import { ServerSwitcherBar } from './components/ServerSwitcherBar';
import { ServerSwitcherDrawer } from './components/ServerSwitcherDrawer';
import { BottomDock, BottomNavTab } from './components/BottomDock';
import { HomeScreen, ControlDeckType } from './screens/HomeScreen';
import { TrackpadScreen } from './screens/TrackpadScreen';
import { GamepadScreen } from './screens/GamepadScreen';
import { KeyboardScreen } from './screens/KeyboardScreen';
import { MediaScreen } from './screens/MediaScreen';
import { PresentationScreen } from './screens/PresentationScreen';
import { ShortcutsScreen } from './screens/ShortcutsScreen';
import { ShowOnPcScreen } from './screens/ShowOnPcScreen';

function AppContent() {
  const { isDark, tokens, accent } = useTheme();
  const [showSplash, setShowSplash] = useState(true);
  const [connectionGateSkipped, setConnectionGateSkipped] = useState(false);
  const [switcherDrawerVisible, setSwitcherDrawerVisible] = useState(false);

  // Navigation State Machine
  const [bottomTab, setBottomTab] = useState<BottomNavTab>('remote');
  const [currentDeck, setCurrentDeck] = useState<ControlDeckType | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [latency, setLatency] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [settingsSubViewActive, setSettingsSubViewActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [launchApplied, setLaunchApplied] = useState(false);
  const lastBackPressRef = useRef<number>(0);

  useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showSplash) {
        return true;
      }
      if (modalVisible) {
        setModalVisible(false);
        return true;
      }
      if (switcherDrawerVisible) {
        setSwitcherDrawerVisible(false);
        return true;
      }
      if (connectionStatus !== 'connected' && !connectionGateSkipped && settings.hasCompletedOnboarding) {
        setConnectionGateSkipped(true);
        return true;
      }
      if (bottomTab === 'remote' && currentDeck !== null) {
        setIsFullscreen(false);
        setCurrentDeck(null);
        return true;
      }
      if (bottomTab !== 'remote') {
        setBottomTab('remote');
        setCurrentDeck(null);
        setIsFullscreen(false);
        setSettingsSubViewActive(false);
        return true;
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false;
      }
      lastBackPressRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
      }
      return true;
    });

    return () => backSub.remove();
  }, [
    showSplash,
    modalVisible,
    switcherDrawerVisible,
    connectionStatus,
    connectionGateSkipped,
    settings.hasCompletedOnboarding,
    bottomTab,
    currentDeck,
  ]);

  useEffect(() => {
    if (!showSplash && !launchApplied && settings.hasCompletedOnboarding) {
      setLaunchApplied(true);
      if (settings.launchDeck && settings.launchDeck !== 'hub') {
        setCurrentDeck(settings.launchDeck);
      }
    }
  }, [showSplash, launchApplied, settings.hasCompletedOnboarding, settings.launchDeck]);

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
  };

  useEffect(() => {
    const unsubSocket = socketService.subscribe((status, lat) => {
      setConnectionStatus(status);
      setLatency(lat);
    });

    const unsubSettings = settingsService.subscribe((newSettings) => {
      setSettings(newSettings);
    });

    return () => {
      unsubSocket();
      unsubSettings();
    };
  }, []);

  const currentAccent = accent || ACCENT_PALETTES[settings.accentTheme] || ACCENT_PALETTES.teal;

  // 1. Splash Screen Phase
  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  // 1.5 First-Launch Onboarding Feature Overview Phase
  if (!settings.hasCompletedOnboarding) {
    return (
      <OnboardingScreen
        onComplete={() => settingsService.updateSetting('hasCompletedOnboarding', true)}
      />
    );
  }

  // Handle bottom dock tab selection
  const handleSelectBottomTab = (tab: BottomNavTab) => {
    setBottomTab(tab);
    setCurrentDeck(null);
    setIsFullscreen(false);
    setSettingsSubViewActive(false);
  };

  const deckTabs: { id: 'touchpad' | 'keyboard'; label: string }[] = [
    { id: 'touchpad', label: 'Trackpad' },
    { id: 'keyboard', label: 'Keyboard' },
  ];

  const isTrackpadOrKeyboard = currentDeck === 'touchpad' || currentDeck === 'keyboard';
  const deckTitleMap: Record<ControlDeckType, string> = {
    touchpad: 'Trackpad',
    keyboard: 'Keyboard',
    gamepad: 'Gamepad',
    media: 'Media Controls',
    presentation: 'Slides & Presenter',
    shortcuts: 'Quick Macros',
  };

  const renderDeckIcon = (deck: ControlDeckType, active: boolean, accentColor: string) => {
    const iconColor = active ? accentColor : tokens.textMuted;
    switch (deck) {
      case 'touchpad':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Rect x="4" y="3" width="16" height="18" rx="4" stroke={iconColor} strokeWidth="2" />
            <Path d="M4 14h16M12 14v7" stroke={iconColor} strokeWidth="1.8" />
          </Svg>
        );
      case 'keyboard':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Rect x="2" y="5" width="20" height="14" rx="3" stroke={iconColor} strokeWidth="2" />
            <Path d="M6 9h1M10 9h1M14 9h1M18 9h1M6 13h1M10 13h4M17 13h1" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          </Svg>
        );
      case 'gamepad':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Rect x="2" y="6" width="20" height="12" rx="6" stroke={iconColor} strokeWidth="2" />
            <Path d="M6 12h4M8 10v4M15 11h.01M17 13h.01" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          </Svg>
        );
      case 'media':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Path d="M11 5L6 9H2v6h4l5 4V5zM17 9a5 5 0 0 1 0 6M20 7a9 9 0 0 1 0 10" stroke={iconColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        );
      case 'presentation':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Rect x="3" y="3" width="18" height="12" rx="2" stroke={iconColor} strokeWidth="2" />
            <Path d="M8 21l4-6 4 6M12 15v6" stroke={iconColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        );
      case 'shortcuts':
        return (
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <Rect x="3" y="3" width="7" height="7" rx="1.5" stroke={iconColor} strokeWidth="2" />
            <Rect x="14" y="3" width="7" height="7" rx="1.5" stroke={iconColor} strokeWidth="2" />
            <Rect x="3" y="14" width="7" height="7" rx="1.5" stroke={iconColor} strokeWidth="2" />
            <Rect x="14" y="14" width="7" height="7" rx="1.5" stroke={iconColor} strokeWidth="2" />
          </Svg>
        );
    }
  };

  // 3. Main Application Hub & Decks
  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: tokens.bgObsidian },
        isFullscreen && styles.containerFullscreen,
      ]}
    >
      <StatusBar
        hidden={isFullscreen}
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={tokens.bgObsidian}
        translucent={Platform.OS === 'android'}
      />

      {/* Main Content Area */}
      <View
        style={[
          styles.content,
          { backgroundColor: tokens.bgObsidian },
          isFullscreen && styles.contentFullscreen,
        ]}
      >
        {bottomTab === 'remote' ? (
          currentDeck === null ? (
            /* Central Command Home Hub */
            <HomeScreen
              connectionStatus={connectionStatus}
              serverName={socketService.getServerName()}
              serverIp={socketService.getHostIp()}
              latency={latency}
              onOpenDeck={(deck) => {
                setCurrentDeck(deck);
                if (deck === 'gamepad') {
                  setIsFullscreen(true);
                }
              }}
              onOpenServerSwitcher={() => setSwitcherDrawerVisible(true)}
              accentColor={currentAccent.primary}
            />
          ) : (
            /* Active Control Deck View */
            <View style={[styles.deckContainer, { backgroundColor: isDark ? '#1e1e20' : tokens.bgObsidian }]}>
              {/* Top Navigation Bar: Only Trackpad <-> Keyboard switcher when in Trackpad/Keyboard; minimal Back header for Media/Slides/Macros; hidden in Gamepad */}
              {!isFullscreen && currentDeck !== 'gamepad' && (
                <View
                  style={[
                    styles.deckSwitcherHeader,
                    {
                      backgroundColor: isDark ? '#242427' : '#ffffff',
                      borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={[
                      styles.hubReturnBtn,
                      {
                        backgroundColor: isDark ? '#323236' : '#f1f5f9',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)',
                      },
                    ]}
                    onPress={() => {
                      hapticsService.light();
                      setCurrentDeck(null);
                    }}
                    activeOpacity={0.8}
                  >
                    <Svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={isDark ? '#e5e5ea' : '#0f172a'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M19 12H5M12 19l-7-7 7-7" />
                    </Svg>
                    <Text style={[styles.hubReturnText, { color: isDark ? '#e5e5ea' : '#0f172a' }]}>Back</Text>
                  </TouchableOpacity>

                  {isTrackpadOrKeyboard ? (
                    <View
                      style={[
                        styles.segmentedSwitcher,
                        {
                          backgroundColor: isDark ? '#18181b' : '#f1f5f9',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
                        },
                      ]}
                    >
                      {deckTabs.map((dt) => {
                        const isActive = currentDeck === dt.id;
                        return (
                          <TouchableOpacity
                            key={dt.id}
                            style={[
                              styles.deckPill,
                              isActive && {
                                backgroundColor: isDark ? '#3f3f46' : '#ffffff',
                                borderColor: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.16)',
                              },
                            ]}
                            onPress={() => {
                              hapticsService.light();
                              setCurrentDeck(dt.id);
                            }}
                            activeOpacity={0.8}
                          >
                            {renderDeckIcon(dt.id, isActive, isDark ? '#ffffff' : '#0f172a')}
                            <Text
                              style={[
                                styles.deckPillLabel,
                                { color: isActive ? (isDark ? '#ffffff' : '#0f172a') : tokens.textMuted },
                              ]}
                            >
                              {dt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={[styles.deckOnlyTitle, { color: isDark ? '#e5e5ea' : '#0f172a' }]}>
                      {deckTitleMap[currentDeck]}
                    </Text>
                  )}
                </View>
              )}

              {/* Persistent Dedicated Server Switcher Bar - Hidden in Fullscreen & Gamepad */}
              {!isFullscreen && currentDeck !== 'gamepad' && (
                <ServerSwitcherBar
                  status={connectionStatus}
                  serverName={socketService.getServerName()}
                  serverIp={socketService.getHostIp()}
                  latency={latency}
                  onOpenSwitcher={() => setSwitcherDrawerVisible(true)}
                  accentColor={currentAccent.primary}
                />
              )}

              {/* Render Selected Deck Component */}
              <View style={styles.deckBody}>
                {currentDeck === 'touchpad' && (
                  <TrackpadScreen
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                  />
                )}
                {currentDeck === 'keyboard' && (
                  <KeyboardScreen
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                  />
                )}
                {currentDeck === 'gamepad' && (
                  <GamepadScreen
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                    onBackToDashboard={() => {
                      setIsFullscreen(false);
                      setCurrentDeck(null);
                    }}
                  />
                )}
                {currentDeck === 'media' && (
                  <MediaScreen
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                  />
                )}
                {currentDeck === 'presentation' && (
                  <PresentationScreen
                    isFullscreen={isFullscreen}
                    onToggleFullscreen={toggleFullscreen}
                    accentColor={currentAccent.primary}
                  />
                )}
                {currentDeck === 'shortcuts' && (
                  <ShortcutsScreen
                    accentColor={currentAccent.primary}
                  />
                )}
              </View>
            </View>
          )
        ) : bottomTab === 'screen' ? (
          /* Show on PC View */
          <ShowOnPcScreen
            serverIp={socketService.getHostIp()}
            serverName={socketService.getServerName()}
            accentColor={currentAccent.primary}
          />
        ) : (
          /* Full-Screen Settings Tab */
          <SettingsScreen
            onOpenServerSwitcher={() => setSwitcherDrawerVisible(true)}
            onSubViewChange={setSettingsSubViewActive}
          />
        )}
      </View>

      {/* Floating Bottom Navigation Dock (Visible on Home, Show on PC, and Main Settings) */}
      {!isFullscreen && currentDeck === null && !(bottomTab === 'settings' && settingsSubViewActive) && (
        <BottomDock
          activeTab={bottomTab}
          onSelectTab={handleSelectBottomTab}
          accentColor={currentAccent.primary}
        />
      )}

      {/* Connection Gating Modal (Enforces connection on launch unless skipped) */}
      <ConnectionGateModal
        visible={
          connectionStatus !== 'connected' &&
          !connectionGateSkipped &&
          !showSplash
        }
        onSkip={() => setConnectionGateSkipped(true)}
        onConnected={() => setConnectionGateSkipped(true)}
      />

      {/* Dedicated Server Switcher Bottom Sheet Drawer */}
      <ServerSwitcherDrawer
        visible={switcherDrawerVisible}
        onClose={() => setSwitcherDrawerVisible(false)}
      />

      {/* Legacy/Manual Connection Modal */}
      <ConnectionModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CyberTokens.bgObsidian,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0,
  },
  containerFullscreen: {
    paddingTop: 0,
    backgroundColor: CyberTokens.bgObsidian,
  },
  content: {
    flex: 1,
    backgroundColor: CyberTokens.bgObsidian,
    minHeight: 0,
    overflow: 'hidden',
  },
  contentFullscreen: {
    padding: 0,
  },
  deckContainer: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: CyberTokens.bgObsidian,
  },
  deckSwitcherHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  hubReturnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  hubReturnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  segmentedSwitcher: {
    flex: 1,
    maxWidth: 320,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    gap: 4,
  },
  deckPill: {
    flex: 1,
    flexDirection: 'row',
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deckPillLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  deckOnlyTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    paddingRight: 4,
  },
  deckBody: {
    flex: 1,
  },
});
