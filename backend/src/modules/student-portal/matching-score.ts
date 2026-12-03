import type { MatchingWeights } from './matching-weights';

export const matchingTopLimit = 5;
type Requirement = { name: string; category: string; importance: string };
type Rank = { index: number; score: number };
const categories = new Set(['TECHNOLOGY', 'TOOL', 'PROFESSIONAL', 'SOFT']);
const aliases = new Map(Object.entries({ js:'javascript',ts:'typescript',reactjs:'react',nodejs:'node.js',postgres:'postgresql' }));
export function skillKey(value: string) {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return aliases.get(normalized) ?? normalized;
}
export const isSkillRequirement = (requirement: Requirement) => categories.has(requirement.category);
function normalizeMajor(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function majorMatch(studentMajors: string[], targetMajors: string[]) {
  const student = new Set(studentMajors.map(normalizeMajor).filter(Boolean));
  const targets = targetMajors.map(normalizeMajor).filter(Boolean);
  return student.size && targets.length ? Number(targets.some(major => student.has(major))) : null;
}

function skillCoverage(names: Set<string>, skills: Set<string>) {
  return names.size ? [...names].filter(name => skills.has(name)).length / names.size : null;
}

export function rankMatches(ranks: Rank[], skills: Set<string>, requirements: Requirement[][], weights: MatchingWeights,
  majorScores: (number | null)[], descriptionScores: ReadonlyMap<number, number>) {
  return ranks.map(({ index, score }) => {
    const comparable = requirements[index].filter(isSkillRequirement);
    const requiredNames = new Set(comparable.filter(r => r.importance === 'REQUIRED').map(r => skillKey(r.name)));
    const preferredNames = new Set(comparable.filter(r => r.importance === 'PREFERRED').map(r => skillKey(r.name)).filter(name => !requiredNames.has(name)));
    const required = skillCoverage(requiredNames, skills);
    const preferred = skillCoverage(preferredNames, skills);
    const major = majorScores[index] ?? null;
    const description = descriptionScores.get(index) ?? null;
    const signals = [[score, weights.cohere], [required, weights.required], [preferred, weights.preferred],
      [major, weights.major], [description, weights.description]] as const;
    let points = 0, total = 0;
    for (const [value, weight] of signals) if (value !== null) { points += value * weight; total += weight; }
    return { index, score, required, preferred, major, description, matchingScore: total ? points / total : score };
  }).sort((a,b) => b.matchingScore-a.matchingScore || b.score-a.score || a.index-b.index);
}

export function topCompanyMatches<T>(ranked: T[], companyId: (item: T) => number) {
  const seen = new Set<number>();
  const top: T[] = [];
  for (const item of ranked) {
    const id = companyId(item);
    if (seen.has(id)) continue;
    seen.add(id);
    top.push(item);
    if (top.length === matchingTopLimit) break;
  }
  return top;
}
