import {Platform} from 'react-native';
import {Text} from 'react-native-paper';
import {pendingTabWarning} from './draft-storage-copy';

export function PendingTabWarning(){return Platform.OS==='web'?<Text>{pendingTabWarning(Platform.OS)}</Text>:null;}
