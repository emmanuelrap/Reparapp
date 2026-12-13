import {focusAttentionFeedback} from './attention-feedback';

// A local storage error takes priority over an unconfirmed result or success.
export function focusSaveOutcome(options:{pending:boolean;error:string;storageError:string;feedbackId:string;storageId:string;headingId:string;generalError?:boolean},origin:Element|null,doc:Document){
 const id=options.storageError?options.storageId:options.error&&(options.pending||options.generalError)?options.feedbackId:!options.pending&&!options.error?options.headingId:null;
 return id?focusAttentionFeedback(doc.getElementById(id),origin,doc):false;
}
