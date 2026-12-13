// Watermelon UI "Onboarding Checklist" (https://ui.watermelon.sh), adapted: Podspace theme,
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
    <motion.div layout transition={springConfig} className="w-full overflow-hidden rounded-[10px] border border-line bg-raised-solid">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="flex w-full select-none items-center justify-between p-3.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-3">
          <motion.span animate={{ rotate: isExpanded ? 0 : 180 }} className="flex size-8 shrink-0 items-center justify-center rounded-[6px] text-faint">
            <ChevronUp size={22} />
          </motion.span>
          <span className="truncate pr-1 font-display text-[16px] font-medium tracking-[-0.025em] text-ink">{title}</span>
        </span>
        <span className="ml-1 flex shrink-0 items-center gap-3">
          <span className="flex gap-[3px]" aria-hidden>
            {Array.from({ length: 14 }).map((_, i) => (
              <span key={i} className={`h-4 w-[3.5px] rounded-full transition-colors duration-500 ${i < (completedCount / steps.length) * 14 ? 'bg-ink' : 'bg-line-strong'}`} />
            ))}
          </span>
          <span className="min-w-8 text-right font-mono text-[12px] font-medium text-muted">{completedCount}/{steps.length}</span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={springConfig}
            className="border-t border-line bg-deep"
          >
            <ul className="space-y-0.5 p-2">
              {steps.map((step) => {
                const isDone = done.includes(step.id);
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => toggle(step.id)}
                      className="group flex w-full items-center justify-between rounded-[8px] p-3 px-4 text-left transition-all hover:bg-raised-2"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        {isDone ? (
                          <span className="flex h-5 w-6 shrink-0 items-center justify-center rounded-full bg-ok">
                            <Check size={12} strokeWidth={4} className="text-on-ink" />
                          </span>
                        ) : (
                          <span className={`flex h-5 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold ${step.id === next ? 'border-ink bg-ink text-on-ink' : 'border-line-strong text-faint'}`}>
                            {step.id}
                          </span>
                        )}
                        <span className={`truncate text-[14px] font-medium transition-colors ${isDone ? 'text-faint line-through' : 'text-ink'}`}>{step.title}</span>
                      </span>
                      {!isDone && <ChevronRight size={16} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="px-5 pb-4 text-xs text-faint">Tick steps off as you go. Progress stays in this browser.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
