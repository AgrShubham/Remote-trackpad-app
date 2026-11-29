import { Linking } from 'react-native';

export const OFFICIAL_DOWNLOAD_URL = 'https://remotemousewebsite.vercel.app/#downloads';

/**
 * Opens the official Remote Trackpad & Gamepad Pro website download section
 * where users can download the Windows PC or Android TV server.
 */
export const openOfficialDownloads = (): void => {
  Linking.openURL(OFFICIAL_DOWNLOAD_URL).catch((err) => {
    console.warn('Failed to open official download page:', err);
  });
};

