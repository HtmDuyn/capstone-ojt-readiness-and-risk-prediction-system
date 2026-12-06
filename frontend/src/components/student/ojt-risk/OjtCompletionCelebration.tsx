import type { CSSProperties } from 'react';
import { BadgeCheck, GraduationCap, PartyPopper, Sparkles } from 'lucide-react';

export function OjtCompletionCelebration() {
  return <div className="relative isolate flex flex-col items-center overflow-hidden rounded-3xl bg-gradient-to-b from-emerald-50/80 via-white to-white px-4 py-7 text-center" role="status">
    <div className="relative mx-auto aspect-square w-full max-w-[240px] shrink-0 p-3">
      <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
        {[[8,20],[92,20],[0,60],[100,60],[22,96],[78,96]].map(([left,top],burst)=><div key={burst} className="ojt-firework" style={{left:`${left}%`,top:`${top}%`}}>
          {Array.from({length:12},(_,ray)=><span key={ray} style={{'--ray':`${ray*30}deg`,'--delay':`${burst*.3}s`,backgroundColor:['#10b981','#f59e0b','#3b82f6','#ec4899'][ray%4]} as CSSProperties}/>)}
        </div>)}
        <PartyPopper size={28} className="absolute -left-1 bottom-3 -rotate-12 text-amber-500 drop-shadow-sm"/>
        <PartyPopper size={28} className="absolute -right-1 bottom-3 -scale-x-100 rotate-12 text-rose-400 drop-shadow-sm"/>
      </div>
      <div aria-hidden="true" className="absolute inset-0 rounded-full border border-emerald-200/80"/>
      <div aria-hidden="true" className="absolute inset-[7px] rounded-full border border-dashed border-emerald-200"/>
      <div className="relative flex h-full flex-col items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-800 px-4 pb-6 pt-4 text-white shadow-[0_12px_35px_-12px_rgba(5,150,105,0.55)] ring-4 ring-white">
        <Sparkles size={17} className="absolute right-8 top-8 text-amber-200" aria-hidden="true"/>
        <span className="mb-3 grid size-14 place-items-center rounded-full border border-white/30 bg-white/15"><GraduationCap size={32} strokeWidth={1.6} aria-hidden="true"/></span>
        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-emerald-100">OJT completed</p>
        <h3 className="mt-1.5 text-xl font-bold tracking-tight">Congratulations!</h3>
        <span className="mt-3 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-wider">OJT202 · PASSED</span>
      </div>
      <span aria-hidden="true" className="absolute bottom-0 left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-full border-4 border-white bg-amber-100 text-amber-600 shadow-sm"><BadgeCheck size={25} strokeWidth={1.8}/></span>
      <Sparkles size={21} className="absolute left-0 top-9 text-amber-400" aria-hidden="true"/>
    </div>
    <p className="mt-5 text-sm font-semibold text-slate-800">Chúc mừng bạn hoàn thành OJT!</p>
    <p className="mt-1.5 max-w-[260px] text-xs leading-5 text-slate-500">Một cột mốc đáng nhớ trên hành trình của bạn.</p>
  </div>;
}
