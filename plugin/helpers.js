'use strict';

/**
 * Pure helpers for the Expo config plugin. Kept free of any Expo import so they can be unit-tested
 * without Expo installed (this package does not depend on Expo).
 */

const fs = require('fs');
const path = require('path');

const IOS_SDK_GIT = 'https://github.com/audienzz/audienzz-ios-sdk.git';
const POD_MARKER = '# @audienzz/expo-plugin: AudienzziOSSDK';

/** Google's SKAdNetwork id plus the third-party buyers Google lists (same as the README). */
const DEFAULT_SKADNETWORK_IDS = [
  'cstr6suwn9',
  '4fzdc2evr5',
  '4pfyvq9l8r',
  '2fnua5tdw4',
  'ydx93a7ass',
  '5a6flpkh64',
  'p78axxw29g',
  'v72qych5uu',
  'ludvb6z3bs',
  'cp8zw746q7',
  '3sh42y64q3',
  'c6k4g5qg8m',
  's39g8k73mm',
  '3qy4746246',
  'f38h382jlk',
  'hs6bdukanm',
  'v4nxqhlyqp',
  'wzmmz9fp6w',
  'yclnxrl5pm',
  't38b2kh725',
].map((id) => `${id}.skadnetwork`);

/**
 * The iOS SDK version this package is built against, read from its own podspec
 * (`s.dependency 'AudienzziOSSDK', '~> 0.4.11'` → `0.4.11`), so the plugin never needs its own
 * version literal and always installs the tag the bridge was tested with.
 */
function bundledIosSdkVersion(
  podspecPath = path.join(__dirname, '..', 'audienzz.podspec')
) {
  const podspec = fs.readFileSync(podspecPath, 'utf8');
  const match = podspec.match(
    /dependency\s+['"]AudienzziOSSDK['"]\s*,\s*['"][~>=\s]*([0-9][0-9A-Za-z.-]*)['"]/
  );
  if (!match) {
    throw new Error(
      `[audienzz] Could not read the AudienzziOSSDK version from ${podspecPath}`
    );
  }
  return match[1];
}

/**
 * Adds (or updates) the `pod 'AudienzziOSSDK', :git => …, :tag => …` line inside the app target.
 * CocoaPods trunk is read-only since 2026-12-02, so the SDK can only come from its GitHub tag.
 * Idempotent: a second run replaces the marked line instead of adding another one.
 */
function addIosSdkPod(podfile, version) {
  const line = `  pod 'AudienzziOSSDK', :git => '${IOS_SDK_GIT}', :tag => '${version}' ${POD_MARKER}`;
  const lines = podfile.split('\n');
  const existing = lines.findIndex((l) => l.includes(POD_MARKER));
  if (existing >= 0) {
    lines[existing] = line;
    return lines.join('\n');
  }
  if (/^\s*pod\s+['"]AudienzziOSSDK['"]/m.test(podfile)) {
    // The app already pins the SDK itself: leave its choice alone.
    return podfile;
  }
  // Expo's Podfile: `target '<App>' do` … `use_expo_modules!` …; insert right after it.
  let anchor = lines.findIndex((l) => /^\s*use_expo_modules!/.test(l));
  if (anchor < 0)
    anchor = lines.findIndex((l) => /^\s*target\s+['"][^'"]+['"]\s+do/.test(l));
  if (anchor < 0) {
    throw new Error(
      '[audienzz] Could not find the app target in ios/Podfile to add AudienzziOSSDK'
    );
  }
  lines.splice(anchor + 1, 0, line);
  return lines.join('\n');
}

/** Sets the Info.plist keys the Google Mobile Ads SDK needs. Mutates and returns `plist`. */
function applyInfoPlist(plist, options) {
  const { iosAppId, userTrackingUsageDescription, skAdNetworkIds } = options;
  if (iosAppId) plist.GADApplicationIdentifier = iosAppId;
  if (userTrackingUsageDescription)
    plist.NSUserTrackingUsageDescription = userTrackingUsageDescription;
  const wanted = skAdNetworkIds || DEFAULT_SKADNETWORK_IDS;
  const items = Array.isArray(plist.SKAdNetworkItems)
    ? plist.SKAdNetworkItems
    : [];
  const present = new Set(
    items.map((i) => String(i.SKAdNetworkIdentifier).toLowerCase())
  );
  for (const id of wanted) {
    if (!present.has(id.toLowerCase()))
      items.push({ SKAdNetworkIdentifier: id });
  }
  plist.SKAdNetworkItems = items;
  return plist;
}

/** Sets or replaces one `<meta-data>` in the manifest's main application. Mutates `manifest`. */
function setApplicationMetaData(manifest, name, value) {
  const app = manifest.manifest.application && manifest.manifest.application[0];
  if (!app)
    throw new Error('[audienzz] AndroidManifest.xml has no <application>');
  app['meta-data'] = (app['meta-data'] || []).filter(
    (m) => m.$['android:name'] !== name
  );
  app['meta-data'].push({
    $: { 'android:name': name, 'android:value': value },
  });
  return manifest;
}

module.exports = {
  DEFAULT_SKADNETWORK_IDS,
  IOS_SDK_GIT,
  POD_MARKER,
  addIosSdkPod,
  applyInfoPlist,
  bundledIosSdkVersion,
  setApplicationMetaData,
};
