// The recruitment editor stores explicit skill groups in the existing requirements text.
export function readExplicitPositionCriteria(requirements: unknown) {
  const groups = typeof requirements === 'string'
    ? /^(?:Kỹ năng bắt buộc:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Kỹ năng ưu tiên:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Chuyên ngành phù hợp:\n((?:- [^\n]+(?:\n|$))+))?(?:\n?Yêu cầu khác:\n[\s\S]*)?$/.exec(requirements.trim().replace(/\r\n/g, '\n')) : null;
  const list = (index: number) => (groups?.[index] ?? '').split('\n').filter(line => line.startsWith('- '))
    .map(line => line.slice(2).trim()).filter(name => name.length > 0 && name.length <= 300);
  const skills = (['REQUIRED', 'PREFERRED'] as const).flatMap((importance, index) =>
    list(index + 1).map(name => ({ name, category: 'PROFESSIONAL', importance })));
  return { skills, majors: list(3) };
}
