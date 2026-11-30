import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  ActivityIndicator,
  Image,
} from 'react-native';
import { socketService, ConnectionStatus } from '../services/SocketService';
import { discoveryService, DiscoveredHost } from '../services/DiscoveryService';
import { autoConnectService } from '../services/AutoConnectService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';
import { DarkTokens } from '../theme/cyberTokens';
import { openOfficialDownloads } from '../config/websiteConfig';

const APP_LOGO = require('../assets/images/app-logo.png');

interface ConnectionGateModalProps {
  visible: boolean;
  onSkip: () => void;
  onConnected: () => void;
}

export const ConnectionGateModal: React.FC<ConnectionGateModalProps> = ({
  visible,
  onSkip,
  onConnected,
}) => {
  const { isDark, tokens, accent } = useTheme();
  const styles = useMemo(() => createStyles(tokens, accent, isDark), [tokens, accent, isDark]);
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>(socketService.getStatus());
  const [connectingIp, setConnectingIp] = useState<string | null>(null);

  const radarPulse = useRef(new Animated.Value(0.8)).current;
  const radarOpacity = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    if (!visible) return;

    // Start UDP discovery
    discoveryService.startListening();
    discoveryService.rescan();

    const unsubDiscovery = discoveryService.subscribe((list) => {
      setHosts(list);
    });

    const unsubSocket = socketService.subscribe((newStatus) => {
      setStatus(newStatus);
      if (newStatus === 'connected') {
        hapticsService.medium();
        onConnected();
      }
    });

    // Radar pulse loop
    const radarLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(radarPulse, {
          toValue: 1.7,
          duration: 1500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(radarOpacity, {
          toValue: 0,
          duration: 1500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    radarLoop.start();

    return () => {
      unsubDiscovery();
      unsubSocket();
      radarLoop.stop();
    };
  }, [visible]);

  const handleConnect = (host: DiscoveredHost) => {
    hapticsService.light();
    setConnectingIp(host.ip);
    autoConnectService.rememberServer(host);
    socketService.connect(host.ip, host.port, host.udpPort, host.name);
  };

  const handleSkip = () => {
    hapticsService.light();
    onSkip();
  };

  const handleRescan = () => {
    hapticsService.light();
    discoveryService.rescan();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleSkip}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Top Accent Glow Strip */}
          <View style={[styles.topAccentStrip, { backgroundColor: accent.primary }]} />

          {/* Header Radar + Brand Emblem */}
          <View style={styles.radarWrapper}>
            <Animated.View
              style={[
                styles.radarWave,
                {
                  borderColor: accent.primary,
                  transform: [{ scale: radarPulse }],
                  opacity: radarOpacity,
                },
              ]}
            />
            <View style={styles.radarCenter}>
              <Image source={APP_LOGO} style={styles.brandLogoImg} resizeMode="cover" />
            </View>
          </View>

          <View style={styles.brandBadge}>
            <View style={[styles.brandBadgeDot, { backgroundColor: accent.primary }]} />
            <Text style={styles.brandBadgeText}>REMOTE TRACKPAD PRO</Text>
          </View>

          {/* Heading */}
          <Text style={styles.title}>Server Connection Required</Text>
          <Text style={styles.subtitle}>
            {status === 'connecting'
              ? 'Establishing low-latency link to host device...'
              : 'Connect to your Windows, macOS, or Android TV server over Wi-Fi to transmit inputs.'}
          </Text>

          {/* Discovered Hosts List */}
          <View style={styles.listContainer}>
            <View style={styles.listHeaderRow}>
              <Text style={styles.listHeaderTitle}>DETECTED DEVICES ON WI-FI</Text>
              <View style={styles.listHeaderActions}>
                <View style={styles.countPill}>
                  <Text style={styles.listHeaderBadge}>
                    {hosts.length} {hosts.length === 1 ? 'Found' : 'Found'}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleRescan} style={styles.rescanPill} activeOpacity={0.75}>
                  <Text style={styles.rescanText}>↻ Rescan</Text>
                </TouchableOpacity>
              </View>
            </View>

            {hosts.length === 0 ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="small" color={accent.primary} style={{ marginBottom: 10 }} />
                <Text style={styles.emptyText}>Scanning Wi-Fi for host server...</Text>
                <Text style={styles.emptySubtext}>
                  Make sure the server is running and both devices share the same Wi-Fi network.
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.hostsScroll} showsVerticalScrollIndicator={false}>
                {hosts.map((host) => {
                  const isThisConnecting = connectingIp === host.ip && status === 'connecting';
                  return (
                    <View key={`${host.ip}:${host.port}`} style={styles.hostCard}>
                      <View style={styles.hostTopRow}>
                        <View style={styles.hostIconBadge}>
                          <Text style={styles.hostIcon}>🖥️</Text>
                        </View>
                        <View style={styles.hostInfoCol}>
                          <Text style={styles.hostName} numberOfLines={1}>
                            {host.name}
                          </Text>
                          <Text style={styles.hostIp} numberOfLines={1}>
                            {host.ip}:{host.port} • UDP {host.udpPort || 5002}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.connectBtnBottom,
                          isThisConnecting && styles.connectBtnConnecting,
                        ]}
                        onPress={() => handleConnect(host)}
                        activeOpacity={0.85}
                      >
                        {isThisConnecting ? (
                          <View style={styles.connectingRow}>
                            <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 6 }} />
                            <Text style={styles.connectBtnBottomText}>Connecting...</Text>
                          </View>
                        ) : (
                          <Text style={styles.connectBtnBottomText}>Connect</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Official Website Server Download Prompt */}
          <TouchableOpacity
            style={styles.downloadPromptBtn}
            onPress={() => {
              hapticsService.light();
              openOfficialDownloads();
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.downloadPromptText}>
              Need the Windows, macOS, or TV server? Download ↗
            </Text>
          </TouchableOpacity>

          {/* Skip Button */}
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip} activeOpacity={0.8}>
            <Text style={styles.skipButtonText}>Skip & Use Offline ➔</Text>
            <Text style={styles.skipButtonSubtext}>
              You can connect or switch servers anytime from the top bar
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (
  tokens: typeof DarkTokens,
  accent: { primary: string; glow: string; border: string; bgSoft: string },
  isDark: boolean
) =>
  StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: isDark ? 'rgba(10, 10, 14, 0.90)' : 'rgba(24, 24, 27, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: tokens.bgSurface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: accent.border,
    padding: 22,
    paddingTop: 26,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: isDark ? accent.primary : '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: isDark ? 0.25 : 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
  topAccentStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    opacity: 0.9,
  },
  radarWrapper: {
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  radarWave: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  radarCenter: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: tokens.cardBase,
    borderWidth: 1.5,
    borderColor: accent.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: accent.bgSoft,
    borderWidth: 1,
    borderColor: accent.border,
    marginBottom: 10,
  },
  brandBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  brandBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: accent.primary,
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: tokens.textWhite,
    letterSpacing: 0.3,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12,
    color: tokens.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 6,
    marginBottom: 18,
  },
  listContainer: {
    width: '100%',
    backgroundColor: isDark ? tokens.bgObsidian : tokens.cardElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tokens.borderSubtle,
    padding: 14,
    marginBottom: 14,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  listHeaderTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: tokens.textMuted,
    letterSpacing: 1.1,
  },
  listHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: accent.bgSoft,
  },
  listHeaderBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: accent.primary,
  },
  rescanPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: tokens.cardBase,
    borderWidth: 1,
    borderColor: tokens.borderSubtle,
  },
  rescanText: {
    fontSize: 10,
    fontWeight: '700',
    color: tokens.textSecondary,
  },
  emptyBox: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 12,
    fontWeight: '700',
    color: tokens.textWhite,
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 11,
    color: tokens.textMuted,
    textAlign: 'center',
    paddingHorizontal: 10,
    lineHeight: 16,
  },
  hostsScroll: {
    maxHeight: 210,
  },
  hostCard: {
    backgroundColor: tokens.bgSurface,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: tokens.borderSubtle,
    marginBottom: 10,
  },
  hostTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  hostIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: accent.bgSoft,
    borderWidth: 1,
    borderColor: accent.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  hostIcon: {
    fontSize: 18,
  },
  hostInfoCol: {
    flex: 1,
  },
  hostName: {
    fontSize: 14,
    fontWeight: '700',
    color: tokens.textWhite,
    letterSpacing: 0.2,
  },
  hostIp: {
    fontSize: 11,
    color: tokens.textSecondary,
    marginTop: 2,
  },
  connectBtnBottom: {
    width: '100%',
    backgroundColor: accent.primary,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: accent.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  connectBtnConnecting: {
    opacity: 0.85,
  },
  connectingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectBtnBottomText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  downloadPromptBtn: {
    width: '100%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: accent.bgSoft,
    borderWidth: 1,
    borderColor: accent.border,
    alignItems: 'center',
    marginBottom: 10,
  },
  downloadPromptText: {
    color: accent.primary,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  skipButton: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: tokens.cardElevated,
    borderWidth: 1,
    borderColor: tokens.borderLight,
    alignItems: 'center',
  },
  skipButtonText: {
    color: tokens.textWhite,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  skipButtonSubtext: {
    color: tokens.textMuted,
    fontSize: 10,
    textAlign: 'center',
  },
  });

