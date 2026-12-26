#import <React/RCTBridgeModule.h>
@import FBSDKCoreKit;

@interface WHMetaEvents : NSObject <RCTBridgeModule>
@end

@implementation WHMetaEvents

RCT_EXPORT_MODULE(MetaEvents)

+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(signedUp)
{
  // The SDK is only started when the build has a client token (AppDelegate).
  NSString *token = [NSBundle.mainBundle objectForInfoDictionaryKey:@"FacebookClientToken"];
  if (token.length == 0 || [token hasPrefix:@"$("]) return;
  [FBSDKAppEvents.shared logEvent:FBSDKAppEventNameCompletedRegistration];
}

@end
