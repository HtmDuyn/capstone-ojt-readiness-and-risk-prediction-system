export const MAX_PROGRAM_SEMESTER = 9;
export const MIN_TRANSCRIPT_SUBJECTS = 2;

// Attempts are already matched to course stages in the assigned curriculum.
export function inferTranscriptSemester(attempts:readonly {courseId?:unknown;semesterTaken?:unknown}[]):number|null {
 const coursesByStage=new Map<number,Set<number>>();
 let latest:number|null=null;
 for(const {courseId,semesterTaken} of attempts) {
   if(typeof courseId!=='number'||!Number.isInteger(courseId)||courseId<1
     ||typeof semesterTaken!=='number'||!Number.isInteger(semesterTaken)||semesterTaken<0||semesterTaken>MAX_PROGRAM_SEMESTER)continue;
   const courses=coursesByStage.get(semesterTaken)??new Set<number>();
   courses.add(courseId);coursesByStage.set(semesterTaken,courses);
   if(courses.size>=MIN_TRANSCRIPT_SUBJECTS&&(latest===null||semesterTaken>latest))latest=semesterTaken;
 }
 return latest;
}
