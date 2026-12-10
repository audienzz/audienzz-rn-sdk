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

#import "RCTAnchorBannerViewManager.h"
#import "RCTAnchorBannerView.h"
#import <React/RCTUIManager.h>

@implementation RCTAnchorBannerViewManager

RCT_EXPORT_MODULE(RNAnchorBanner)

- (UIView *)view {
  return [[RCTAnchorBannerView alloc] init];
}

RCT_EXPORT_VIEW_PROPERTY(adConfigId, NSString)
RCT_EXPORT_VIEW_PROPERTY(pageKey, NSString)
RCT_EXPORT_VIEW_PROPERTY(position, NSString)
RCT_EXPORT_VIEW_PROPERTY(controlStyle, NSString)
RCT_EXPORT_VIEW_PROPERTY(collapsible, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(collapsibleMaxPerSession, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(collapsibleMinIntervalSeconds, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(closeDuration, NSString)
RCT_EXPORT_VIEW_PROPERTY(showAfterScrollPoints, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(showAfterSeconds, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(colors, NSDictionary)
RCT_EXPORT_VIEW_PROPERTY(slotTargeting, NSDictionary)
RCT_EXPORT_VIEW_PROPERTY(onAdLoaded, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdFailedToLoad, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdSizeChanged, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdClicked, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdOpened, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdClosed, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onCollapseChanged, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onClose, RCTBubblingEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onInlineHeightChanged, RCTBubblingEventBlock)
// `inline` is a C keyword: the native property is `inlineMode`.
RCT_REMAP_VIEW_PROPERTY(inline, inlineMode, BOOL)

RCT_EXPORT_METHOD(setCollapsed:(nonnull NSNumber *)reactTag collapsed:(BOOL)collapsed) {
  dispatch_async(dispatch_get_main_queue(), ^{
    UIView *view = [self.bridge.uiManager viewForReactTag:reactTag];
    if ([view isKindOfClass:[RCTAnchorBannerView class]]) {
      [(RCTAnchorBannerView *)view setCollapsed:collapsed];
    }
  });
}

@end
