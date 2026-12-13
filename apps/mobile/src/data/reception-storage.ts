import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { ChunkStorage } from './chunk-storage';
import type { KeyValueStorage } from './storage';
export function createReceptionStorage(maxChunks = 200): KeyValueStorage {
  // Web captures survive reload in this tab only, not closing the tab.
  if (Platform.OS === 'web') return {
    async getItem(key) { return sessionStorage.getItem(key); },
    async setItem(key, value) { sessionStorage.setItem(key, value); },
    async removeItem(key) { sessionStorage.removeItem(key); },
  };
  return new ChunkStorage({ getItem: key => SecureStore.getItemAsync(key),
    setItem: (key, value) => SecureStore.setItemAsync(key, value), removeItem: key => SecureStore.deleteItemAsync(key) }, randomUUID, maxChunks);
}
