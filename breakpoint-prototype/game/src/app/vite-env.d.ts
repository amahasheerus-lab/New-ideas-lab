/// <reference types="vite/client" />

/** Set by vite.config.ts: true only in the playtest build (`npm run build:playtest`). It decides, at build time, whether the test hook and the playtest modules exist. */
declare const __BP_PLAYTEST__: boolean;
/** Set by vite.config.ts: true only in the look review build (`npm run build:review`): no test hook, bundled fonts, a look picker. */
declare const __BP_REVIEW__: boolean;
/** Set by vite.config.ts: true only in the remote playtest build for the Android test app (`npm run build:android`), where __BP_PLAYTEST__ is true too. */
declare const __BP_REMOTE__: boolean;
/** Set by vite.config.ts: names the build in every playtest session's first event. */
declare const __BP_BUILD_ID__: string;

/** Font packages are CSS only; the playtest build bundles them so it needs no third-party font host. */
declare module '@fontsource/*';
