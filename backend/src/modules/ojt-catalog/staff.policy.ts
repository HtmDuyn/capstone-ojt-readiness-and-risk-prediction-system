import { invalid } from '../students/student.validation';
import type { Actor } from '../ojt-registration/window.types';

export function staff(actor:Actor){if(!['ADMIN','OJT_COORD'].includes(actor.roleCode))throw invalid('QHDN staff required.',403,'FORBIDDEN');}
