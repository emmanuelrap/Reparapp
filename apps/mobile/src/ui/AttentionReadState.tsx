import {useCallback,useEffect,useId,useRef} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {AccessibilityInfo,Platform,View} from 'react-native';
import {DataState} from './components';
import {focusAttentionFeedback} from './attention-feedback';
import {RetryFocus} from './retry-focus';

// Persistent error target survives the retry button being removed during a read.
export function AttentionReadState({loading=false,retryPending=false,error='',onRetry,headingId,manageRetryFocus=true}:{loading?:boolean;retryPending?:boolean;error?:string;onRetry:()=>void;headingId:string;manageRetryFocus?:boolean}){
 const errorId=useId(),focus=useRef(new RetryFocus()).current,active=useRef(false);
 useFocusEffect(useCallback(()=>{active.current=true;return()=>{active.current=false;focus.cancel();};},[focus]));
 useEffect(()=>{
  if(!active.current)return;
  if(error&&!loading&&!retryPending&&Platform.OS==='ios')AccessibilityInfo.announceForAccessibility(error);
  if(!manageRetryFocus){focus.cancel();return;}
  const result=focus.settle(loading||retryPending,error);
  if(result&&Platform.OS==='web')focusAttentionFeedback(document.getElementById(result.failed?errorId:headingId),result.origin,document);
 },[loading,retryPending,error,errorId,headingId,focus,manageRetryFocus]);
 const retry=()=>{if(loading||retryPending)return;if(Platform.OS==='web'&&manageRetryFocus)focus.arm(document.activeElement,error);onRetry();};
 return <View nativeID={errorId} accessibilityLabel={error||undefined} style={!loading&&!error?{display:'none'}:undefined} {...(Platform.OS==='web'?{tabIndex:-1}:{})}><DataState loading={loading} error={error} onRetry={retry}/></View>;
}
