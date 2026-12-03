export interface PositionRequirements {
  requiredSkills: string;
  preferredSkills: string;
  suitableMajors: string;
  requirements: string;
}

const requiredHeader = 'Kỹ năng bắt buộc:';
const preferredHeader = 'Kỹ năng ưu tiên:';
const majorHeader = 'Chuyên ngành phù hợp:';
const otherHeader = 'Yêu cầu khác:';

export function skillLines(text: string) {
  return text.split(/\r?\n/).map(line => line.trim().replace(/^[-•]\s+/, '')).filter(Boolean);
}

export function readPositionRequirements(value: string): PositionRequirements {
  const structured = /^(?:Kỹ năng bắt buộc:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Kỹ năng ưu tiên:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Chuyên ngành phù hợp:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Yêu cầu khác:\n([\s\S]*))?$/.exec(value.trim().replace(/\r\n/g, '\n'));
  if (!structured?.[1] && !structured?.[2] && !structured?.[3]) return { requiredSkills: '', preferredSkills: '', suitableMajors: '', requirements: value };
  return {
    requiredSkills: skillLines(structured[1] ?? '').join('\n'),
    preferredSkills: skillLines(structured[2] ?? '').join('\n'),
    suitableMajors: skillLines(structured[3] ?? '').join('\n'),
    requirements: structured[4] ?? '',
  };
}

export function writePositionRequirements({ requiredSkills, preferredSkills, suitableMajors, requirements }: PositionRequirements) {
  const required = skillLines(requiredSkills);
  const preferred = skillLines(preferredSkills);
  const majors = skillLines(suitableMajors);
  if (!required.length && !preferred.length && !majors.length) return requirements.trim();
  return [
    required.length ? `${requiredHeader}\n${required.map(skill => `- ${skill}`).join('\n')}` : '',
    preferred.length ? `${preferredHeader}\n${preferred.map(skill => `- ${skill}`).join('\n')}` : '',
    majors.length ? `${majorHeader}\n${majors.map(major => `- ${major}`).join('\n')}` : '',
    requirements.trim() ? `${otherHeader}\n${requirements.trim()}` : '',
  ].filter(Boolean).join('\n\n');
}
