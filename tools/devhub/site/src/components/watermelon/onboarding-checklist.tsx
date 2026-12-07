// Watermelon UI "Onboarding Checklist" (https://ui.watermelon.sh), adapted: dark theme,
// steps can be ticked off, progress is kept in this browser (localStorage).
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronUp, ChevronRight, Check } from 'lucide-react';

export interface ChecklistStep {
  id: number;
  title: string;
  href?: string;
}

interface ChecklistProps {
  steps: ChecklistStep[];
  title?: string;
  storageKey?: string;
  defaultExpanded?: boolean;
}

export function OnboardingChecklist({ steps, title = 'Getting started', storageKey = 'teamide-setup', defaultExpanded = true }: ChecklistProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [done, setDone] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; }
  });
  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(done)); }, [done, storageKey]);

  const toggle = (id: number) => setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const completedCount = steps.filter((s) => done.includes(s.id)).length;
  const next = steps.find((s) => !done.includes(s.id))?.id;
  const springConfig = { type: 'spring', stiffness: 300, damping: 30 } as const;

  return (
    <motion.div layout transition={springConfig} className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#161616] shadow-2xl shadow-black/40">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="flex w-full select-none items-center justify-between p-3.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-3">
          <motion.span animate={{ rotate: isExpanded ? 0 : 180 }} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500">
            <ChevronUp size={22} />
          </motion.span>
          <span className="truncate pr-1 text-[15px] font-bold text-zinc-100">{title}</span>
        </span>
        <span className="ml-1 flex shrink-0 items-center gap-3">
          <span className="flex gap-[3px]" aria-hidden>
            {Array.from({ length: 14 }).map((_, i) => (
              <span key={i} className={`h-4 w-[3.5px] rounded-full transition-colors duration-500 ${i < (completedCount / steps.length) * 14 ? 'bg-[#22C55E]' : 'bg-[#2A2A2A]'}`} />
            ))}
          </span>
          <span className="min-w-8 text-right text-[13px] font-bold text-zinc-400">{completedCount}/{steps.length}</span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={springConfig}
            className="rounded-t-[24px] border-t border-white/5 bg-[#1C1C1C]"
          >
            <ul className="space-y-0.5 p-2">
              {steps.map((step) => {
                const isDone = done.includes(step.id);
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => toggle(step.id)}
                      className="group flex w-full items-center justify-between rounded-xl p-3 px-4 text-left transition-all hover:bg-white/5"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        {isDone ? (
                          <span className="flex h-5 w-6 shrink-0 items-center justify-center rounded-full bg-[#00B613] shadow-sm shadow-[#238848]">
                            <Check size={12} strokeWidth={4} className="text-white" />
                          </span>
                        ) : (
                          <span className={`flex h-5 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold ${step.id === next ? 'border-zinc-100 bg-zinc-100 text-zinc-900' : 'border-[#333] text-zinc-500'}`}>
                            {step.id}
                          </span>
                        )}
                        <span className={`truncate text-[14px] font-medium transition-colors ${isDone ? 'text-zinc-600 line-through' : 'text-zinc-200'}`}>{step.title}</span>
                      </span>
                      {!isDone && <ChevronRight size={16} className="shrink-0 text-zinc-600 transition-transform group-hover:translate-x-0.5" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="px-5 pb-4 text-xs text-zinc-500">Tick steps off as you go. Progress stays in this browser.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
