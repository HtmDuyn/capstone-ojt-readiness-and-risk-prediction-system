import { useEffect, useState } from 'react';
import { vietnamPlanningDate } from '@/utils/education/retakePlanning';

export function usePlanningDate() {
  const [today, setToday] = useState(vietnamPlanningDate);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const date = vietnamPlanningDate();
      setToday(date);
      const nextMidnight = Date.parse(`${date}T00:00:00+07:00`) + 86_400_000;
      timer = setTimeout(update, Math.max(100, nextMidnight - Date.now() + 100));
    };
    update();
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => { clearTimeout(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, []);
  return today;
}
