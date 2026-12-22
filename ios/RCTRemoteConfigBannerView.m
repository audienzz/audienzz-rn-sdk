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

#import "RCTRemoteConfigBannerView.h"
#import "RCTAudienzzViewUtils.h"
#import <React/RCTLog.h>

@interface RCTRemoteConfigBannerView ()
/// The placement the current owner was built for. A prop change that does not change it reuses
/// the owner, so the SDK can recognise the repeat instead of building a second banner.
@property(nonatomic, copy) NSString *loadedAdConfigId;
/// Publisher state requested before the owner existed. `didSetProps` defers creation until the
/// view has a width, so a command can legitimately arrive while `auRemoteConfigBannerView` is
/// still nil — and messaging nil silently drops it.
@property(nonatomic, assign) BOOL pendingPublisherStop;
@property(nonatomic, assign) BOOL pendingHostCover;
/// `createAd` ran and `internalCreateAd` has not yet: waiting for the view's first width.
@property(nonatomic, assign) BOOL createPending;
@end

@implementation RCTRemoteConfigBannerView {
  AUAdRequestContext *_requestContext;
  RCTBubblingEventBlock _onAdLoaded;
  RCTBubblingEventBlock _onAdFailedToLoad;
  RCTBubblingEventBlock _onAdClicked;
  RCTBubblingEventBlock _onAdOpened;
  RCTBubblingEventBlock _onAdClosed;
}

- (instancetype)init {
  self = [super init];
  if (self) {
    // Google draws a new creative at its own size before this host learns the size to show: while
    // the SDK holds GAM's size back to find the Prebid creative's (up to 1 s), and for the trip
    // through JS that resizes this host. Unclipped, a taller creative drew over the content below
    // meanwhile (ad grown, the next view not yet moved). Clipped, the slot changes size in one step,
    // together with the content after it.
    self.clipsToBounds = YES;
  }
  return self;
}

- (void)setSlotTargeting:(NSDictionary *)slotTargeting {
  _slotTargeting = [slotTargeting copy];
  // Applies from the ad's next auction; no reload. Before the owner exists, internalCreateAd applies it.
  [RCTAudienzzViewUtils applySlotTargeting:_slotTargeting toOwner:self.auRemoteConfigBannerView];
}

- (void)setAdConfigId:(NSString *)adConfigId {
  _adConfigId = adConfigId;
  self.propsChanged = YES;
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps {
  if (self.propsChanged) {
    // Reserve in React's mount order, before asynchronous configuration/setup work.
    if (!_requestContext) {
      _requestContext = [AUAdRequestContext forSlot:[self requestSlotIdentifier] pageKey:self.pageKey];
    }
    [self createAd];
  }
  self.propsChanged = NO;
}

// The SDK hands back the same request context for the same identifier until the page ends. Keyed by
// (page, slotKey), an unmount and remount of one slot is one slot: same au_slot, and
// hb_refresh_count continues. Without a slotKey every native view is a slot of its own.
- (NSString *)requestSlotIdentifier {
  if (self.slotKey.length == 0) return NSUUID.UUID.UUIDString;
  return [NSString stringWithFormat:@"rn:%@:%@", self.pageKey ?: @"", self.slotKey];
}

/// Creates the ad as soon as the view has been laid out with a width (`loadIn:` reads the slot
/// width for sizing and `au_bp`), on a later main-queue turn so every prop of the same commit has
/// landed. This used to wait on a semaphore that nothing had signalled for a new view, so every
/// banner sat out the full 1 s timeout before its first auction.
- (void)createAd {
  self.createPending = YES;
  [self schedulePendingCreate];
  // A host that never gets a width (a collapsed slot) still creates, as it did after the old 1 s
  // timeout; a no-op when the create already ran. Weak: a pending create must not extend the
  // lifetime of the host and its displayed banner.
  __weak typeof(self) weakSelf = self;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1 * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
                   [weakSelf runPendingCreate];
                 });
}

- (void)layoutSubviews {
  [super layoutSubviews];
  [self schedulePendingCreate];
}

/// Queues the pending create once the view has a width. Not run inside layout: `loadIn:` adds the
/// banner to this view.
- (void)schedulePendingCreate {
  if (!self.createPending || self.bounds.size.width <= 0) return;
  __weak typeof(self) weakSelf = self;
  dispatch_async(dispatch_get_main_queue(), ^{
    RCTRemoteConfigBannerView *strongSelf = weakSelf;
    if (strongSelf.bounds.size.width > 0) [strongSelf runPendingCreate];
  });
}

/// Runs the pending create once; later calls for the same request are no-ops.
- (void)runPendingCreate {
  if (!self.createPending) return;
  self.createPending = NO;
  [self internalCreateAd];
}

- (void)internalCreateAd {
  if (!self.adConfigId) {
    RCTLogError(@"[RCTRemoteConfigBannerView] adConfigId is required");
    if (self->_onAdFailedToLoad) {
      self->_onAdFailedToLoad(
          @{@"code" : @(-1), @"message" : @"adConfigId is required"});
    }
    return;
  }

  // didSetProps fires on every prop change, and each run used to allocate another owner while
  // its predecessor's banner stayed in this view's subviews — still registered with the page
  // coordinator and still refreshing. Reuse the owner for the same placement (the SDK coalesces
  // the repeat), and destroy it before switching to a different one.
  if (self.auRemoteConfigBannerView != nil &&
      ![self.loadedAdConfigId isEqualToString:self.adConfigId]) {
    [self.auRemoteConfigBannerView destroy];
    self.auRemoteConfigBannerView = nil;
  }
  if (self.auRemoteConfigBannerView == nil) {
    self.auRemoteConfigBannerView =
        [[AURemoteConfigBannerView alloc] initWithAdConfigId:self.adConfigId];
    if (!_requestContext) _requestContext = [AUAdRequestContext new];
    self.auRemoteConfigBannerView.requestContext = _requestContext;
    self.loadedAdConfigId = self.adConfigId;
    // Before loadIn:, so the first auction already carries them.
    [RCTAudienzzViewUtils applySlotTargeting:self.slotTargeting toOwner:self.auRemoteConfigBannerView];
    // React Native sizes this view (Yoga, from onAdSizeChanged below), so the SDK must constrain
    // only the banner inside it. Older SDKs lack the switch and keep their container constraints.
    if ([self.auRemoteConfigBannerView respondsToSelector:@selector(setHostSizesContainer:)]) {
      [self.auRemoteConfigBannerView setValue:@YES forKey:@"hostSizesContainer"];
    }
    // The size the slot shows, including the Prebid creative's when GAM served a bid through a
    // creative of another size. GAM's own size callback (adSizeDelegate) reports GAM's size and,
    // forwarded after this one, would undo that correction; this view is deliberately not one.
    __weak RCTRemoteConfigBannerView *weakSelf = self;
    self.auRemoteConfigBannerView.onAdSizeChanged = ^(CGSize size) {
      RCTRemoteConfigBannerView *strongSelf = weakSelf;
      if (strongSelf == nil || size.width <= 0 || size.height <= 0 || !strongSelf.onAdSizeChanged) return;
      strongSelf.onAdSizeChanged(@{@"width" : @(size.width), @"height" : @(size.height)});
    };
  }

  // Must precede loadIn:, which is where the ad joins the current page.
  if (self.pageKey != nil) {
    [self.auRemoteConfigBannerView setScreen:self.pageKey];
  }

  UIViewController *rootViewController = [RCTAudienzzViewUtils rootViewControllerForView:self];

  // Before loadIn:, which is where the owner builds the banner and it can request.
  [self applyPendingPublisherState];

  [self.auRemoteConfigBannerView loadIn:self
                                  width:self.bounds.size.width
                                 height:self.bounds.size.height
                     rootViewController:rootViewController
                               delegate:self];
}

/// React Native releases the view when the component unmounts; Android already tears the
/// placement down in onDropViewInstance, and iOS had no equivalent at all.
- (void)dealloc {
  [_auRemoteConfigBannerView destroy];
}

- (void)reloadIfVisible {
  // Force a fresh auction now — but only when on screen. The pageImpression
  // broadcast reaches every mounted banner, including those on inactive
  // (kept-mounted) screens; skip those so we don't burn an auction.
  if (self.window == nil || self.isHidden || self.alpha < 0.01) {
    return;
  }
  CGRect frameInWindow = [self convertRect:self.bounds toView:nil];
  if (!CGRectIntersectsRect(frameInWindow, self.window.bounds)) {
    return;
  }
  [self.auRemoteConfigBannerView reloadAd];
}

- (void)stopAutoRefresh {
  self.pendingPublisherStop = YES;
  [self.auRemoteConfigBannerView stopAutoRefresh];
}

- (void)resumeAutoRefresh {
  self.pendingPublisherStop = NO;
  [self.auRemoteConfigBannerView resumeAutoRefresh];
}

/// Replays whatever the host asked for before the owner existed. The stop goes on first, before
/// loadIn: can request.
- (void)applyPendingPublisherState {
  if (self.pendingPublisherStop) {
    [self.auRemoteConfigBannerView stopAutoRefresh];
  }
  if (self.pendingHostCover) {
    [self.auRemoteConfigBannerView pauseSmartRefresh];
  }
}

/// A cover the SDK cannot infer — a pointer-transparent veil, a painted overlay. Current state, not
/// an event, and separate from the publisher pause: clearing one must not clear the other.
- (void)setCovered:(BOOL)covered {
  self.pendingHostCover = covered;
  if (covered) {
    [self.auRemoteConfigBannerView pauseSmartRefresh];
  } else {
    [self.auRemoteConfigBannerView resumeSmartRefresh];
  }
}

#pragma mark - Event Handlers

- (void)setOnAdLoaded:(RCTBubblingEventBlock)onAdLoaded {
  _onAdLoaded = onAdLoaded;
}

- (void)setOnAdFailedToLoad:(RCTBubblingEventBlock)onAdFailedToLoad {
  _onAdFailedToLoad = onAdFailedToLoad;
}

- (void)setOnAdClicked:(RCTBubblingEventBlock)onAdClicked {
  _onAdClicked = onAdClicked;
}

- (void)setOnAdOpened:(RCTBubblingEventBlock)onAdOpened {
  _onAdOpened = onAdOpened;
}

- (void)setOnAdClosed:(RCTBubblingEventBlock)onAdClosed {
  _onAdClosed = onAdClosed;
}

#pragma mark - GADBannerViewDelegate

- (void)bannerViewDidReceiveAd:(GADBannerView *)bannerView {
  if (_onAdLoaded) {
    _onAdLoaded(@{
      @"width" : @(bannerView.adSize.size.width),
      @"height" : @(bannerView.adSize.size.height)
    });
  }
}

- (void)bannerView:(GADBannerView *)bannerView
    didFailToReceiveAdWithError:(NSError *)error {
  if (_onAdFailedToLoad) {
    _onAdFailedToLoad(
        @{@"code" : @(error.code), @"message" : [error localizedDescription]});
  }
}

- (void)bannerViewDidRecordClick:(GADBannerView *)bannerView {
  if (_onAdClicked) {
    _onAdClicked(@{});
  }
}

- (void)bannerViewWillPresentScreen:(GADBannerView *)bannerView {
  if (_onAdOpened) {
    _onAdOpened(@{});
  }
}

- (void)bannerViewDidDismissScreen:(GADBannerView *)bannerView {
  if (_onAdClosed) {
    _onAdClosed(@{});
  }
}

@end
