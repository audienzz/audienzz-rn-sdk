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

#import <GoogleMobileAds/GoogleMobileAds.h>
#import <AudienzziOSSDK/AudienzziOSSDK-Swift.h>
#import <React/RCTComponent.h>
#import <UIKit/UIKit.h>

/// Ties an AUAnchoredBannerView to the React tree. Docked, the view itself takes no space: while it
/// is in a window, the anchor is docked to the top of its view controller hierarchy. Inline, the
/// anchor lives in this view, which JS sizes from `onInlineHeightChanged`. Out of the window
/// (unmounted, or its screen pushed away), the anchor is removed.
@interface RCTAnchorBannerView : UIView <GADBannerViewDelegate>

@property(nonatomic, copy) NSString *adConfigId;
@property(nonatomic, copy) NSString *pageKey;
/// "bottom" / "top"; nil leaves it to the backend anchorConfig.
@property(nonatomic, copy) NSString *position;
/// "none" / "collapse" / "close"; nil leaves it to the backend anchorConfig.
@property(nonatomic, copy) NSString *controlStyle;
/// Boolean; nil leaves it to the backend anchorConfig.
@property(nonatomic, strong) NSNumber *collapsible;
/// Integer; nil leaves it to the backend anchorConfig.
@property(nonatomic, strong) NSNumber *collapsibleMaxPerSession;
/// Integer seconds; nil leaves it to the backend anchorConfig.
@property(nonatomic, strong) NSNumber *collapsibleMinIntervalSeconds;
/// "session", "page" or "<n>m|h|d"; nil leaves it to the backend anchorConfig.
@property(nonatomic, copy) NSString *closeDuration;
/// Points; nil leaves it to the backend anchorConfig.
@property(nonatomic, strong) NSNumber *showAfterScrollPoints;
/// Seconds; nil leaves it to the backend anchorConfig.
@property(nonatomic, strong) NSNumber *showAfterSeconds;
/// { background|hairline|tab|icon: { light, dark } } hex colors.
@property(nonatomic, copy) NSDictionary *colors;
/// Inline mode (JS prop `inline`): the anchor lives in this view instead of docking to the screen.
@property(nonatomic, assign) BOOL inlineMode;
/// Per-slot key-values ({ key: [values] }); applied in place, from the anchor's next auction.
@property(nonatomic, copy) NSDictionary *slotTargeting;

@property(nonatomic, copy) RCTBubblingEventBlock onAdLoaded;
@property(nonatomic, copy) RCTBubblingEventBlock onAdFailedToLoad;
@property(nonatomic, copy) RCTBubblingEventBlock onAdSizeChanged;
@property(nonatomic, copy) RCTBubblingEventBlock onAdClicked;
@property(nonatomic, copy) RCTBubblingEventBlock onAdOpened;
@property(nonatomic, copy) RCTBubblingEventBlock onAdClosed;
@property(nonatomic, copy) RCTBubblingEventBlock onCollapseChanged;
@property(nonatomic, copy) RCTBubblingEventBlock onClose;
@property(nonatomic, copy) RCTBubblingEventBlock onInlineHeightChanged;

- (void)setCollapsed:(BOOL)collapsed;

@end
