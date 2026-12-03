import { rerankConfig, rerankJobDescriptions, rerankJobs } from '../../../modules/student-portal/cohere-rerank';
import { invalid } from '../../../modules/students/student.validation';
import { majorMatch, rankMatches, skillKey, topCompanyMatches } from '../../../modules/student-portal/matching-score';
import { readMatchingWeights } from '../../../modules/student-portal/matching-weights';

const profile = 'Sinh viên kỹ thuật phần mềm có kỹ năng TypeScript, Node.js, REST API, PostgreSQL và Git.';
const major = 'Kỹ thuật phần mềm';
const skills = new Set(['TypeScript','Node.js','REST API','PostgreSQL','Git'].map(skillKey));
const positions = [
  { companyId:1, company:'Công ty mẫu A', title:'Thực tập Backend Node.js', description:'Viết REST API bằng Node.js và tối ưu truy vấn PostgreSQL.', majors:['Kỹ thuật phần mềm'], required:['TypeScript','REST API','PostgreSQL'], preferred:['Express','Git'] },
  { companyId:1, company:'Công ty mẫu A', title:'Thực tập Full-stack', description:'Phát triển giao diện React và tích hợp API.', majors:['Kỹ thuật phần mềm'], required:['React','Node.js'], preferred:['TypeScript','Git'] },
  { companyId:2, company:'Công ty mẫu B', title:'Thực tập Kiểm thử phần mềm', description:'Viết test case và kiểm thử API bằng Postman.', majors:['Kỹ thuật phần mềm'], required:['REST API','Postman'], preferred:['SQL'] },
  { companyId:3, company:'Công ty mẫu C', title:'Thực tập Phân tích dữ liệu', description:'Dùng Python và SQL để tổng hợp báo cáo.', majors:['Khoa học dữ liệu'], required:['Python','SQL'], preferred:['Power BI'] },
  { companyId:4, company:'Công ty mẫu D', title:'Thực tập Thiết kế UI/UX', description:'Xây dựng prototype và phỏng vấn người dùng.', majors:['Thiết kế đồ họa'], required:['Figma','Thiết kế giao diện'], preferred:['Nghiên cứu người dùng'] },
  { companyId:5, company:'Công ty mẫu E', title:'Thực tập Nội dung số', description:'Viết bài và tối ưu tìm kiếm cho website.', majors:[], required:['Viết bài','SEO'], preferred:['Quản trị nội dung'] },
];
let testRunning = false;
let nextTestAt = 0;

export async function testAiMatching() {
  if (testRunning || Date.now() < nextTestAt) throw invalid('Vui lòng đợi trước khi kiểm tra lại.', 429, 'RERANK_TEST_BUSY');
  const start = performance.now();
  testRunning = true;
  try {
    const [config,{weights}] = await Promise.all([rerankConfig(),readMatchingWeights()]);
    const [ranks, descriptionScores] = await Promise.all([
      rerankJobs(profile, positions.map(({title,description,required,preferred}) => JSON.stringify({title,description,required,preferred})), config),
      weights.description ? rerankJobDescriptions([...skills].join(', '), positions.map(position=>position.description), config) : new Map<number, number>(),
    ]);
    const requirements = positions.map(position => [
      ...position.required.map(name=>({name,category:'PROFESSIONAL',importance:'REQUIRED'})),
      ...position.preferred.map(name=>({name,category:'PROFESSIONAL',importance:'PREFERRED'})),
    ]);
    const ranked = rankMatches(ranks,skills,requirements,weights,positions.map(position=>majorMatch([major],position.majors)),descriptionScores);
    return {
      profile,
      model: config.model,
      candidateCount: positions.length,
      durationMs: Math.round(performance.now() - start),
      checkedAt: new Date().toISOString(),
      weights,
      matches: topCompanyMatches(ranked,r=>positions[r.index].companyId).map(({index,score,required,preferred,major,description,matchingScore})=>({
        title:positions[index].title, company:positions[index].company,
        requirements:[...positions[index].required,...positions[index].preferred].join(', '), score,required,preferred,major,description,matchingScore,
      })),
    };
  } finally {
    testRunning = false;
    nextTestAt = Date.now() + 15_000;
  }
}
