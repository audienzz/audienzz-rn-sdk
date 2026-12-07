/*
 Copyright 2025 Audienzz AG

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

 http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License.

 */

#import "RCTOriginalView.h"
#import <AudienzziOSSDK/AudienzziOSSDK-Swift.h>
#import <React/RCTComponent.h>

@interface RCTRemoteConfigBannerView : RCTOriginalView

@property(nonatomic, strong) NSString *adConfigId;
@property(nonatomic, strong) AURemoteConfigBannerView *auRemoteConfigBannerView;
// Route key reported to pageImpression when this ad mounted. Every React Native ad lives in the
// single host view controller, so the native page coordinator can't tell one route's ads from
// another's by host identity — this key is what it matches on instead.
@property(nonatomic, copy) NSString *pageKey;
/// Per-slot key-values (key -> list of values), applied to the owner whenever it changes.
@property(nonatomic, copy) NSDictionary *slotTargeting;
// Publisher's name for this slot within its page. Keys the request context together with pageKey,
// so a remount of the same slot on the same page keeps its au_slot and hb_refresh_count.
@property(nonatomic, copy) NSString *slotKey;
@property(nonatomic, copy) RCTBubblingEventBlock onAdSizeChanged;

- (void)reloadIfVisible;
- (void)stopAutoRefresh;
- (void)resumeAutoRefresh;
- (void)setCovered:(BOOL)covered;

@end
