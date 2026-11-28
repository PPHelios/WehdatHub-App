#import <React/RCTBridgeModule.h>
#import <ContactsUI/ContactsUI.h>

/// Opens the system contact picker (CNContactPickerViewController). No contacts permission is needed for it.
@interface ContactPicker : NSObject <RCTBridgeModule, CNContactPickerDelegate>
@end

@implementation ContactPicker {
  RCTPromiseResolveBlock _resolve;
  RCTPromiseRejectBlock _reject;
}

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup { return YES; }

RCT_EXPORT_METHOD(pickContact:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_resolve) {
      reject(@"busy", @"A contact picker is already open", nil);
      return;
    }
    UIViewController *top = [self topViewController];
    if (!top) {
      reject(@"no_screen", @"No screen to open the contact picker from", nil);
      return;
    }
    self->_resolve = resolve;
    self->_reject = reject;
    CNContactPickerViewController *picker = [CNContactPickerViewController new];
    picker.delegate = self;
    picker.displayedPropertyKeys = @[CNContactPhoneNumbersKey];
    // Only people with a number can be picked. One-number contacts are picked at once; multi-number ones show the numbers.
    picker.predicateForEnablingContact = [NSPredicate predicateWithFormat:@"phoneNumbers.@count > 0"];
    picker.predicateForSelectionOfContact = [NSPredicate predicateWithFormat:@"phoneNumbers.@count == 1"];
    [top presentViewController:picker animated:YES completion:nil];
  });
}

- (void)contactPicker:(CNContactPickerViewController *)picker didSelectContact:(CNContact *)contact {
  [self finishWithContact:contact phone:contact.phoneNumbers.firstObject.value.stringValue];
}

- (void)contactPicker:(CNContactPickerViewController *)picker didSelectContactProperty:(CNContactProperty *)property {
  NSString *phone = [property.value isKindOfClass:[CNPhoneNumber class]] ? ((CNPhoneNumber *)property.value).stringValue : nil;
  [self finishWithContact:property.contact phone:phone];
}

- (void)contactPickerDidCancel:(CNContactPickerViewController *)picker {
  RCTPromiseResolveBlock resolve = _resolve;
  _resolve = nil;
  _reject = nil;
  if (resolve) resolve(nil);
}

- (void)finishWithContact:(CNContact *)contact phone:(NSString *)phone {
  RCTPromiseResolveBlock resolve = _resolve;
  RCTPromiseRejectBlock reject = _reject;
  _resolve = nil;
  _reject = nil;
  if (!resolve) return;
  if (phone.length == 0) {
    reject(@"no_phone", @"The contact has no number", nil);
    return;
  }
  NSString *name = [CNContactFormatter stringFromContact:contact style:CNContactFormatterStyleFullName] ?: @"";
  resolve(@{@"name": [name stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet],
            @"phone": [phone stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]});
}

/// The view controller on screen, so the picker opens above any sheet already showing.
- (UIViewController *)topViewController {
  UIWindow *keyWindow = nil;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]] || scene.activationState != UISceneActivationStateForegroundActive) continue;
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      if (window.isKeyWindow) keyWindow = window;
    }
  }
  UIViewController *top = keyWindow.rootViewController;
  while (top.presentedViewController) top = top.presentedViewController;
  return top;
}

@end
