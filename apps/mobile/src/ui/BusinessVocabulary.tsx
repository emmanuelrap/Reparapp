import {createContext,useContext} from 'react';
import {sectorPreset,type RepairSector} from '../domain/repair-sectors';
export const BusinessVocabularyContext=createContext<RepairSector>('automotive');
export function useBusinessPreset(){return sectorPreset(useContext(BusinessVocabularyContext));}
