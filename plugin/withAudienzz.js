'use strict';

/**
 * Expo config plugin for the Audienzz React Native SDK (`expo prebuild`).
 *
 * app.json:
 *   "plugins": [["audienzz", {
 *     "iosAppId": "ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy",
 *     "androidAppId": "ca-app-pub-xxxxxxxxxxxxxxxx~zzzzzzzzzz",
 *     "userTrackingUsageDescription": "…"            // optional, if the app asks for ATT
 *   }]]
 *
 * It adds the iOS SDK's Podfile line (GitHub tag; CocoaPods trunk is read-only), the Google Mobile
 * Ads app ids, and the SKAdNetwork ids. Optional: `iosSdkVersion` (a different iOS SDK tag),
 * `skAdNetworkIds` (replaces the default list of `xxx.skadnetwork` ids).
 */

const fs = require('fs');
const path = require('path');
const helpers = require('./helpers');

function loadConfigPlugins() {
  try {
    return require('expo/config-plugins');
  } catch (e) {
    try {
      return require('@expo/config-plugins');
    } catch (e2) {
      throw new Error(
        '[audienzz] The Expo config plugin needs the `expo` package (expo/config-plugins).'
      );
    }
  }
}

const withAudienzz = (config, props = {}) => {
  const { withAndroidManifest, withDangerousMod, withInfoPlist } =
    loadConfigPlugins();

  const options = props || {};
  if (!options.iosAppId) {
    console.warn(
      '[audienzz] `iosAppId` is not set: the Google Mobile Ads SDK crashes on iOS without GADApplicationIdentifier.'
    );
  }
  if (!options.androidAppId) {
    console.warn(
      '[audienzz] `androidAppId` is not set: the Google Mobile Ads SDK crashes on Android without com.google.android.gms.ads.APPLICATION_ID.'
    );
  }
  const iosSdkVersion = options.iosSdkVersion || helpers.bundledIosSdkVersion();

  config = withInfoPlist(config, (c) => {
    helpers.applyInfoPlist(c.modResults, options);
    return c;
  });

  config = withAndroidManifest(config, (c) => {
    if (options.androidAppId) {
      helpers.setApplicationMetaData(
        c.modResults,
        'com.google.android.gms.ads.APPLICATION_ID',
        options.androidAppId
      );
    }
    return c;
  });

  config = withDangerousMod(config, [
    'ios',
    (c) => {
      const podfilePath = path.join(
        c.modRequest.platformProjectRoot,
        'Podfile'
      );
      const podfile = fs.readFileSync(podfilePath, 'utf8');
      fs.writeFileSync(
        podfilePath,
        helpers.addIosSdkPod(podfile, iosSdkVersion)
      );
      return c;
    },
  ]);

  return config;
};

let pkg = { name: 'audienzz', version: 'unversioned' };
try {
  pkg = require('../package.json');
} catch (e) {
  // ignore
}

let exported = withAudienzz;
try {
  exported = loadConfigPlugins().createRunOncePlugin(
    withAudienzz,
    pkg.name,
    pkg.version
  );
} catch (e) {
  // Without Expo the plugin is never run; keep the plain function so a require() does not throw.
}
module.exports = exported;
