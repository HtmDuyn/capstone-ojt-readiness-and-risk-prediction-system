import { pool } from '../../../config/database';
import { logger } from '../../../config/logger';
import { writeTransaction } from '../../../database/write-transaction';
import * as recruitmentRepo from './enterprise-recruitment.repository';

// Operates exclusively on posts explicitly submitted through the enterprise API.
export async function advanceEnterpriseRecruitment() {
  try { return await writeTransaction(async c => {
    let carried=0;
    if(await recruitmentRepo.carryForwardAvailable(c)){
      const windows=await recruitmentRepo.openPostingWindows(c);
      for(const w of windows)carried+=await recruitmentRepo.carryForwardPosts(c,w.WindowID);
    }
    return await recruitmentRepo.advanceRecruitment(c)+carried;
  }, undefined, {advisoryLock:'academic-calendar',lockMode:'try'}); }
  catch (error) {
    if ((error as { code?: string }).code === '55P03') return 0;
    throw error;
  }
}

let stopWorker: (() => void) | undefined;

export function startEnterpriseRecruitmentWorker() {
  if (stopWorker) return stopWorker;
  if (!pool || process.env.ENTERPRISE_RECRUITMENT_WORKER_ENABLED === 'false') return () => {};
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await advanceEnterpriseRecruitment(); }
    catch (error) { logger.error('Enterprise recruitment continuation failed.',error instanceof Error ? error.message : 'Unknown error'); }
    finally { busy = false; }
  },60000);
  timer.unref();
  const stop = () => {
    if (stopWorker !== stop) return;
    clearInterval(timer);
    process.removeListener('SIGTERM',stop);
    process.removeListener('SIGINT',stop);
    process.removeListener('beforeExit',stop);
    stopWorker = undefined;
  };
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
  process.once('beforeExit',stop);
  stopWorker = stop;
  return stop;
}
