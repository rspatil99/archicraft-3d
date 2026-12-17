import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.archicraft.homedesign3d',
  appName: 'ArchiCraft 3D',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#F4F2EC',
    webContentsDebuggingEnabled: true,
  },
};

export default config;
