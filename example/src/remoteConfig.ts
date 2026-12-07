// Keep the endpoint, publisher and placements together: IDs belong to one environment.
// Android SDK 0.3.3 fetches remote config from production only. Publisher 81 and placements
// 118/192/267 exist on development and cannot be used with that released Android SDK.
//
// To reproduce a publisher's setup locally, copy this object, swap publisherId / ad config ids and
// set testTargeting to false (real demand instead of the GAM test line items). Don't commit it.
export const REMOTE_CONFIG = {
  url: 'https://api.adnz.co/api/ws-sdk-config/public/v1/',
  publisherId: '35',
  fixedBannerId: '46',
  adaptiveBannerId: '48',
  interstitialId: '47',
  // Publisher 35 has no ANCHORED placement yet: the anchor example docks the 300x250 / 320x50
  // banner at its served size. An ANCHORED config gets the large anchored size.
  anchorBannerId: '50',
  // Test harness (stress feed): 46/50 multi-size with 7 s refresh, 519 without refresh.
  stressIds: ['46', '50', '519'],
  // TEST=1 hits the GAM test line items, so every slot fills and OMID/Active View sessions exist.
  testTargeting: true,
};
