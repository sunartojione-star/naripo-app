import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.naripo.bekasi',
  appName: 'Niaga Bekasi',
  webDir: 'out',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;