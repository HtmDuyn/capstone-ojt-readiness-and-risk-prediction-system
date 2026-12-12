import type { Row } from '../ojt-registration/windows/window.types';
import { configs,type Resource } from './catalog.repository';

export function api(resource:Resource,r:Row):Row {
  const cfg=configs[resource],out:Row={id:r[cfg.id]};
  for(const [key,col] of Object.entries(cfg.fields)){
    let value=r[col];
    if(key.endsWith('Score')&&value!=null)value=Number(value);
    if(['startDate','endDate'].includes(key)&&value instanceof Date)value=`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
    out[key]=value;
  }
  if(resource==='positions'&&r.Occupied!==undefined)out.remainingSlots=Math.max(0,(r.Capacity??0)-r.Occupied);
  for(const key of ['studentCode','fullName','companyName','positionTitle','latestActivityAt','ojtSemesterId','studentId','companyId','positionId','student','company','position','academicSupervisor','evaluation','result','template','registration','assignment'])if(r[key]!==undefined)out[key]=r[key];
  return out;
}
