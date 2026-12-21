import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import {Platform} from 'react-native';

// One phone = one notification entry. The phone's app-scoped ID (Android ID / iOS vendor
// ID) is hashed before it leaves the phone; the server only compares it.
let cached: Promise<string | undefined> | undefined;
export function phoneId(): Promise<string | undefined> {
  cached ??= (async () => {
    try {
      const raw = Platform.OS === 'android' ? Application.getAndroidId() : Platform.OS === 'ios' ? await Application.getIosIdForVendorAsync() : null;
      if (!raw) return undefined;
      return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, 'atl-phone:' + raw);
    } catch {
      return undefined;
    }
  })();
  return cached;
}
