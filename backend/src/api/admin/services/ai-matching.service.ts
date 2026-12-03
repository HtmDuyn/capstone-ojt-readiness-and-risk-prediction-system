import { rerankConfig, rerankJobs } from '../../../modules/student-portal/cohere-rerank';
import { invalid } from '../../../modules/students/student.validation';

const profile = 'Sinh viên kỹ thuật phần mềm có kỹ năng TypeScript, Node.js, REST API, PostgreSQL và Git.';
const positions = [
  { title: 'Thực tập Backend Node.js', requirements: 'TypeScript, Express, REST API và PostgreSQL.' },
  { title: 'Thực tập Full-stack', requirements: 'React, Node.js, TypeScript và Git.' },
  { title: 'Thực tập Kiểm thử phần mềm', requirements: 'Kiểm thử REST API, Postman và SQL.' },
  { title: 'Thực tập Phân tích dữ liệu', requirements: 'Python, SQL và Power BI.' },
  { title: 'Thực tập Thiết kế UI/UX', requirements: 'Figma, thiết kế giao diện và nghiên cứu người dùng.' },
  { title: 'Thực tập Nội dung số', requirements: 'Viết bài, SEO và quản trị nội dung.' },
];
let testRunning = false;
let nextTestAt = 0;

export async function testAiMatching() {
  if (testRunning || Date.now() < nextTestAt) throw invalid('Vui lòng đợi trước khi kiểm tra lại.', 429, 'RERANK_TEST_BUSY');
  const start = performance.now();
  testRunning = true;
  try {
    const config = await rerankConfig();
    const ranks = await rerankJobs(profile, positions.map(position => `${position.title}\n${position.requirements}`), config);
    return {
      profile,
      model: config.model,
      candidateCount: positions.length,
      durationMs: Math.round(performance.now() - start),
      checkedAt: new Date().toISOString(),
      matches: ranks.map(({ index, score }) => ({ ...positions[index], score })),
    };
  } finally {
    testRunning = false;
    nextTestAt = Date.now() + 15_000;
  }
}
