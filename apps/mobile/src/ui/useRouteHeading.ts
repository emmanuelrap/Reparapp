import { useCallback, useId } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

// Route entry, not data completion or resizing, owns heading focus on web.
export function useRouteHeading() {
  const headingId=useId();
  useFocusEffect(useCallback(()=>{
    if(Platform.OS==='web')document.getElementById(headingId)?.focus();
  },[headingId]));
  return headingId;
}
