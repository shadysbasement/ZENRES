// A looping, anime.js-driven picture of a ZENRES Development Hub session: two people typing in one file (sufyan, juned),
// an agent working on its own branch, a collision warning, and an approved merge.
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
const PEOPLE = { sufyan: '#ff8a8a', juned: '#7fd99a', maya: '#f5c86a', agent: '#9bbdf1' } as const;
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
      .set('.approve', { scale: 1, backgroundColor: '#9bbdf1' })
      .set('.agent-row', { backgroundColor: 'rgba(138,164,255,0)' })
      .add(typed('sufyan'), { width: `${len('sufyan')}ch`, duration: 1800, ease: `steps(${len('sufyan')})` }, 300)
      .add(typed('juned'), { width: `${len('juned')}ch`, duration: 1600, ease: `steps(${len('juned')})` }, 900)
      .add('.agent-line', { opacity: 1, translateY: 0, duration: 350, delay: stagger(450) }, 2400)
      .add(typed('agent'), { width: `${len('agent')}ch`, duration: 900, ease: `steps(${len('agent')})` }, 3000)
      .add('.agent-row', { backgroundColor: 'rgba(70,176,106,0.16)', duration: 400 }, 3900)
      .add('.toast', { opacity: [0, 1], translateY: [10, 0], duration: 400 }, 4200)
      .add('.approve', { scale: [1, 0.92, 1], duration: 300 }, 5600)
      .add('.approve', { backgroundColor: '#46b06a', duration: 200 }, 5800)
      .add('.merged', { opacity: 1, scale: 1, duration: 400, ease: 'outBack' }, 5900)
      .add('[data-fade]', { opacity: [1, 1], duration: 1400 }, 6300);

    // Only animate while visible.
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? tl.play() : tl.pause()), { threshold: 0.2 });
    io.observe(el);
    return () => { io.disconnect(); tl.revert(); };
  }, []);

  return (
    <div ref={root} className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e] shadow-2xl shadow-black/60" role="img"
      aria-label="Animation of a ZENRES Development Hub session: sufyan and juned editing one file while maya's agent adds code, a collision warning for juned, and sufyan approving the merge">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-white/10 bg-[#121215] px-4 py-2.5 text-xs text-zinc-500">
        <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-white/10" /><i className="size-2.5 rounded-full bg-white/10" /><i className="size-2.5 rounded-full bg-white/10" /></span>
        <span className="ml-2 flex items-center gap-1.5 font-semibold text-zinc-300"><BrandMark size={13} />ZENRES Development Hub</span>
        <span className="rounded-full border border-white/10 px-2">zenres</span>
        <span className="ml-auto flex gap-1.5">
          {(['sufyan', 'juned', 'maya'] as const).map((p) => (
            <span key={p} className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-zinc-950" style={{ background: PEOPLE[p] }}>{p}</span>
          ))}
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_260px]">
        {/* editor */}
        <div className="min-w-0 border-white/10 md:border-r">
          <div className="flex border-b border-white/10 text-xs">
            <span className="border-r border-white/10 bg-[#0c0c0e] px-3 py-2 text-zinc-200">booking.js <span className="text-emerald-400">●</span></span>
          </div>
          <pre className="overflow-hidden px-0 py-3 font-mono text-[12.5px] leading-6 text-zinc-300">
            {CODE.map((line, i) => (
              <div key={i} className={`flex ${line.who === 'agent' ? 'agent-row' : ''}`}>
                <span className="w-10 shrink-0 select-none pr-3 text-right text-zinc-600">{i + 1}</span>
                {line.who ? (
                  <span className="relative inline-flex whitespace-pre">
                    <span data-type={line.who} data-len={line.text.length} className="inline-block overflow-hidden whitespace-pre align-bottom" style={{ width: `${line.text.length}ch` }}>{line.text}</span>
                    <span className="relative inline-block w-0 border-l-2" style={{ borderColor: PEOPLE[line.who] }}>
                      <span className="absolute -top-4 left-0 whitespace-nowrap rounded px-1 text-[10px] font-semibold leading-4 text-zinc-950" style={{ background: PEOPLE[line.who] }}>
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
        <div className="flex flex-col gap-3 bg-[#121215] p-4 text-xs">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500"># main session</div>
          <div className="text-zinc-400"><b className="text-zinc-200">maya</b> started <b className="text-phosphor">Claude Code</b>: guard double bookings</div>
          <div className="space-y-1 border-l-2 border-white/10 pl-2 font-mono text-[11.5px]">
            {AGENT_LINES.map((l, i) => (
              <div key={i} className={`agent-line ${l.startsWith('›') ? 'text-phosphor' : l.startsWith('$') ? 'text-zinc-400' : 'text-emerald-300'}`}>{l}</div>
            ))}
          </div>
          <div className="toast rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-200">
            ⚠ maya's agent is editing <b>booking.js</b>, which juned has open
          </div>
          <div className="mt-auto rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
            <div className="mb-2 font-semibold text-zinc-200">Approval: merge</div>
            <div className="flex items-center gap-2">
              <span className="approve rounded-md px-2.5 py-1 font-semibold text-zinc-950" style={{ background: '#9bbdf1' }}>Approve</span>
              <span className="text-zinc-500">by sufyan</span>
              <span className="merged ml-auto rounded-full bg-phosphor/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-phosphor">merged</span>
            </div>
          </div>
        </div>
      </div>
      <span data-fade className="hidden" />
    </div>
  );
}
