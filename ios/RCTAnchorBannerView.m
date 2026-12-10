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

#import "RCTAnchorBannerView.h"
#import "RCTAudienzzViewUtils.h"
#import <React/RCTLog.h>

/// Props whose change needs the anchor docked again (a fresh ad); colors are applied in place.
static NSSet<NSString *> *RCTAnchorRedockProps(void) {
  static NSSet<NSString *> *props;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    props = [NSSet setWithArray:@[ @"adConfigId", @"pageKey", @"position", @"controlStyle", @"collapsible",
                                        @"collapsibleMaxPerSession", @"collapsibleMinIntervalSeconds",
                                        @"closeDuration", @"showAfterScrollPoints", @"showAfterSeconds",
                                        @"inlineMode", @"inline" ]];
  });
  return props;
}

@interface RCTAnchorBannerView ()
@property(nonatomic, strong) AUAnchoredBannerView *anchor;
@end

@implementation RCTAnchorBannerView

- (instancetype)initWithFrame:(CGRect)frame {
  self = [super initWithFrame:frame];
  if (self) {
    self.userInteractionEnabled = NO;
  }
  return self;
}

- (void)dealloc {
  [_anchor detach];
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps {
  NSSet *changed = [NSSet setWithArray:changedProps];
  if (self.anchor != nil && [changed intersectsSet:RCTAnchorRedockProps()]) {
    [self removeAnchor];
  }
  if (self.anchor != nil && [changed containsObject:@"colors"]) {
    [self applyColorsTo:self.anchor];
    [self.anchor applyAppearance];
  }
  [self dockIfPossible];
}

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (self.window != nil) {
    [self dockIfPossible];
  } else {
    // Unmounted, or the screen holding it left the window (a native stack pushed another one).
    [self removeAnchor];
  }
}

- (void)setCollapsed:(BOOL)collapsed {
  [self.anchor setCollapsed:collapsed animated:YES];
}

- (void)setSlotTargeting:(NSDictionary *)slotTargeting {
  _slotTargeting = [slotTargeting copy];
  // No re-dock: the anchor keeps its banner, which uses the keys from its next auction.
  [RCTAudienzzViewUtils applySlotTargeting:_slotTargeting toOwner:self.anchor.banner];
}

#pragma mark - Docking

/// "session" | "page" | "<n>m|h|d" (case-insensitive); anything else leaves the backend/SDK value.
- (void)applyCloseDurationTo:(AUAnchoredBannerView *)anchor {
  NSString *raw = [[self.closeDuration stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet]
      lowercaseString];
  if (raw.length == 0) {
    return;
  }
  if ([raw isEqualToString:@"session"]) {
    anchor.closeDuration = AUAnchoredBannerCloseDurationSession;
    return;
  }
  if ([raw isEqualToString:@"page"]) {
    anchor.closeDuration = AUAnchoredBannerCloseDurationPage;
    return;
  }
  unichar unit = [raw characterAtIndex:raw.length - 1];
  double factor = unit == 'm' ? 60 : unit == 'h' ? 3600 : unit == 'd' ? 86400 : 0;
  NSString *number = [raw substringToIndex:raw.length - 1];
  NSScanner *scanner = [NSScanner scannerWithString:number];
  NSInteger n = 0;
  if (factor == 0 || ![scanner scanInteger:&n] || !scanner.isAtEnd || n <= 0) {
    return;
  }
  anchor.closeDurationSeconds = n * factor;
  anchor.closeDuration = AUAnchoredBannerCloseDurationTimed;
}

- (void)dockIfPossible {
  if (self.anchor != nil || self.window == nil) return;
  if (self.adConfigId.length == 0) {
    RCTLogError(@"[RCTAnchorBannerView] adConfigId is required");
    return;
  }
  UIViewController *host = [self hostViewController];
  if (host == nil) return;

  AUAnchoredBannerView *anchor = [[AUAnchoredBannerView alloc] initWithAdConfigId:self.adConfigId];
  // Only what the app set: an unset property leaves the value to the backend anchorConfig.
  if ([self.position isEqualToString:@"top"]) {
    anchor.position = AUAnchoredBannerPositionTop;
  } else if ([self.position isEqualToString:@"bottom"]) {
    anchor.position = AUAnchoredBannerPositionBottom;
  }
  if ([self.controlStyle isEqualToString:@"none"]) {
    anchor.controlStyle = AUAnchoredBannerControlStyleNone;
  } else if ([self.controlStyle isEqualToString:@"collapse"]) {
    anchor.controlStyle = AUAnchoredBannerControlStyleCollapse;
  } else if ([self.controlStyle isEqualToString:@"close"]) {
    anchor.controlStyle = AUAnchoredBannerControlStyleClose;
  }
  if (self.collapsible != nil) {
    anchor.collapsible = self.collapsible.boolValue;
  }
  if (self.collapsibleMaxPerSession != nil) {
    anchor.collapsibleMaxPerSession = MAX(0, self.collapsibleMaxPerSession.integerValue);
  }
  if (self.collapsibleMinIntervalSeconds != nil) {
    anchor.collapsibleMinIntervalSeconds = MAX(0, self.collapsibleMinIntervalSeconds.integerValue);
  }
  [self applyCloseDurationTo:anchor];
  if (self.showAfterScrollPoints != nil) {
    anchor.showAfterScrollPoints = MAX(0, self.showAfterScrollPoints.doubleValue);
  }
  if (self.showAfterSeconds != nil) {
    anchor.showAfterSeconds = MAX(0, self.showAfterSeconds.doubleValue);
  }
  [self applyColorsTo:anchor];

  anchor.delegate = self;
  __weak RCTAnchorBannerView *weakSelf = self;
  anchor.banner.onAdSizeChanged = ^(CGSize size) {
    RCTAnchorBannerView *strongSelf = weakSelf;
    if (strongSelf == nil || size.width <= 0 || size.height <= 0 || !strongSelf.onAdSizeChanged) return;
    strongSelf.onAdSizeChanged(@{@"width" : @(size.width), @"height" : @(size.height)});
  };
  anchor.onCollapseChanged = ^(BOOL collapsed) {
    RCTAnchorBannerView *strongSelf = weakSelf;
    if (strongSelf.onCollapseChanged) strongSelf.onCollapseChanged(@{@"collapsed" : @(collapsed)});
  };
  anchor.onClose = ^{
    RCTAnchorBannerView *strongSelf = weakSelf;
    if (strongSelf.onClose) strongSelf.onClose(@{});
  };
  anchor.onInlineHeightChanged = ^(CGFloat height) {
    RCTAnchorBannerView *strongSelf = weakSelf;
    if (strongSelf.onInlineHeightChanged) strongSelf.onInlineHeightChanged(@{@"height" : @(height)});
  };
  // Must precede attach, which is where the ad joins the page.
  if (self.pageKey.length > 0) {
    [anchor.banner setScreen:self.pageKey];
  }
  // Before attach, so the first auction already carries them.
  [RCTAudienzzViewUtils applySlotTargeting:self.slotTargeting toOwner:anchor.banner];

  self.anchor = anchor;
  // Inline, taps reach the ad in this view; docked, this view is only a placeholder.
  self.userInteractionEnabled = self.inlineMode;
  if (self.inlineMode) {
    [anchor attachInlineTo:self rootViewController:host];
  } else {
    [anchor attachTo:host];
  }
}

- (void)removeAnchor {
  AUAnchoredBannerView *anchor = self.anchor;
  self.anchor = nil;
  anchor.delegate = nil;
  anchor.onCollapseChanged = nil;
  anchor.onClose = nil;
  anchor.onInlineHeightChanged = nil;
  [anchor detach];
  if (self.inlineMode && self.onInlineHeightChanged) self.onInlineHeightChanged(@{@"height" : @0});
}

/// The top of the view-controller hierarchy this view is in: the window's root view controller,
/// or the presented one when the view is inside a modal. Its additionalSafeAreaInsets reach every
/// child, so all screens below it make room for the anchor.
- (UIViewController *)hostViewController {
  UIResponder *responder = self;
  while (responder != nil && ![responder isKindOfClass:[UIViewController class]]) {
    responder = responder.nextResponder;
  }
  UIViewController *controller = (UIViewController *)responder;
  while (controller.parentViewController != nil) {
    controller = controller.parentViewController;
  }
  return controller ?: [RCTAudienzzViewUtils rootViewControllerForView:self];
}

- (void)applyColorsTo:(AUAnchoredBannerView *)anchor {
  AUAnchoredBannerAppearance *appearance = [AUAnchoredBannerAppearance new];
  appearance.backgroundColor = [self colorFor:@"background"];
  appearance.hairlineColor = [self colorFor:@"hairline"];
  appearance.tabBackgroundColor = [self colorFor:@"tab"];
  appearance.tabIconColor = [self colorFor:@"icon"];
  anchor.appearance = appearance;
}

- (UIColor *)colorFor:(NSString *)key {
  id pair = self.colors[key];
  if (![pair isKindOfClass:[NSDictionary class]]) return nil;
  id light = pair[@"light"];
  id dark = pair[@"dark"];
  return [AUAnchoredBannerAppearance dynamicWithLight:[light isKindOfClass:[NSString class]] ? light : nil
                                                 dark:[dark isKindOfClass:[NSString class]] ? dark : nil];
}

#pragma mark - GADBannerViewDelegate

- (void)bannerViewDidReceiveAd:(GADBannerView *)bannerView {
  if (self.onAdLoaded) {
    self.onAdLoaded(@{
      @"width" : @(bannerView.adSize.size.width),
      @"height" : @(bannerView.adSize.size.height)
    });
  }
}

- (void)bannerView:(GADBannerView *)bannerView didFailToReceiveAdWithError:(NSError *)error {
  if (self.onAdFailedToLoad) {
    self.onAdFailedToLoad(@{@"code" : @(error.code), @"message" : error.localizedDescription ?: @""});
  }
}

- (void)bannerViewDidRecordClick:(GADBannerView *)bannerView {
  if (self.onAdClicked) self.onAdClicked(@{});
}

- (void)bannerViewWillPresentScreen:(GADBannerView *)bannerView {
  if (self.onAdOpened) self.onAdOpened(@{});
}

- (void)bannerViewDidDismissScreen:(GADBannerView *)bannerView {
  if (self.onAdClosed) self.onAdClosed(@{});
}

@end
