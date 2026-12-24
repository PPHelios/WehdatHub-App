#import <React/RCTBridgeModule.h>

/// The live info about the next showing (src/nextShowing.ts); the work is in NextShowing.swift.
@interface RCT_EXTERN_MODULE(NextShowing, NSObject)
RCT_EXTERN_METHOD(show:(NSDictionary *)showing resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(end:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
@end
