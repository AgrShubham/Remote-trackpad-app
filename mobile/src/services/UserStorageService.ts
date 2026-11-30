import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = '@remote_mouse_settings_v1';
const RECENT_SERVERS_KEY = '@remote_mouse_recent_servers_v1';
const GAMEPAD_BINDINGS_KEY = '@remote_mouse_gp_bindings';
const GAMEPAD_LAYOUT_KEY = '@remote_mouse_gp_custom_layouts_v1';
const GAMEPAD_PROFILES_KEY = '@remote_mouse_gp_profiles_v1';
const GAMEPAD_DEADZONE_KEY = '@remote_mouse_gp_deadzone';
const GAMEPAD_SENSITIVITY_KEY = '@remote_mouse_gp_sensitivity';
const LOCAL_BACKUP_KEY = '@remote_mouse_local_backup_v1';

export interface UserPreferencesBackup {
  settings: string | null;
  recentServers: string | null;
  gamepadBindings: string | null;
  gamepadLayout: string | null;
  gamepadProfiles: string | null;
  gamepadDeadzone: string | null;
  gamepadSensitivity: string | null;
  lastSyncedAt: number;
}

type SyncListener = (lastSyncedAt: number | null, isSyncing: boolean) => void;

class UserStorageService {
  private lastSyncedAt: number | null = null;
  private isSyncing: boolean = false;
  private listeners: Set<SyncListener> = new Set();

  constructor() {
    this.init();
  }

  private async init() {
    try {
      const raw = await AsyncStorage.getItem(LOCAL_BACKUP_KEY);
      if (raw) {
        const parsed: UserPreferencesBackup = JSON.parse(raw);
        this.lastSyncedAt = parsed.lastSyncedAt || null;
        this.notify();
      }
    } catch (e) {
      console.warn('[UserStorageService] Failed to read local backup timestamp:', e);
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.lastSyncedAt, this.isSyncing);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((listener) => listener(this.lastSyncedAt, this.isSyncing));
  }

  public getLastSyncedTime(): number | null {
    return this.lastSyncedAt;
  }

  /**
   * Snapshots all active device preferences and stores them locally in AsyncStorage.
   */
  public async syncToCloud(): Promise<boolean> {
    this.isSyncing = true;
    this.notify();

    try {
      const [
        settings,
        recentServers,
        gamepadBindings,
        gamepadLayout,
        gamepadProfiles,
        gamepadDeadzone,
        gamepadSensitivity,
      ] = await Promise.all([
        AsyncStorage.getItem(SETTINGS_KEY),
        AsyncStorage.getItem(RECENT_SERVERS_KEY),
        AsyncStorage.getItem(GAMEPAD_BINDINGS_KEY),
        AsyncStorage.getItem(GAMEPAD_LAYOUT_KEY),
        AsyncStorage.getItem(GAMEPAD_PROFILES_KEY),
        AsyncStorage.getItem(GAMEPAD_DEADZONE_KEY),
        AsyncStorage.getItem(GAMEPAD_SENSITIVITY_KEY),
      ]);

      const now = Date.now();
      const backup: UserPreferencesBackup = {
        settings,
        recentServers,
        gamepadBindings,
        gamepadLayout,
        gamepadProfiles,
        gamepadDeadzone,
        gamepadSensitivity,
        lastSyncedAt: now,
      };

      await AsyncStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(backup));
      this.lastSyncedAt = now;
      return true;
    } catch (e) {
      console.warn('[UserStorageService] Local backup failed:', e);
      return false;
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }

  public async restoreFromLocalBackup(): Promise<boolean> {
    this.isSyncing = true;
    this.notify();

    try {
      const data = await AsyncStorage.getItem(LOCAL_BACKUP_KEY);
      if (!data) return false;

      const backup: UserPreferencesBackup = JSON.parse(data);
      const restorePromises: Promise<any>[] = [];
      if (backup.settings) restorePromises.push(AsyncStorage.setItem(SETTINGS_KEY, backup.settings));
      if (backup.recentServers) restorePromises.push(AsyncStorage.setItem(RECENT_SERVERS_KEY, backup.recentServers));
      if (backup.gamepadBindings) restorePromises.push(AsyncStorage.setItem(GAMEPAD_BINDINGS_KEY, backup.gamepadBindings));
      if (backup.gamepadLayout) restorePromises.push(AsyncStorage.setItem(GAMEPAD_LAYOUT_KEY, backup.gamepadLayout));
      if (backup.gamepadProfiles) restorePromises.push(AsyncStorage.setItem(GAMEPAD_PROFILES_KEY, backup.gamepadProfiles));
      if (backup.gamepadDeadzone) restorePromises.push(AsyncStorage.setItem(GAMEPAD_DEADZONE_KEY, backup.gamepadDeadzone));
      if (backup.gamepadSensitivity) restorePromises.push(AsyncStorage.setItem(GAMEPAD_SENSITIVITY_KEY, backup.gamepadSensitivity));

      await Promise.all(restorePromises);
      this.lastSyncedAt = backup.lastSyncedAt || Date.now();
      return true;
    } catch (e) {
      console.warn('[UserStorageService] Local restore failed:', e);
      return false;
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }
}

export const userStorageService = new UserStorageService();
