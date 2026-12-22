const fs = require('fs');
const path = require('path');
const {
  POD_MARKER,
  addIosSdkPod,
  applyInfoPlist,
  bundledIosSdkVersion,
  setApplicationMetaData,
} = require('../helpers');

// Shape of the Podfile `expo prebuild` generates.
const EXPO_PODFILE = `require File.join(File.dirname(\`node --print "require.resolve('expo/package.json')"\`), "scripts/autolinking")

platform :ios, '15.1'

target 'exxpress' do
  use_expo_modules!

  config = use_native_modules!(config_command)
end
`;

describe('Expo config plugin helpers', () => {
  it('reads the iOS SDK version from the package podspec', () => {
    const version = bundledIosSdkVersion(
      path.join(__dirname, '..', '..', 'audienzz.podspec')
    );
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('adds the pod line inside the app target, once', () => {
    const once = addIosSdkPod(EXPO_PODFILE, '0.4.11');
    expect(once).toContain(
      "  pod 'AudienzziOSSDK', :git => 'https://github.com/audienzz/audienzz-ios-sdk.git', :tag => '0.4.11'"
    );
    const lines = once.split('\n');
    expect(lines.findIndex((l) => l.includes(POD_MARKER))).toBe(
      lines.findIndex((l) => l.includes('use_expo_modules!')) + 1
    );
    const twice = addIosSdkPod(once, '0.4.12');
    expect(twice.split(POD_MARKER).length).toBe(2);
    expect(twice).toContain(":tag => '0.4.12'");
    expect(twice).not.toContain(":tag => '0.4.11'");
  });

  it("leaves an app's own AudienzziOSSDK pod alone", () => {
    const own = EXPO_PODFILE.replace(
      'use_expo_modules!',
      "use_expo_modules!\n  pod 'AudienzziOSSDK', :path => '../sdk'"
    );
    expect(addIosSdkPod(own, '0.4.11')).toBe(own);
  });

  it('sets the Info.plist keys and merges SKAdNetwork ids without duplicates', () => {
    const plist = {
      SKAdNetworkItems: [
        { SKAdNetworkIdentifier: 'CSTR6SUWN9.skadnetwork' },
        { SKAdNetworkIdentifier: 'custom.skadnetwork' },
      ],
    };
    applyInfoPlist(plist, {
      iosAppId: 'ca-app-pub-1~2',
      userTrackingUsageDescription: 'Ads',
    });
    expect(plist.GADApplicationIdentifier).toBe('ca-app-pub-1~2');
    expect(plist.NSUserTrackingUsageDescription).toBe('Ads');
    const ids = plist.SKAdNetworkItems.map((i) =>
      i.SKAdNetworkIdentifier.toLowerCase()
    );
    expect(ids.filter((i) => i === 'cstr6suwn9.skadnetwork')).toHaveLength(1);
    expect(ids).toContain('custom.skadnetwork');
    // The 49 defaults (Google's id already present, upper-case) plus the app's own custom id.
    expect(ids.length).toBe(50);
  });

  it('uses the README iOS Setup SKAdNetwork list as its default', () => {
    const readme = fs.readFileSync(
      path.join(__dirname, '..', '..', 'README.md'),
      'utf8'
    );
    const setup = readme.slice(readme.indexOf('<key>SKAdNetworkItems</key>'));
    const readmeIds = [...new Set(setup.match(/[a-z0-9]+\.skadnetwork/g))];
    const plist = {};
    applyInfoPlist(plist, {});
    expect(plist.SKAdNetworkItems.map((i) => i.SKAdNetworkIdentifier)).toEqual(
      readmeIds
    );
  });

  it('rejects skAdNetworkIds that are not an array of strings', () => {
    expect(() =>
      applyInfoPlist({}, { skAdNetworkIds: 'a.skadnetwork' })
    ).toThrow(/array of strings/);
    expect(() => applyInfoPlist({}, { skAdNetworkIds: [1] })).toThrow(
      /array of strings/
    );
  });

  it('writes a repeated custom SKAdNetwork id once', () => {
    const plist = {};
    applyInfoPlist(plist, {
      skAdNetworkIds: ['a.skadnetwork', 'A.skadnetwork', 'b.skadnetwork'],
    });
    expect(plist.SKAdNetworkItems).toEqual([
      { SKAdNetworkIdentifier: 'a.skadnetwork' },
      { SKAdNetworkIdentifier: 'b.skadnetwork' },
    ]);
  });

  it('sets the Android app id meta-data, replacing an old value', () => {
    const manifest = {
      manifest: {
        application: [
          {
            '$': {},
            'meta-data': [
              {
                $: {
                  'android:name': 'com.google.android.gms.ads.APPLICATION_ID',
                  'android:value': 'old',
                },
              },
              { $: { 'android:name': 'other', 'android:value': 'x' } },
            ],
          },
        ],
      },
    };
    setApplicationMetaData(
      manifest,
      'com.google.android.gms.ads.APPLICATION_ID',
      'ca-app-pub-1~3'
    );
    const meta = manifest.manifest.application[0]['meta-data'];
    expect(meta).toHaveLength(2);
    expect(
      meta.find(
        (m) =>
          m.$['android:name'] === 'com.google.android.gms.ads.APPLICATION_ID'
      ).$['android:value']
    ).toBe('ca-app-pub-1~3');
  });
});
