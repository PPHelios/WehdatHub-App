import { Share } from 'react-native';
import { copy } from '../src/clipboard';
import { useToastStore } from '../src/components/Toast';

// An older build that receives a JS update has no native clipboard: the library throws when it loads.
jest.mock('@react-native-clipboard/clipboard', () => { throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNCClipboard' could not be found"); });

test('without the native module copy opens the share sheet instead of crashing', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await copy('https://x/c/1', 'compare_link');
  expect(share).toHaveBeenCalledWith({ message: 'https://x/c/1' });
  expect(useToastStore.getState().text).toBeNull();
});
