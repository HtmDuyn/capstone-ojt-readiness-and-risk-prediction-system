import { CRITERIA, MATCHING_RUBRIC_VERSION } from "./matching-policy";
import { createHash } from "node:crypto";
import { readTransaction } from "../../../database/read-transaction";
import { preloadedReads } from "../../../database/preloaded-reads";
import * as opportunityRepo from "../../students/applications/job-application.repository";
import { type Actor } from "../../../shared/actor.types";
import {
  AI_MAINTENANCE_MESSAGE,
  isAiMaintenance,
} from "../../../shared/ai-maintenance";
import { inputError as invalid } from "../../../shared/errors";
import { inputObject, positiveId } from "../../../shared/validation/primitives";
import { JOB_SCHEMA_VERSION } from "../../recruitment/job-extraction/job-extraction.schema";
import { studentOpportunities } from "../../students/applications/job-application.service";
import { CV_SCHEMA_VERSION, validateCvProfile } from "../cv/cv-profile.schema";
import { ownStudent, type Row } from "../student-context.service";
import { currentAssessedCandidates } from "./matching-snapshot";
import { assessmentStore } from "./assessment-cache";
import { readMatchingWeights } from "./matching-settings.repository";
import { geminiConfig } from "../../../shared/gemini";
import {
  assessJobs,
  explainJobs,
  rankAssessments,
} from "./gemini-matching.provider";
import {
  matchingCvContext,
  findPostExtractionError,
  findPostExtractionsForMatches,
} from "./job-matching.repository";

const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

const aliases: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  reactjs: "react",
  nodejs: "node.js",
  postgres: "postgresql",
};

const skillKey = (value: string) =>
  aliases[normalize(value)] ?? normalize(value);

const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

async function snapshot(windowId: number, actor: Actor) {
  return readTransaction(async (c) => {
    const freshActor = { ...actor };
    const student = await ownStudent(c, freshActor);
    c = await preloadedReads(c, [
      probe => matchingCvContext(probe, student.StudentID, student.ProgramID, CV_SCHEMA_VERSION, process.env.GEMINI_MODEL?.trim() || null),
      probe => opportunityRepo.opportunityWindow(probe, windowId),
      probe => opportunityRepo.activeStudentForActor(probe, freshActor.studentId, freshActor.userId),
    ]);
    const context = await matchingCvContext(c, student.StudentID, student.ProgramID, CV_SCHEMA_VERSION, process.env.GEMINI_MODEL?.trim() || null);
    if (!context.cvFileId)
      throw invalid(
        "Hãy tải CV lên trước khi tìm vị trí phù hợp.",
        409,
        "MATCHING_CV_REQUIRED",
      );
    const cv = { id: context.cvFileId };
    const analysis = context;
    if (!analysis || analysis.Status !== "CONFIRMED")
      throw invalid(
        "Hãy đọc, kiểm tra và xác nhận CV hiện tại trước khi matching.",
        409,
        "MATCHING_CV_CONFIRMATION_REQUIRED",
      );
    const profile = validateCvProfile(analysis.Profile);
    // Send professional CV evidence and the official school major. Exclude PDF, contact fields, institutions, employer names and GPA.
    const professional = {
      officialMajor: context.SpecializationName ?? null,
      skills: profile.skills.map((s: Row) => ({
        name: s.name,
        category: s.category,
      })),
      projectTechnologies: [
        ...new Set(
          profile.projects.flatMap((p: Row) => p.technologies as string[]),
        ),
      ],
      experienceRoles: profile.experience.map((e: Row) => e.role),
      projects: profile.projects.map((p: Row) => ({
        description: p.description,
        technologies: p.technologies,
      })),
      experience: profile.experience.map((e: Row) => ({
        role: e.role,
        description: e.description,
      })),
      languages: profile.languages.map((l: Row) => ({
        language: l.language,
        level: l.level,
        certificate: l.certificate,
        score: l.score,
      })),
      education: profile.education.map((e: Row) => ({
        major: e.major,
        degree: e.degree,
      })),
    };
    if (
      !professional.skills.length &&
      !professional.projectTechnologies.length &&
      !professional.experienceRoles.length &&
      !professional.languages.length
    )
      throw invalid(
        "CV chưa có đủ thông tin nghề nghiệp để matching.",
        409,
        "MATCHING_PROFILE_EMPTY",
      );
    const first = await studentOpportunities(
      { windowId, page: 1, limit: 100 },
      freshActor,
      c,
      true,
    );
    const blockers = first.blockers;
    if (
      blockers.includes("REGISTRATION_OUT_OF_SCOPE") ||
      blockers.includes("OJT_REGISTRATION_WINDOW_UNAVAILABLE")
    )
      return {
        studentId: student.StudentID,
        cvFileId: cv.id,
        analysisId: analysis.AnalysisID,
        revision: analysis.Revision,
        professional,
        candidates: [] as Row[],
        blockers,
        status: "WINDOW_UNAVAILABLE",
        fingerprint: digest({
          cv: cv.id,
          revision: analysis.Revision,
          blockers,
        }),
      };
    if (first.total > 1000)
      throw invalid(
        "Đợt tuyển dụng vượt 1.000 vị trí. Cần thu hẹp phạm vi trước khi matching.",
        422,
        "MATCHING_CANDIDATE_LIMIT",
      );
    const opportunities: Row[] = [...first.items];
    for (let page = 2; opportunities.length < first.total; page++) {
      const next = await studentOpportunities(
        { windowId, page, limit: 100 },
        freshActor,
        c,
        true,
      );
      if (!next.items.length) break;
      opportunities.push(...next.items);
    }
    const eligible = opportunities.filter(
      (o) => o.remainingSlots > 0 && !o.applicationId,
    );
    const postIds = [...new Set(eligible.map((o) => o.postId))];
    const model = process.env.GEMINI_MODEL?.trim() || "";
    const extractions = postIds.length
      ? (
          await findPostExtractionsForMatches(c, [
            postIds,
            JOB_SCHEMA_VERSION,
            model,
          ])
        ).rows
      : [];
    const candidates: Row[] = [],
      seen = new Set<number>();
    for (const o of eligible.sort(
      (a, b) => a.id - b.id || b.postId - a.postId,
    )) {
      const extraction = extractions.find((x) => x.postId === o.postId);
      const job = extraction?.profile?.positions?.find(
        (p: Row) => p.positionId === o.id,
      );
      if (!job || seen.has(o.id)) continue;
      seen.add(o.id);
      candidates.push({
        ...o,
        job,
        sourceHash: extraction.hash,
        extractionId: extraction.extractionId,
      });
    }
    if (!candidates.length && eligible.length) {
      const provider = (
        await findPostExtractionError(c, [model, JOB_SCHEMA_VERSION])
      ).rows[0];
      if (isAiMaintenance(provider?.LastError))
        throw invalid(AI_MAINTENANCE_MESSAGE, 503, "AI_SERVICE_MAINTENANCE");
    }
    return {
      studentId: student.StudentID,
      cvFileId: cv.id,
      analysisId: analysis.AnalysisID,
      revision: analysis.Revision,
      professional,
      candidates,
      blockers,
      status: candidates.length
        ? "READY"
        : eligible.length
          ? "POSITIONS_PREPARING"
          : "NO_READY_POSITIONS",
      fingerprint: digest({
        cv: cv.id,
        analysis: analysis.AnalysisID,
        revision: analysis.Revision,
        professional,
        blockers,
        candidates: candidates.map((o) => [
          o.id,
          o.postId,
          o.sourceHash,
          o.extractionId,
          o.remainingSlots,
          o.canApply,
          o.blockers,
        ]),
      }),
    };
  });
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>;

function explain(candidate: Row, input: Snapshot) {
  const skills = new Set([
    ...input.professional.skills.map((s) => skillKey(String(s.name))),
    ...input.professional.projectTechnologies.map(skillKey),
  ]);
  const comparable = candidate.job.requirements.filter((r: Row) =>
    ["TECHNOLOGY", "TOOL", "PROFESSIONAL", "SOFT"].includes(r.category),
  );
  const matchedSkills = [
    ...new Set<string>(
      comparable
        .filter((r: Row) => skills.has(skillKey(r.name)))
        .map((r: Row) => r.name),
    ),
  ];
  const requirementsNotEvidenced = [
    ...new Set<string>(
      comparable
        .filter(
          (r: Row) =>
            r.importance === "REQUIRED" && !skills.has(skillKey(r.name)),
        )
        .map((r: Row) => r.name),
    ),
  ];
  return {
    matchedSkills,
    requirementsNotEvidenced,
    reason: matchedSkills.length
      ? `CV có thông tin về ${matchedSkills.join(", ")} phù hợp với nội dung vị trí.`
      : "Gemini xếp hạng dựa trên mức liên quan giữa hồ sơ nghề nghiệp và nội dung vị trí; chưa tìm thấy kỹ năng trùng tên để đối chiếu trực tiếp.",
    reviewNote: requirementsNotEvidenced.length
      ? "Các yêu cầu chưa có bằng chứng trùng tên trong CV cần bạn đối chiếu thêm; không kết luận bạn thiếu năng lực."
      : "Hãy đối chiếu yêu cầu, ngoại ngữ và kinh nghiệm trước khi ứng tuyển.",
  };
}

const cache = new Map<string, { expires: number; result: Row }>();

const running = new Map<string, Promise<Row>>();

export async function matchStudentJobs(body: unknown, actor: Actor) {
  const b = inputObject(body, ["windowId", "consent", "includeExplanations"]);
  if (b.includeExplanations !== undefined && typeof b.includeExplanations !== 'boolean')
    throw invalid('includeExplanations phải là boolean.', 400, 'MATCHING_INVALID_OPTIONS');
  const includeExplanations = b.includeExplanations !== false;
  const windowId = positiveId(b.windowId, "windowId");
  if (b.consent !== true)
    throw invalid(
      "Cần đồng ý gửi hồ sơ nghề nghiệp đã xác nhận đến Gemini để xếp hạng.",
      400,
      "RERANK_CONSENT_REQUIRED",
    );
  try {
    const before = await snapshot(windowId, actor);
    const base = {
      windowId,
      cvFileId: before.cvFileId,
      analysisId: before.analysisId,
      cvRevision: before.revision,
      candidateCount: before.candidates.length,
      blockers: before.blockers,
      isAiRecommendation: true,
      scoreMeaning:
        "Điểm tổng hợp theo trọng số (0–1), không phải xác suất trúng tuyển hoặc kết quả xét điều kiện OJT.",
    };
    if (!before.candidates.length)
      return { ...base, status: before.status, matches: [] };
    const weights = await readMatchingWeights();
    const config = geminiConfig();
    const key = digest({
      student: before.studentId,
      windowId,
      input: before.fingerprint,
      model: config.model,
      weights,
      includeExplanations,
      rubric: MATCHING_RUBRIC_VERSION,
    });
    const now = Date.now();
    for (const [key, value] of cache)
      if (value.expires <= now) cache.delete(key);
    const cached = cache.get(key);
    if (cached) return { ...cached.result, cached: true };
    const existing = running.get(key);
    if (existing) return { ...(await existing), cached: true };
    if (running.size >= 50)
      throw invalid(
        "Hệ thống đang xử lý nhiều yêu cầu. Vui lòng thử lại.",
        429,
        "RERANK_BUSY",
      );
    const work = async () => {
      const query = JSON.stringify(before.professional);
      const scope = JSON.stringify([before.studentId, before.cvFileId, before.analysisId, before.revision]);
      const store = assessmentStore(before);
      let needsRefresh = false;
      const documents = before.candidates.map((o) =>
        JSON.stringify({
          title: o.title,
          description: o.description,
          requiredSkills: o.requiredSkills,
          preferredSkills: o.preferredSkills,
          suitableMajors: o.suitableMajors,
          otherRequirements: o.otherRequirements,
        }),
      );
      const assessments = await assessJobs(
        query,
        documents,
        config,
        scope,
        fetch,
        store,
        () => { needsRefresh = true; },
      );
      // Provider calls never hold a database connection/transaction. Re-read both
      // CV and vacancy availability before exposing rankings of the snapshot.
      let after = needsRefresh ? await snapshot(windowId, actor) : before;
      if (
        after.cvFileId !== before.cvFileId ||
        after.analysisId !== before.analysisId ||
        after.revision !== before.revision ||
        digest(after.professional) !== digest(before.professional)
      )
        throw invalid(
          "Hồ sơ CV đã thay đổi trong lúc matching. Hãy chạy lại với CV mới nhất.",
          409,
          "MATCHING_SOURCE_CHANGED",
        );
      let current = currentAssessedCandidates(
        before.candidates as any[],
        after.candidates as any[],
      );
      const assessedIndexes = new Set(assessments.map((a) => a.index));
      for (const index of current.keys())
        if (!assessedIndexes.has(index)) current.delete(index);
      let ranks = rankAssessments(
        assessments.filter((r) => current.has(r.index)),
        weights,
      );
      needsRefresh = false;
      const explanations = includeExplanations
        ? await explainJobs(query, documents, ranks, config, scope, fetch, store, () => { needsRefresh = true; })
        : ranks;
      // A CV edit or vacancy change during the explanation request must not expose stale results.
      if (needsRefresh) after = await snapshot(windowId, actor);
      if (after.cvFileId !== before.cvFileId || after.analysisId !== before.analysisId ||
          after.revision !== before.revision || digest(after.professional) !== digest(before.professional))
        throw invalid("Hồ sơ CV đã thay đổi trong lúc matching. Hãy chạy lại với CV mới nhất.", 409, "MATCHING_SOURCE_CHANGED");
      current = currentAssessedCandidates(before.candidates as any[], after.candidates as any[]);
      for (const index of current.keys()) if (!assessedIndexes.has(index)) current.delete(index);
      ranks = ranks.filter(r => current.has(r.index));
      const zeroWeightedCandidateCount = assessments.filter(
        (r) =>
          current.has(r.index) &&
          CRITERIA.every((k) => !r.applicableCriteria[k] || weights[k] === 0),
      ).length;
      const matches = ranks.map((r, index) => {
        const o = current.get(r.index)!;
        return {
          rank: index + 1,
          positionId: o.id,
          postId: o.postId,
          title: o.title,
          company: o.company,
          location: o.location,
          workMode: o.workMode,
          remainingSlots: o.remainingSlots,
          deadlineAt: o.post.deadlineAt,
          canApply: o.canApply,
          blockers: o.blockers,
          relevanceScore: r.score,
          criteriaScores: r.criteriaScores,
          criteriaReasons: explanations.find(item => item.index === r.index)!.criteriaReasons,
          applicableCriteria: r.applicableCriteria,
          effectiveWeights: r.effectiveWeights,
          criteriaContributions: r.criteriaContributions,
          ...explain(o, after),
        };
      });
      const result = {
        ...base,
        weights,
        zeroWeightedCandidateCount,
        blockers: after.blockers,
        candidateCount: current.size,
        status: matches.length
          ? "READY"
          : current.size && zeroWeightedCandidateCount === current.size
            ? "NO_WEIGHTED_POSITIONS"
            : after.candidates.length
              ? "POSITIONS_PREPARING"
              : after.status,
        additionalPositionsPending: after.candidates.some(
          (o) =>
            ![...current.values()].some(
              (c) => c.id === o.id && c.postId === o.postId,
            ),
        ),
        model: config.model,
        generatedAt: new Date().toISOString(),
        matches,
        explanationsReady: ranks.every(r => explanations.find(item => item.index === r.index)?.reasonsReady === true),
        cached: false,
      };
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      if (
        after.fingerprint === before.fingerprint &&
        current.size === before.candidates.length
      ) {
        cache.set(key, { expires: Date.now() + 90000, result });
        if (includeExplanations) cache.set(digest({
          student: before.studentId, windowId, input: before.fingerprint, model: config.model,
          weights, includeExplanations: false, rubric: MATCHING_RUBRIC_VERSION,
        }), { expires: Date.now() + 90000, result });
      }
      return result;
    };
    const promise = work();
    running.set(key, promise);
    try {
      return await promise;
    } finally {
      running.delete(key);
    }
  } catch (error: any) {
    if (error.code === "42P01" || error.code === "42703")
      throw invalid(
        "Database chưa đồng bộ schema CV và trích xuất tin tuyển dụng. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.",
        503,
        "MATCHING_SCHEMA_REQUIRED",
      );
    throw error;
  }
}
