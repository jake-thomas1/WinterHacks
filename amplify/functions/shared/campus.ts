import type { Campus } from '../../../packages/estimator/src/index.js';
import campusJson from '../../../config/campus.json';

/** The campus and grounds the backend computes for (same file the web app uses). */
export const campus = campusJson as unknown as Campus;
