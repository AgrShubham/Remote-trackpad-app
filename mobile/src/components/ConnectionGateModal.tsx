import React, { useEffect, useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  TextInput,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { socketService, ConnectionStatus } from '../services/SocketService';
import { discoveryService, DiscoveredHost } from '../services/DiscoveryService';
import { autoConnectService } from '../services/AutoConnectService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';
import { openOfficialDownloads } from '../config/websiteConfig';

const APP_LOGO = require('../assets/images/app-logo.png');

interface ConnectionGateModalProps {
  visible: boolean;
  onSkip: () => void;
  onConnected: () => void;
}

const MonitorIcon: React.FC<{ color: string }> = ({ color }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Rect x={3} y={4} width={18} height={12} rx={2} stroke={color} strokeWidth={1.8} />
    <Path d="M8 20h8M12 16v4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const ConnectionGateModal: React.FC<ConnectionGateModalProps> = ({
  visible,
  onSkip,
  onConnected,
}) => {
  const { isDark } = useTheme();
  const styles = useMemo(() => createStyles(isDark), [isDark]);
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>(socketService.getStatus());
  const [connectingIp, setConnectingIp] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (!visible) return;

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

    return () => {
      unsubDiscovery();
      unsubSocket();
    };
  }, [visible, onConnected]);

  const handleConnect = (host: DiscoveredHost) => {
    hapticsService.light();
    setConnectingIp(host.ip);
    autoConnectService.rememberServer(host);
    socketService.connect(host.ip, host.port, host.udpPort, host.name, pin.trim() || undefined);
  };

  const handleSkip = () => {
    hapticsService.light();
    onSkip();
  };

  const handleRescan = () => {
    hapticsService.light();
    setIsScanning(true);
    discoveryService.rescan();
    setTimeout(() => setIsScanning(false), 1200);
  };

  const inkPrimary = isDark ? '#f8fafc' : '#18181b';
  const inkInverted = isDark ? '#111114' : '#ffffff';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleSkip}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Clean App Logo + Title */}
          <View style={styles.headerBlock}>
            <View style={styles.logoFrame}>
              <Image source={APP_LOGO} style={styles.brandLogoImg} resizeMode="cover" />
            </View>
            <Text style={styles.title}>Connect to Host</Text>
            <Text style={styles.subtitle}>
              {status === 'connecting'
                ? 'Establishing local Wi-Fi connection...'
                : status === 'error'
                  ? 'Connection failed. Check Wi-Fi or verify the 4-digit PIN.'
                  : 'Select your Windows PC or Android TV server on the same Wi-Fi network.'}
            </Text>
          </View>

          <TextInput
            style={styles.pinInput}
            value={pin}
            onChangeText={(t) => setPin(t.replace(/[^0-9]/g, '').slice(0, 4))}
            placeholder="Optional 4-digit PIN (if enabled on PC)"
            placeholderTextColor={isDark ? '#71717a' : '#a1a1aa'}
            keyboardType="number-pad"
            maxLength={4}
            returnKeyType="done"
          />

          {/* Discovered Hosts List */}
          <View style={styles.listContainer}>
            <View style={styles.listHeaderRow}>
              <Text style={styles.listHeaderTitle} numberOfLines={1}>
                DETECTED DEVICES ({hosts.length})
              </Text>
              <TouchableOpacity
                onPress={handleRescan}
                style={styles.rescanBtn}
                activeOpacity={0.75}
              >
                {isScanning ? (
                  <ActivityIndicator size="small" color={inkPrimary} />
                ) : (
                  <Text style={styles.rescanText}>Rescan</Text>
                )}
              </TouchableOpacity>
            </View>

            {hosts.length === 0 ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="small" color={inkPrimary} style={{ marginBottom: 10 }} />
                <Text style={styles.emptyText}>Scanning Wi-Fi for host server...</Text>
                <Text style={styles.emptySubtext}>
                  Make sure the server is running on the same network.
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
                          <MonitorIcon color={inkPrimary} />
                        </View>
                        <View style={styles.hostInfoCol}>
                          <Text style={styles.hostName} numberOfLines={1}>
                            {host.name}
                          </Text>
                          <Text style={styles.hostIp} numberOfLines={1}>
                            {host.ip}:{host.port} · UDP {host.udpPort || 5002}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.connectBtn,
                          isThisConnecting && styles.connectBtnDisabled,
                        ]}
                        onPress={() => handleConnect(host)}
                        activeOpacity={0.85}
                      >
                        {isThisConnecting ? (
                          <View style={styles.connectingRow}>
                            <ActivityIndicator
                              size="small"
                              color={inkInverted}
                              style={{ marginRight: 8 }}
                            />
                            <Text style={styles.connectBtnText}>Connecting...</Text>
                          </View>
                        ) : (
                          <Text style={styles.connectBtnText}>Connect</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Secondary Actions */}
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => {
              hapticsService.light();
              openOfficialDownloads();
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryBtnText}>Download PC or TV Server</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipButton} onPress={handleSkip} activeOpacity={0.75}>
            <Text style={styles.skipButtonText}>Continue Offline</Text>
            <Text style={styles.skipButtonSubtext}>
              You can connect anytime from the top status bar
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (isDark: boolean) => {
  const surface = isDark ? '#121215' : '#ffffff';
  const tile = isDark ? '#1b1b20' : '#f4f4f5';
  const tileRaised = isDark ? '#24242b' : '#ffffff';
  const border = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.10)';
  const borderStrong = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(24, 24, 27, 0.18)';
  const textPrimary = isDark ? '#f8fafc' : '#18181b';
  const textSecondary = isDark ? '#a1a1aa' : '#52525b';
  const pillBg = isDark ? '#ffffff' : '#18181b';
  const pillFg = isDark ? '#111114' : '#ffffff';

  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(7, 8, 12, 0.88)' : 'rgba(24, 24, 27, 0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    card: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: borderStrong,
      padding: 20,
    },
    headerBlock: {
      alignItems: 'center',
      marginBottom: 14,
    },
    pinInput: {
      width: '100%',
      height: 40,
      borderRadius: 12,
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      fontSize: 13,
      fontWeight: '600',
      color: textPrimary,
      textAlign: 'center',
      letterSpacing: 1.5,
      marginBottom: 12,
    },
    logoFrame: {
      width: 56,
      height: 56,
      borderRadius: 14,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: border,
      marginBottom: 14,
    },
    brandLogoImg: {
      width: '100%',
      height: '100%',
    },
    title: {
      fontSize: 20,
      fontWeight: '700',
      color: textPrimary,
      letterSpacing: -0.3,
      textAlign: 'center',
      marginBottom: 6,
    },
    subtitle: {
      fontSize: 13,
      color: textSecondary,
      textAlign: 'center',
      lineHeight: 19,
      paddingHorizontal: 6,
    },
    listContainer: {
      width: '100%',
      backgroundColor: tile,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: border,
      padding: 14,
      marginBottom: 12,
    },
    listHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 12,
    },
    listHeaderTitle: {
      flex: 1,
      flexShrink: 1,
      fontSize: 10.5,
      fontWeight: '700',
      color: textSecondary,
      letterSpacing: 0.9,
    },
    rescanBtn: {
      paddingHorizontal: 12,
      height: 28,
      borderRadius: 999,
      backgroundColor: tileRaised,
      borderWidth: 1,
      borderColor: borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 68,
    },
    rescanText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: textPrimary,
    },
    emptyBox: {
      alignItems: 'center',
      paddingVertical: 20,
      paddingHorizontal: 10,
    },
    emptyText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: textPrimary,
      marginBottom: 4,
    },
    emptySubtext: {
      fontSize: 12,
      color: textSecondary,
      textAlign: 'center',
      lineHeight: 17,
    },
    hostsScroll: {
      maxHeight: 176,
    },
    hostCard: {
      backgroundColor: tileRaised,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: border,
      padding: 12,
      marginBottom: 8,
    },
    hostTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    hostIconBadge: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    hostInfoCol: {
      flex: 1,
      minWidth: 0,
    },
    hostName: {
      fontSize: 14,
      fontWeight: '700',
      color: textPrimary,
      marginBottom: 2,
    },
    hostIp: {
      fontSize: 11.5,
      color: textSecondary,
      fontFamily: 'monospace',
    },
    connectBtn: {
      width: '100%',
      height: 40,
      borderRadius: 999,
      backgroundColor: pillBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    connectBtnDisabled: {
      opacity: 0.75,
    },
    connectingRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    connectBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: pillFg,
    },
    secondaryBtn: {
      width: '100%',
      height: 42,
      borderRadius: 12,
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    secondaryBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: textPrimary,
    },
    skipButton: {
      width: '100%',
      paddingVertical: 10,
      alignItems: 'center',
    },
    skipButtonText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: textPrimary,
      marginBottom: 2,
    },
    skipButtonSubtext: {
      fontSize: 11,
      color: textSecondary,
    },
  });
};
