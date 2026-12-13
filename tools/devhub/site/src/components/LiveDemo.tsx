// A looping, anime.js-driven picture of a Podspace session: two people typing in one file (sufyan, juned),
// maya's agent working on its own branch, a collision warning, and an approved merge.
import { useEffect, useRef } from 'react';
import { createTimeline, stagger } from 'animejs';
import { BrandMark } from '@/components/Brand';

const CODE: { text: string; who?: 'sufyan' | 'juned' | 'agent' }[] = [
  { text: "import { db } from './db';" },
  { text: '' },
  { text: 'export async function bookSlot(day, user) {', who: 'sufyan' },
  { text: '  const slot = await db.slots.find(day);' },
  { text: '  // TODO: guard against double booking', who: 'juned' },
  { text: '  if (slot.taken) throw new Error("taken");' },
  { text: '  await db.slots.reserve(slot.id, user.id);', who: 'agent' },
  { text: '  return slot;' },
  { text: '}' },
];
// People keep their own muted colours; agents are always off-white. The only bright colour is the approval.
const PEOPLE = { sufyan: '#c99b9b', juned: '#8fb8a8', maya: '#a8a3d1', agent: '#f4f3f1' } as const;
const INK = '#f4f3f1';
const OK = '#5fd4a0';
const AGENT_LINES = ['› Read src/booking.js', '› Edit src/booking.js', '$ npm test  ✓ 24 passed', 'Added reserve() with a lock'];

export default function LiveDemo() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = (s: string) => el.querySelectorAll<HTMLElement>(s);
    const typed = (who: string) => el.querySelector<HTMLElement>(`[data-type="${who}"]`)!;
    const len = (who: string) => CODE.find((c) => c.who === who)!.text.length;

    if (reduced) { // show the finished state, no motion
      q('[data-type]').forEach((t) => (t.style.width = `${t.dataset.len}ch`));
      q('.agent-line, .toast, .merged').forEach((n) => (n.style.opacity = '1'));
      return;
    }

    const tl = createTimeline({ loop: true, loopDelay: 1200, defaults: { ease: 'outQuad' } });
    tl.set('[data-type]', { width: '0ch' })
      .set('.agent-line', { opacity: 0, translateY: 6 })
      .set('.toast', { opacity: 0, translateY: 10 })
      .set('.merged', { opacity: 0, scale: 0.8 })
      .set('.approve', { scale: 1, backgroundColor: INK })
      .set('.agent-row', { backgroundColor: 'rgba(244,243,241,0)' })
      .add(typed('sufyan'), { width: `${len('sufyan')}ch`, duration: 1800, ease: `steps(${len('sufyan')})` }, 300)
      .add(typed('juned'), { width: `${len('juned')}ch`, duration: 1600, ease: `steps(${len('juned')})` }, 900)
      .add('.agent-line', { opacity: 1, translateY: 0, duration: 350, delay: stagger(450) }, 2400)
      .add(typed('agent'), { width: `${len('agent')}ch`, duration: 900, ease: `steps(${len('agent')})` }, 3000)
      .add('.agent-row', { backgroundColor: 'rgba(244,243,241,0.06)', duration: 400 }, 3900)
      .add('.toast', { opacity: [0, 1], translateY: [10, 0], duration: 400 }, 4200)
      .add('.approve', { scale: [1, 0.92, 1], duration: 300 }, 5600)
      .add('.approve', { backgroundColor: OK, duration: 200 }, 5800)
      .add('.merged', { opacity: 1, scale: 1, duration: 400, ease: 'outBack' }, 5900)
      .add('[data-fade]', { opacity: [1, 1], duration: 1400 }, 6300);

    // Only animate while visible.
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? tl.play() : tl.pause()), { threshold: 0.2 });
    io.observe(el);
    return () => { io.disconnect(); tl.revert(); };
  }, []);

  return (
    <div ref={root} className="relative overflow-hidden rounded-[10px] border border-line-strong bg-surface text-left" role="img"
      aria-label="Animation of a Podspace session: sufyan and juned editing one file while maya's agent adds code, a collision warning for juned, and sufyan approving the ship">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-raised-solid px-4 py-2.5 text-xs text-muted">
        <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /></span>
        <span className="ml-2 flex items-center gap-1.5 font-display text-[13px] font-semibold tracking-[-0.035em] text-ink"><BrandMark size={15} />podspace</span>
        <span className="rounded-[5px] border border-line px-1.5 font-mono text-[11px]">zenres</span>
        <span className="hidden rounded-[5px] border border-line px-1.5 font-mono text-[11px] sm:inline">main</span>
        <span className="ml-auto hidden gap-1.5 sm:flex">
          {(['sufyan', 'juned', 'maya'] as const).map((p) => (
            <span key={p} className="flex items-center gap-1.5 rounded-[5px] border border-line px-1.5 py-0.5 text-[11px] font-medium text-muted"><i className="size-1.5 rounded-full" style={{ background: PEOPLE[p] }} />{p}</span>
          ))}
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_270px]">
        {/* editor */}
        <div className="min-w-0 border-line md:border-r">
          <div className="flex border-b border-line text-xs">
            <span className="border-r border-line bg-surface px-3 py-2 font-mono text-ink">booking.js <span className="text-faint">●</span></span>
          </div>
          <pre className="overflow-hidden px-0 py-4 font-mono text-[12.5px] leading-7 text-ink/85">
            {CODE.map((line, i) => (
              <div key={i} className={`flex ${line.who === 'agent' ? 'agent-row' : ''}`}>
                <span className="w-10 shrink-0 select-none pr-3 text-right text-faint/70">{i + 1}</span>
                {line.who ? (
                  <span className="relative inline-flex whitespace-pre">
                    <span data-type={line.who} data-len={line.text.length} className="inline-block overflow-hidden whitespace-pre align-bottom" style={{ width: `${line.text.length}ch` }}>{line.text}</span>
                    <span className="relative inline-block w-0 border-l-2" style={{ borderColor: PEOPLE[line.who] }}>
                      <span className="absolute -top-4 left-0 whitespace-nowrap rounded-[4px] px-1 font-sans text-[10px] font-semibold leading-4 text-on-ink" style={{ background: PEOPLE[line.who] }}>
                        {line.who === 'agent' ? "maya's agent" : line.who}
                      </span>
                    </span>
                  </span>
                ) : (
                  <span className="whitespace-pre">{line.text || ' '}</span>
                )}
              </div>
            ))}
          </pre>
        </div>

        {/* team panel */}
        <div className="flex flex-col gap-3 border-t border-line bg-raised-solid p-4 text-xs md:border-t-0">
          <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint"># main session</div>
          <div className="text-muted"><b className="text-ink">maya</b> started <b className="font-medium text-ink">Claude Code</b>: guard double bookings</div>
          <div className="space-y-1 border-l border-line-strong pl-2.5 font-mono text-[11.5px]">
            {AGENT_LINES.map((l, i) => (
              <div key={i} className={`agent-line ${l.startsWith('›') ? 'text-ink/80' : l.startsWith('$') ? 'text-muted' : 'text-ink'}`}>{l}</div>
            ))}
          </div>
          <div className="toast rounded-[8px] border border-line-strong bg-raised p-2.5 text-muted">
            <b className="font-medium text-ink">Heads up.</b> maya's agent is editing <b className="font-medium text-ink">booking.js</b>, which juned has open.
          </div>
          <div className="mt-auto rounded-[8px] border border-line bg-surface p-3">
            <div className="mb-2 font-medium text-ink">Approval: ship</div>
            <div className="flex items-center gap-2">
              <span className="approve rounded-[6px] px-3 py-1 font-medium text-on-ink" style={{ background: INK }}>Approve</span>
              <span className="text-muted">by sufyan</span>
              <span className="merged ml-auto rounded-[5px] border border-ok/30 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ok">shipped</span>
            </div>
          </div>
        </div>
      </div>
      <span data-fade className="hidden" />
    </div>
  );
}
