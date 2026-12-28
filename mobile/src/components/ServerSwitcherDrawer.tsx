import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { socketService, ConnectionStatus } from '../services/SocketService';
import { discoveryService, DiscoveredHost } from '../services/DiscoveryService';
import { autoConnectService } from '../services/AutoConnectService';
import { hapticsService } from '../services/HapticsService';
import { useTheme } from '../theme/ThemeContext';
import { openOfficialDownloads } from '../config/websiteConfig';

const RECENT_SERVERS_KEY = '@remote_mouse_recent_servers_v1';

interface ServerSwitcherDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const MonitorIcon: React.FC<{ color: string }> = ({ color }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Rect x={3} y={4} width={18} height={12} rx={2} stroke={color} strokeWidth={1.8} />
    <Path d="M8 20h8M12 16v4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

const ClockIcon: React.FC<{ color: string }> = ({ color }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={1.8} />
    <Path d="M12 7v5l3 2" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ServerSwitcherDrawer: React.FC<ServerSwitcherDrawerProps> = ({
  visible,
  onClose,
}) => {
  const { isDark } = useTheme();
  const styles = useMemo(() => createStyles(isDark), [isDark]);
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [recentServers, setRecentServers] = useState<DiscoveredHost[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>(socketService.getStatus());
  const [isScanning, setIsScanning] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualIp, setManualIp] = useState('');
  const [manualPort, setManualPort] = useState('5000');
  const [manualUdpPort, setManualUdpPort] = useState('5002');
  const [manualPin, setManualPin] = useState('');

  useEffect(() => {
    if (!visible) return;

    loadRecent();
    discoveryService.startListening();

    const unsubDiscovery = discoveryService.subscribe((list) => {
      setHosts(list);
    });

    const unsubSocket = socketService.subscribe((newStatus) => {
      setStatus(newStatus);
    });

    return () => {
      unsubDiscovery();
      unsubSocket();
    };
  }, [visible]);

  const loadRecent = async () => {
    try {
      const data = await AsyncStorage.getItem(RECENT_SERVERS_KEY);
      if (data) {
        setRecentServers(JSON.parse(data));
      }
    } catch (e) {}
  };

  const handleRescan = () => {
    hapticsService.light();
    setIsScanning(true);
    discoveryService.rescan();
    setTimeout(() => setIsScanning(false), 1500);
  };

  const handleConnect = async (host: {
    ip: string;
    port: number;
    udpPort?: number;
    name?: string;
  }) => {
    hapticsService.medium();
    const serverObj: DiscoveredHost = {
      name: host.name || host.ip,
      ip: host.ip,
      port: host.port,
      udpPort: host.udpPort || 5002,
      lastSeen: Date.now(),
    };

    await autoConnectService.rememberServer(serverObj);

    try {
      const filtered = recentServers.filter(
        (s) => !(s.ip === serverObj.ip && s.port === serverObj.port)
      );
      const updated = [serverObj, ...filtered].slice(0, 5);
      setRecentServers(updated);
      await AsyncStorage.setItem(RECENT_SERVERS_KEY, JSON.stringify(updated));
    } catch (e) {}

    socketService.connect(
      serverObj.ip,
      serverObj.port,
      serverObj.udpPort,
      serverObj.name,
      manualPin.trim() || undefined
    );
    onClose();
  };

  const handleDisconnect = () => {
    hapticsService.light();
    socketService.disconnect();
  };

  const currentHostIp = socketService.getHostIp();
  const currentServerName = socketService.getServerName();
  const inkPrimary = isDark ? '#f8fafc' : '#18181b';
  const inkMuted = isDark ? '#a1a1aa' : '#52525b';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdropTouch} onPress={onClose} activeOpacity={1} />

        <View style={styles.sheet}>
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.sheetTitle}>Switch Host Server</Text>
              <Text style={styles.sheetSubtitle}>Connect or migrate to another PC or TV</Text>
            </View>

            <View style={styles.headerRight}>
              <TouchableOpacity
                style={styles.rescanBtn}
                onPress={handleRescan}
                activeOpacity={0.75}
              >
                {isScanning ? (
                  <ActivityIndicator size="small" color={inkPrimary} />
                ) : (
                  <Text style={styles.rescanBtnText}>Rescan</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.75}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Active Connection Card */}
            {status === 'connected' && (
              <View style={styles.activeCard}>
                <View style={styles.activeHeaderRow}>
                  <View style={styles.activeDot} />
                  <Text style={styles.activeTag}>CONNECTED</Text>
                </View>
                <View style={styles.activeDetailsRow}>
                  <View style={styles.activeTextCol}>
                    <Text style={styles.activeName} numberOfLines={1}>
                      {currentServerName || currentHostIp || 'Connected Server'}
                    </Text>
                    <Text style={styles.activeIp} numberOfLines={1}>
                      {currentHostIp}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.disconnectBtn}
                    onPress={handleDisconnect}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.disconnectBtnText}>Disconnect</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Discovered Servers Section */}
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>
                DISCOVERED ON WI-FI ({hosts.length})
              </Text>

              {hosts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No host servers broadcasting on LAN</Text>
                  <Text style={styles.emptySubtext}>
                    Ensure the Windows PC or Android TV server is running on the same Wi-Fi.
                  </Text>
                </View>
              ) : (
                hosts.map((host) => {
                  const isCurrent =
                    status === 'connected' &&
                    (currentHostIp === host.ip ||
                      (host.allIps && host.allIps.includes(currentHostIp)));
                  return (
                    <TouchableOpacity
                      key={`${host.ip}:${host.port}`}
                      style={[styles.hostCard, isCurrent && styles.hostCardActive]}
                      onPress={() => !isCurrent && handleConnect(host)}
                      activeOpacity={isCurrent ? 1 : 0.8}
                    >
                      <View style={styles.hostLeft}>
                        <View style={styles.hostIconBox}>
                          <MonitorIcon color={inkPrimary} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                          <Text style={styles.hostTitle} numberOfLines={1}>
                            {host.name}
                          </Text>
                          <Text style={styles.hostSubtitle} numberOfLines={1}>
                            {host.ip}:{host.port} · UDP {host.udpPort || 5002}
                          </Text>
                        </View>
                      </View>

                      {isCurrent ? (
                        <View style={styles.currentBadge}>
                          <Text style={styles.currentBadgeText}>Active</Text>
                        </View>
                      ) : (
                        <View style={styles.switchPill}>
                          <Text style={styles.switchPillText}>Switch</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            {/* Recent Servers Section */}
            {recentServers.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionHeader}>RECENT SERVERS</Text>
                {recentServers.map((s, idx) => (
                  <TouchableOpacity
                    key={`recent_${s.ip}_${s.port}_${idx}`}
                    style={styles.recentItem}
                    onPress={() => handleConnect(s)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.recentLeft}>
                      <View style={styles.recentIconBox}>
                        <ClockIcon color={inkMuted} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                        <Text style={styles.recentName} numberOfLines={1}>
                          {s.name || s.ip}
                        </Text>
                        <Text style={styles.recentIp} numberOfLines={1}>
                          {s.ip}:{s.port}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.recentConnectPill}>
                      <Text style={styles.recentConnect}>Connect</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Manual Connect Section */}
            <View style={styles.section}>
              <TouchableOpacity
                style={styles.manualToggleRow}
                onPress={() => setShowManual((p) => !p)}
                activeOpacity={0.8}
              >
                <Text style={styles.manualToggleText}>Enter IP Address Manually</Text>
                <Text style={styles.manualToggleChevron}>{showManual ? '−' : '+'}</Text>
              </TouchableOpacity>

              {showManual && (
                <View style={styles.manualCard}>
                  <Text style={styles.inputLabel}>OPTIONAL 4-DIGIT PIN</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Leave blank if PIN is off"
                    placeholderTextColor={inkMuted}
                    value={manualPin}
                    onChangeText={(t) => setManualPin(t.replace(/[^0-9]/g, '').slice(0, 4))}
                    keyboardType="number-pad"
                    maxLength={4}
                  />

                  <Text style={styles.inputLabel}>SERVER IP ADDRESS</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="192.168.1.100"
                    placeholderTextColor={inkMuted}
                    value={manualIp}
                    onChangeText={setManualIp}
                    keyboardType="numeric"
                    autoCapitalize="none"
                  />

                  <View style={styles.portRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.inputLabel}>HTTP PORT</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="5000"
                        placeholderTextColor={inkMuted}
                        value={manualPort}
                        onChangeText={setManualPort}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>UDP PORT</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="5002"
                        placeholderTextColor={inkMuted}
                        value={manualUdpPort}
                        onChangeText={setManualUdpPort}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.manualConnectBtn,
                      !manualIp.trim() && { opacity: 0.45 },
                    ]}
                    disabled={!manualIp.trim()}
                    onPress={() =>
                      handleConnect({
                        ip: manualIp.trim(),
                        port: parseInt(manualPort, 10) || 5000,
                        udpPort: parseInt(manualUdpPort, 10) || 5002,
                        name: `PC (${manualIp.trim()})`,
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <Text style={styles.manualConnectBtnText}>Connect to Host</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Official Website Server Download Prompt */}
            <View style={styles.websitePromptCard}>
              <View style={{ flex: 1, minWidth: 0, marginRight: 12 }}>
                <Text style={styles.websitePromptTitle}>Need the Windows or TV server?</Text>
                <Text style={styles.websitePromptSub}>
                  Download the latest host app from our website
                </Text>
              </View>
              <TouchableOpacity
                style={styles.websitePromptBtn}
                onPress={() => {
                  hapticsService.light();
                  openOfficialDownloads();
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.websitePromptBtnText}>Get Server</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (isDark: boolean) => {
  const surface = isDark ? '#121215' : '#ffffff';
  const tile = isDark ? '#1b1b20' : '#f4f4f5';
  const border = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(24, 24, 27, 0.10)';
  const borderStrong = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(24, 24, 27, 0.18)';
  const textPrimary = isDark ? '#f8fafc' : '#18181b';
  const textSecondary = isDark ? '#a1a1aa' : '#52525b';
  const pillBg = isDark ? '#ffffff' : '#18181b';
  const pillFg = isDark ? '#111114' : '#ffffff';

  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: isDark ? 'rgba(7, 8, 12, 0.75)' : 'rgba(24, 24, 27, 0.42)',
    },
    backdropTouch: {
      flex: 1,
    },
    sheet: {
      backgroundColor: surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: borderStrong,
      paddingHorizontal: 20,
      paddingBottom: 28,
      maxHeight: '84%',
    },
    dragHandle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: borderStrong,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 14,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    sheetTitle: {
      fontSize: 19,
      fontWeight: '700',
      color: textPrimary,
      letterSpacing: -0.3,
    },
    sheetSubtitle: {
      fontSize: 12,
      color: textSecondary,
      marginTop: 2,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    rescanBtn: {
      height: 32,
      paddingHorizontal: 13,
      borderRadius: 999,
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 72,
    },
    rescanBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: textPrimary,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeBtnText: {
      color: textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    body: {
      flexGrow: 0,
    },
    activeCard: {
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: borderStrong,
      borderRadius: 16,
      padding: 14,
      marginBottom: 18,
    },
    activeHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    activeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: '#22c55e',
      marginRight: 7,
    },
    activeTag: {
      fontSize: 10.5,
      fontWeight: '700',
      color: textSecondary,
      letterSpacing: 0.9,
    },
    activeDetailsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    activeTextCol: {
      flex: 1,
      minWidth: 0,
    },
    activeName: {
      fontSize: 15,
      fontWeight: '700',
      color: textPrimary,
    },
    activeIp: {
      fontSize: 12,
      color: textSecondary,
      fontFamily: 'monospace',
      marginTop: 2,
    },
    disconnectBtn: {
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : 'rgba(239, 68, 68, 0.08)',
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.35)',
      paddingHorizontal: 13,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disconnectBtnText: {
      color: '#ef4444',
      fontSize: 12,
      fontWeight: '700',
    },
    section: {
      marginBottom: 18,
    },
    sectionHeader: {
      fontSize: 10.5,
      fontWeight: '700',
      color: textSecondary,
      letterSpacing: 0.9,
      marginBottom: 10,
    },
    emptyCard: {
      backgroundColor: tile,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: border,
      padding: 16,
      alignItems: 'center',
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
    hostCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: tile,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: border,
      padding: 12,
      marginBottom: 8,
    },
    hostCardActive: {
      borderColor: borderStrong,
    },
    hostLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      minWidth: 0,
    },
    hostIconBox: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    hostTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: textPrimary,
    },
    hostSubtitle: {
      fontSize: 11.5,
      color: textSecondary,
      fontFamily: 'monospace',
      marginTop: 2,
    },
    currentBadge: {
      backgroundColor: pillBg,
      paddingHorizontal: 11,
      height: 28,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currentBadgeText: {
      color: pillFg,
      fontSize: 11,
      fontWeight: '700',
    },
    switchPill: {
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: borderStrong,
      paddingHorizontal: 12,
      height: 30,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    switchPillText: {
      color: textPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    recentItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: tile,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
    },
    recentLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      minWidth: 0,
    },
    recentIconBox: {
      width: 32,
      height: 32,
      borderRadius: 8,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    recentName: {
      fontSize: 13.5,
      fontWeight: '600',
      color: textPrimary,
    },
    recentIp: {
      fontSize: 11.5,
      color: textSecondary,
      fontFamily: 'monospace',
      marginTop: 1,
    },
    recentConnectPill: {
      paddingHorizontal: 12,
      height: 28,
      borderRadius: 999,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recentConnect: {
      color: textPrimary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    manualToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: tile,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 14,
      height: 42,
    },
    manualToggleText: {
      color: textPrimary,
      fontSize: 13,
      fontWeight: '600',
    },
    manualToggleChevron: {
      color: textSecondary,
      fontSize: 16,
      fontWeight: '600',
    },
    manualCard: {
      backgroundColor: tile,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: border,
      marginTop: 8,
    },
    inputLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: textSecondary,
      letterSpacing: 0.7,
      marginBottom: 6,
    },
    input: {
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 10,
      color: textPrimary,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 12,
      fontFamily: 'monospace',
    },
    portRow: {
      flexDirection: 'row',
      marginBottom: 4,
    },
    manualConnectBtn: {
      backgroundColor: pillBg,
      borderRadius: 999,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    manualConnectBtnText: {
      color: pillFg,
      fontSize: 13.5,
      fontWeight: '700',
    },
    websitePromptCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: tile,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      padding: 14,
      marginBottom: 8,
    },
    websitePromptTitle: {
      color: textPrimary,
      fontSize: 13,
      fontWeight: '600',
      marginBottom: 2,
    },
    websitePromptSub: {
      color: textSecondary,
      fontSize: 11.5,
      lineHeight: 16,
    },
    websitePromptBtn: {
      backgroundColor: pillBg,
      paddingHorizontal: 14,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    websitePromptBtnText: {
      color: pillFg,
      fontSize: 12,
      fontWeight: '700',
    },
  });
};
