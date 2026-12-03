import { randomUUID } from 'node:crypto';
import { invalid } from '../students/student.validation';
import { JOB_SCHEMA_VERSION, type JobSource } from './job-extraction.schema';
import { extractJob, jobProviderConfig, JobExtractionError } from './claude-job';

// Read-only snapshots: never change the existing post/position publication workflow.
// Hash the canonical JSON in PostgreSQL so all workers use the same content version.
import { expireJobExtractionLeases, nextJobExtractionCandidate, claimJobExtraction, finishJobExtraction } from './job-extraction.repository';
export { jobSourceCte } from './job-extraction.repository';

async function guarded<T>(work: () => Promise<T>) {
  try { return await work(); }
  catch (error: any) {
    if (error.code === '42P01' || error.code === '42703') throw invalid('Database chưa đồng bộ schema trích xuất tin tuyển dụng. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.', 503, 'JOB_EXTRACTION_MIGRATION_REQUIRED');
    throw error;
  }
}

export async function processJobExtraction() {
  const provider = jobProviderConfig();
  return guarded(async () => {
    // Recover a crashed final attempt even when no other candidate is available.
    await expireJobExtractionLeases();
    const candidate = await nextJobExtractionCandidate(JOB_SCHEMA_VERSION, provider.model);
    if (!candidate) return null;
    const token = randomUUID();
    const claim = await claimJobExtraction(candidate.PostID, candidate.hash, JOB_SCHEMA_VERSION, provider.model, token);
    if (!claim) return null; // Another server claimed the same snapshot.
    let profile: Awaited<ReturnType<typeof extractJob>> | null = null;
    let failure: string | null = null;
    try { profile = await extractJob(candidate.source as JobSource, provider); }
    catch (error) { failure = error instanceof JobExtractionError ? error.code : 'JOB_EXTRACTION_FAILED'; }
    // Do not publish results for a source edited, closed or archived while Claude ran.
    const saved = await finishJobExtraction(claim.ExtractionID, candidate.PostID, candidate.hash, profile, failure, token);
    return { postId: candidate.PostID, status: saved?.Status ?? 'SUPERSEDED', errorCode: failure };
  });
}
