import { logger } from '../config/logger';
import { expireRecruitment } from '../modules/recruitment/posts/post.service';

export function startRecruitmentWorker() {
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{await expireRecruitment();}catch(error){
  const failure=error as {code?:string;errorCode?:string};
  const code=String(failure?.errorCode??failure?.code??'UNKNOWN').replace(/[^A-Za-z0-9_]/g,'').slice(0,80);
  logger.error('Recruitment expiry failed.',{code},['ENOTFOUND','EAI_AGAIN'].includes(code)?'Cannot resolve the database hostname. Check DB_HOST or the connection URL and network DNS. The job will retry on its next scheduled run.':'Check database connection and recruitment schema.');
 }finally{busy=false;}};
 const timer=setInterval(()=>void tick(),60000);timer.unref();void tick();
 return ()=>clearInterval(timer);
}
