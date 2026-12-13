import type {DocumentScope,PdfFile} from './document-pdf';
export interface DocumentRuntime{save(scope:DocumentScope,file:PdfFile):Promise<'download_requested'|'unconfirmed'|'cancelled'>}
