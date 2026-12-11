import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lanternhood.lastlantern',
  appName: 'The Last Lantern',
  webDir: 'dist',
  backgroundColor: '#090b12',
  android: {
    backgroundColor: '#090b12',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
