import {footprint} from './footprint.js';
import {createPairSolver} from '../geometry/pairSolver.js';

const solver=createPairSolver(footprint);
export const {pairGap,pairSweep}=solver;
export const pairVisits=()=>solver.visits;
