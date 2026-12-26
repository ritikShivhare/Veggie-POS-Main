import {createContext,useContext} from 'react';
import {planFor} from '../../../../shared/planCatalog';

export const PlanContext=createContext(planFor('free'));
export const usePlan=()=>useContext(PlanContext);
