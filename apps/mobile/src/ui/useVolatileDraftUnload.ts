import {useCallback,useSyncExternalStore} from 'react';
import type {SettingsDrafts} from '../data/business-settings';
import {hasSettingsCopies,subscribeSettingsCopies} from '../data/settings-volatile-copy';
import type {DraftStore} from '../domain/draft';
import {hasReceptionCopies,subscribeReceptionCopies} from '../domain/reception-volatile-copy';
import {useUnsavedCopyUnloadGuard} from './useUnsavedCopyUnloadGuard';

// The caller owns both stores; neither capture nor identity is exposed to the listener.
export function useVolatileDraftUnload(settingsDrafts:SettingsDrafts,drafts:DraftStore){
 const subscribeSettings=useCallback((notify:()=>void)=>subscribeSettingsCopies(settingsDrafts,notify),[settingsDrafts]);
 const settingsSnapshot=useCallback(()=>hasSettingsCopies(settingsDrafts),[settingsDrafts]);
 const subscribeReception=useCallback((notify:()=>void)=>subscribeReceptionCopies(drafts,notify),[drafts]);
 const receptionSnapshot=useCallback(()=>hasReceptionCopies(drafts),[drafts]);
 const settings=useSyncExternalStore(subscribeSettings,settingsSnapshot,()=>false);
 const reception=useSyncExternalStore(subscribeReception,receptionSnapshot,()=>false);
 useUnsavedCopyUnloadGuard(settings||reception);
}
