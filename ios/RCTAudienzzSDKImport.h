//
//  RCTAudienzzSDKImport.h
//
//  The Swift interface of AudienzziOSSDK, however the app links its pods.
//
//  With `use_frameworks!` (this repo's example) the generated header is reachable as
//  <AudienzziOSSDK/AudienzziOSSDK-Swift.h>. Apps that build pods as static libraries, the default
//  for Expo / `expo prebuild` and React Native templates, have no such path; there CocoaPods hands
//  this pod the SDK's module map, so the module import works instead.
//

#pragma once

#if __has_include(<AudienzziOSSDK/AudienzziOSSDK-Swift.h>)
#import <AudienzziOSSDK/AudienzziOSSDK-Swift.h>
#else
@import AudienzziOSSDK;
#endif
