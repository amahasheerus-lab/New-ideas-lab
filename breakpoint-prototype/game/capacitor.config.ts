import type {CapacitorConfig} from '@capacitor/cli';

// Two apps from one Android project (PLAN.md items 17 and 18; scripts/android/build-apk.sh): by default the
// remote playtest app (the count build's four sites), and with BP_APP=game the game itself, every site.
const game = process.env.BP_APP === 'game';

const config: CapacitorConfig = game
  ? {appId: 'breakpoint.game', appName: 'BREAKPOINT', webDir: 'dist-app'}
  : {appId: 'breakpoint.playtest', appName: 'BREAKPOINT test', webDir: 'dist-android'};

export default config;
