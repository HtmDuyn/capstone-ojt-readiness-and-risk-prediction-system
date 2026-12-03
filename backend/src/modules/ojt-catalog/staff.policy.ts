import type { Actor } from '../../shared/actor.types';
import { inputError as invalid } from '../../shared/errors';

export function staff(actor:Actor){if(!['ADMIN','OJT_COORD'].includes(actor.roleCode))throw invalid('QHDN staff required.',403,'FORBIDDEN');}
