import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const branches = [
  {
    key: 'bekasi',
    appId: 'com.naripo.bekasi',
    appName: 'Naripo Bekasi',
    url: 'https://naripo-bekasi.duckdns.org',
    icon: 'public/bekasi 512.png',
    apkName: 'Naripo-Bekasi.apk',
  },
  {
    key: 'sunter',
    appId: 'com.naripo.sunter',
    appName: 'Naripo Sunter',
    url: 'https://naripo-sunter.duckdns.org',
    icon: 'public/sunter 512.png',
    apkName: 'Naripo-Sunter.apk',
  },
  {
    key: 'pusat',
    appId: 'com.naripo.pusat',
    appName: 'Naripo Pusat',
    url: 'https://naripo-pusat.duckdns.org',
    icon: 'public/pusat 512.png',
    apkName: 'Naripo-Pusat.apk',
  },
  {
    key: 'tangerang',
    appId: 'com.naripo.tangerang',
    appName: 'Naripo Tangerang',
    url: 'https://naripo-tangerang.duckdns.org',
    icon: 'public/tangerang 512.png',
    apkName: 'Naripo-Tangerang.apk',
  },
];

const env = {
  ...process.env,
  JAVA_HOME: '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  ANDROID_HOME: path.join(process.env.HOME, 'Library/Android/sdk'),
  PATH: `/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin:${process.env.PATH}`,
};

fs.mkdirSync('assets', { recursive: true });
fs.mkdirSync('apk-output', { recursive: true });

for (const b of branches) {
  console.log(`\n=== Building ${b.appName} ===`);

  // 1. Update capacitor.config.ts
  const capConfig = `import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: '${b.appId}',
  appName: '${b.appName}',
  webDir: 'out',
  server: {
    url: '${b.url}',
    cleartext: false,
  },
};

export default config;
`;
  fs.writeFileSync('capacitor.config.ts', capConfig);

  // 2. Update applicationId di android/app/build.gradle
  const gradlePath = 'android/app/build.gradle';
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/applicationId\s+["'][^"']+["']/, `applicationId "${b.appId}"`);
  fs.writeFileSync(gradlePath, gradle);

  // 3. Update nama aplikasi di android/app/src/main/res/values/strings.xml
  const stringsPath = 'android/app/src/main/res/values/strings.xml';
  let strings = fs.readFileSync(stringsPath, 'utf8');
  strings = strings
    .replace(/<string name="app_name">.*?<\/string>/, `<string name="app_name">${b.appName}</string>`)
    .replace(/<string name="title_activity_main">.*?<\/string>/, `<string name="title_activity_main">${b.appName}</string>`);
  fs.writeFileSync(stringsPath, strings);

  // 4. Siapkan ikon 1024x1024 & generate resource Android
  execSync(`sips -z 1024 1024 "${b.icon}" --out assets/icon-only.png`, { stdio: 'inherit', env });
  execSync('npx @capacitor/assets generate --android', { stdio: 'inherit', env });

  // 5. Sync & Build APK
  execSync('npx cap sync android', { stdio: 'inherit', env });
  execSync('./gradlew assembleDebug', { cwd: 'android', stdio: 'inherit', env });

  // 6. Salin hasil APK dengan nama cabang
  fs.copyFileSync('android/app/build/outputs/apk/debug/app-debug.apk', path.join('apk-output', b.apkName));
  console.log(`Selesai: apk-output/${b.apkName}`);
}