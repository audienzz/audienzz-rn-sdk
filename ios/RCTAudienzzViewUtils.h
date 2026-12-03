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

#import <UIKit/UIKit.h>

@interface RCTAudienzzViewUtils : NSObject

/// Returns the root view controller of the app's key window using the scene API (iOS 13+),
/// falling back to the app delegate's window. Replaces the fragile
/// `[[[[UIApplication sharedApplication] delegate] window] rootViewController]` pattern, which
/// returns nil on scene-based apps whose delegate has no `window`.
+ (UIViewController *_Nullable)currentRootViewController;

/// Prefer the window that actually contains the ad in multi-window apps.
+ (UIViewController *_Nullable)rootViewControllerForView:(UIView *_Nonnull)view;

/// Replaces the app's per-slot key-values on a native ad (`AURemoteConfigBannerView`,
/// `AURemoteConfigInterstitial`) with `targeting` (key -> list of values; nil clears). A native SDK
/// without per-slot key-values ignores it, so the bridge runs against older native releases too.
+ (void)applySlotTargeting:(NSDictionary *_Nullable)targeting toOwner:(id _Nullable)owner;

@end
