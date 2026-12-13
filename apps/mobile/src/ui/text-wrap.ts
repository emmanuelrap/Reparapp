import {Platform,type TextStyle} from 'react-native';

// Native text wraps by default; web also breaks unspaced user content.
export const longTextWrap=Platform.select({web:{overflowWrap:'anywhere'} as unknown as TextStyle,default:{}});
