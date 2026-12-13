import type {ShareFile} from '../domain/share-files';
import type {MessageScope} from './customer-message';
export type FileShareOutcome='unconfirmed'|'cancelled'|'downloaded';
export interface ShareRuntime{
 share(scope:MessageScope,file:ShareFile):Promise<FileShareOutcome>;
}
