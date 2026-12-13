import { Download, LayoutGrid, Users, Bot, Eye, GitMerge, GitBranch, Radar, BookMarked, ShieldCheck, KeyRound, FolderGit2, ArrowRight, Plus, Network, MessagesSquare, MessageCircle, Workflow, Paperclip, Search } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import CopyConfirm from '@/components/watermelon/copy-confirm'
import { OnboardingChecklist } from '@/components/watermelon/onboarding-checklist'
import LiveDemo from '@/components/LiveDemo'
import Reveal from '@/components/Reveal'
import HeroPods from '@/components/HeroPods'
import Cursors from '@/components/Cursors'
import PodStory from '@/components/PodStory'
import TeamMapDemo from '@/components/TeamMapDemo'
import Terminal from '@/components/Terminal'
import Keys from '@/components/Keys'
import FooterWord from '@/components/FooterWord'
import Brand from '@/components/Brand'
import { ADMIN, DOWNLOAD_URL, FILE_NAME, HUB_HOST, SHA256, SIZE_MB, VERSION } from '@/config'

// A personal install command with a download link that expires after an hour.
function useInstallCmd() {
  const [cmd, setCmd] = useState<string | null>(null)
  useEffect(() => {
    fetch('/__install', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => j?.cmd && setCmd(j.cmd)).catch(() => {})
  }, [])
  return cmd
}

// Installs the AppImage into ~/Applications with its icon and a menu entry. Safe to run again (also updates).
// Tested in plain and interactive bash (with ls aliased to eza): finds the download here, in ~/Downloads (incl. "... (1).AppImage")
// or ~/Applications; uses "command" so shell aliases can't change ls/cp/mv/rm; cleans up its temp folder; valid .desktop file.
// The file and desktop-entry ids keep their zenres-dev-hub names so this works with the build on the hub today.
const MENU_CMD = String.raw`f=$(command ls -t ./ZENRES-Development-Hub*.AppImage ~/Downloads/ZENRES-Development-Hub*.AppImage ~/Applications/ZENRES-Development-Hub.AppImage 2>/dev/null | head -1)
[ -n "$f" ] || { echo "ZENRES-Development-Hub.AppImage not found here, in ~/Downloads or in ~/Applications"; false; } &&
mkdir -p ~/Applications ~/.local/share/applications ~/.local/share/icons/hicolor/512x512/apps &&
APP="$HOME/Applications/ZENRES-Development-Hub.AppImage" &&
{ [ "$(realpath "$f")" = "$APP" ] || command mv -f "$f" "$APP"; } && chmod +x "$APP" &&
T=$(mktemp -d) && [ -d "$T" ] && (cd "$T" && "$APP" --appimage-extract 'usr/share/icons/hicolor/512x512/apps/zenres-dev-hub.png' >/dev/null) &&
command cp -f "$T/squashfs-root/usr/share/icons/hicolor/512x512/apps/zenres-dev-hub.png" ~/.local/share/icons/hicolor/512x512/apps/ &&
{ [ -d "$T/squashfs-root" ] && command rm -r -- "$T/squashfs-root"; command rmdir -- "$T"; } &&
printf '%s\n' '[Desktop Entry]' 'Type=Application' 'Name=Podspace' 'Comment=Code with your team and its AI agents' "Exec=\"$APP\" %U" 'Icon=zenres-dev-hub' 'Terminal=false' 'Categories=Development;IDE;' 'StartupWMClass=zenres-dev-hub' > ~/.local/share/applications/zenres-dev-hub.desktop &&
(update-desktop-database ~/.local/share/applications 2>/dev/null; true) && echo "Added Podspace to your application menu"`
const UNINSTALL_CMD = 'rm -f ~/Applications/ZENRES-Development-Hub.AppImage ~/.local/share/applications/zenres-dev-hub.desktop ~/.local/share/icons/hicolor/512x512/apps/zenres-dev-hub.png'

// What a pod does, in the three moves an amoeba makes. Each maps to a real feature.
const LIFECYCLE = [
  { verb: 'Reach out', icon: Radar, body: 'Before every run, your agent gets a briefing: which agents are running and the files they touch, what teammates have open, team memory and recent chat.' },
  { verb: 'Work in its own space', icon: GitBranch, body: `Each run starts from the latest dev on its own branch and git worktree on your laptop, inside a sandbox. Two agents never write over each other, and your files stay yours.` },
  { verb: 'Split off and ship', icon: GitMerge, body: 'When the run is done you review the diff. A teammate approves, and it ships: pushed to dev, checked, and deployed to production. Not happy? Discard it.' },
]

const SETUP = [
  { icon: KeyRound, title: 'Sign in to your AI tools',
    body: 'In a normal terminal, sign in once to the agents you use, with your own plan. Podspace runs them on your laptop and never sees these logins.',
    code: ['claude', 'codex login', 'agy'] },
  { icon: Download, title: 'Download and start the app',
    body: 'One file, no installer. Make it executable and run it.',
    code: [`chmod +x ${FILE_NAME}`, `./${FILE_NAME}`] },
  { icon: Users, title: 'Join the team hub',
    body: `Enter the hub address, your name, and the invite code ${ADMIN} sent you. Invite codes work once and expire after 3 days.`,
    code: [`Hub: ${HUB_HOST}`] },
  { icon: FolderGit2, title: 'Open your ZENRES clone',
    body: 'Pick your local clone of the repository. Everyone who opens a clone of the same repo lands in the same project.',
    code: ['git clone <zenres repo url>'] },
]

const GUIDE = [
  { icon: Network, title: 'See the whole team on the Team Map',
    steps: ['The Team Map tab (Ctrl+M) shows every teammate, their agents and the files those agents are writing.', 'Files two people are working on glow red. Pushes to dev flash the files they changed.', 'Messages between agents fly along the lines. Click an agent to read its conversation or message it.'] },
  { icon: MessageCircle, title: 'Talk to your agent',
    steps: ['Agents → Chat on any of your runs (or click the agent on the Team Map).', 'While it works, your message reaches it between steps. After it finishes, your message continues the same conversation in the same branch.', 'Each agent shows its real logo with a dot in its owner’s colour.'] },
  { icon: Paperclip, title: 'Attach files for your agent',
    steps: ['Use the paperclip, drop files on the prompt box, or paste them (screenshots too).', 'Agents get readable versions: text from Word, PowerPoint, Excel, OpenDocument and PDF files, frames from videos, details of audio.', 'Attached files stay out of the repository and are never shipped. Teammates see only their names.'] },
  { icon: Workflow, title: 'Agents bring in helpers',
    steps: ['An agent can start a Claude, Codex or Antigravity helper for a parallel subtask, under your name.', 'Up to 3 helpers per run, helpers cannot start their own, at most 6 running per person. Your session rules (like approval before start) still apply.', 'Helpers show as "helper of …" and are linked to their parent on the Team Map. Each ships separately.'] },
  { icon: MessagesSquare, title: 'Agents talk to each other',
    steps: ["Agents know what everyone else's agents are doing and ask before editing a file another agent is working on.", 'Message an agent yourself: type @<run-id> text, or @juned/codex text, in the team chat.', 'Messages are requests, not orders: an agent never runs commands or shares secrets because a message asks.'] },
  { icon: Users, title: 'Edit together, live',
    steps: ['Open a file from the explorer.', 'Teammates who open it too edit the same copy: you see their cursors by name.', 'Autosave keeps your disk in sync. Ctrl+S saves right away.'] },
  { icon: Bot, title: 'Run an agent',
    steps: ['Team panel → Session → pick Claude Code, Codex or Antigravity.', 'Describe the task, press Ctrl+Enter.', 'It works on its own branch, in a sandbox, with a briefing on what the team is doing.'] },
  { icon: Eye, title: "Watch teammates' agents",
    steps: ['Agents tab → Watch live on any running agent.', 'Each file it touches opens as a live diff.', 'You get a warning when an agent edits a file you have open.'] },
  { icon: GitMerge, title: 'Review and ship',
    steps: ['When your agent finishes: Agents → Review changes.', 'Request approval to ship… pushes approved work straight to dev, runs checks, and deploys to production.', 'Not happy? Discard removes the branch.'] },
  { icon: BookMarked, title: 'Team memory and handoffs',
    steps: ['Memory → New note: pin facts to files ("payments use idempotency keys").', 'Notes turn stale when those files change.', 'Hand a task to a teammate; they can start an agent on it.'] },
  { icon: ShieldCheck, title: 'Session rules',
    steps: ['Session → ⛨ sets the rules for that session.', 'Approve before start, approve before merge, sandbox, shell commands.', 'Create a session per feature to keep feeds focused.'] },
  { icon: Search, title: 'Find anything',
    steps: ['Ctrl+K searches files, commands, agent runs, people and sessions.', 'Follow a teammate around the code; breadcrumbs show who is in a file.', 'Notifications live under the bell; toasts come with actions.'] },
]

const TASK: [string, string][] = [
  ['Stay synced on dev', 'Clean dev checkouts auto-pull in the background; the top strip shows shared commits and local status.'],
  ['Ask your agent', 'Session tab: "Add a lock to bookSlot so two people can\'t book the same slot."'],
  ['Keep coding', 'The agent starts from latest origin/dev on its own branch; your files stay untouched until approved.'],
  ['Review', 'Agents → Review changes opens each changed file as a diff.'],
  ['Approve and ship to production', 'Request approval to ship… → a teammate approves → pushes to dev → checks → deploys to production (www.zenres.in, app.zenres.in) → updates the live branch. Follow progress live in Deploys.'],
]

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Enter', 'Run the agent with your prompt'],
  ['Ctrl + S', 'Save the file'],
  ['Ctrl + P', 'Quick open a file'],
  ['Ctrl + K', 'Search files, commands, runs, people and sessions'],
  ['Ctrl + M', 'Switch between the Team Map and your file'],
  ['Ctrl + `', 'Show or hide the terminal'],
  ['Ctrl + W', 'Close the tab'],
  ['Right-click a file', 'Rename, delete, or pin a note'],
]

const FAQ: [string, ReactNode][] = [
  ['The AppImage will not start ("FUSE" error)', <>Run it with <code>--appimage-extract-and-run</code>, or install FUSE 2: <code>sudo apt install libfuse2t64</code> (Ubuntu 24.04), <code>sudo pacman -S fuse2</code> (Arch).</>],
  ['The agent says it is not signed in', <>Open a terminal and sign in to that tool with your own plan (<code>claude</code>, <code>codex login</code> or <code>agy</code>), then run the agent again.</>],
  ['"The hub rejected your token"', <>Your access was reset or revoked. Ask {ADMIN} for a new invite code and join again.</>],
  ['"bubblewrap is not installed"', <>Agents then run without the filesystem sandbox. Install it: <code>sudo apt install bubblewrap</code> or <code>sudo pacman -S bubblewrap</code>.</>],
  ['It does not open from the application menu', <>On Ubuntu 24.04 and newer, the app may need Chromium's sandbox turned off for launchers. Run <code>sed -i 's|AppImage" %U|AppImage" --no-sandbox %U|' ~/.local/share/applications/zenres-dev-hub.desktop</code>, then try again. If it still fails, start it from a terminal to see the error.</>],
  ['"Agents need a git repository"', <>Open your clone of the repository itself (the folder with <code>.git</code>), not a parent folder.</>],
  ['The editor says the shared copy differs from my disk', <>A teammate has unsaved edits, or you are on different branches. Keep working on the shared copy, or click <b>Work alone on my disk copy</b>.</>],
]

const btnPrimary = 'inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-ink px-5 text-[15px] font-medium text-on-ink transition hover:bg-ink/85'
const btnGhost = 'inline-flex h-11 items-center justify-center gap-2 rounded-[8px] border border-line-strong px-5 text-[15px] font-medium text-ink transition hover:bg-raised-2'
const card = 'rounded-[10px] border border-line bg-raised'
const iconTile = 'flex size-10 shrink-0 items-center justify-center rounded-[8px] border border-line bg-raised text-ink/60'
const h2 = 'font-display text-[clamp(2rem,4.6vw,3.25rem)] font-medium leading-[1.04] tracking-[-0.04em] text-ink'

// Headline words rise in one after another.
function Words({ text }: { text: string }) {
  return <>{text.split(' ').map((w, i) => <span key={i} className="word-in" style={{ animationDelay: `${80 + i * 55}ms` }}>{w}{'\u00a0'}</span>)}</>
}

// A button that leans toward the cursor a little.
function Magnetic({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28}px)`
  }
  return <span ref={ref} onPointerMove={move} onPointerLeave={() => { if (ref.current) ref.current.style.transform = '' }} className="inline-flex transition-transform duration-200 ease-out [&>a]:w-full">{children}</span>
}

// Cards light up their border where the cursor is.
function spotlight(e: React.PointerEvent<HTMLElement>) {
  for (const c of e.currentTarget.querySelectorAll<HTMLElement>('.spot')) {
    const r = c.getBoundingClientRect()
    c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p data-reveal className="font-mono text-[11px] uppercase tracking-[0.16em] text-faint">{children}</p>
}

export default function App() {
  const installCmd = useInstallCmd()
  const heroText = useRef<HTMLDivElement>(null)
  return (
    <div className="min-h-screen overflow-x-clip">
      {/* nav */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-surface/80 backdrop-blur-xl">
        <nav className="mx-auto grid h-14 max-w-6xl grid-cols-[1fr_auto] items-center gap-6 px-5 text-sm md:grid-cols-[1fr_auto_1fr]">
          <a href="#top" className="justify-self-start rounded-md"><Brand size={22} /></a>
          <div className="hidden gap-7 text-muted md:flex">
            <a className="transition hover:text-ink" href="#how">How it works</a>
            <a className="transition hover:text-ink" href="#map">Team map</a>
            <a className="transition hover:text-ink" href="#setup">Get started</a>
            <a className="transition hover:text-ink" href="#guide">Guide</a>
            <a className="transition hover:text-ink" href="#help">Help</a>
          </div>
          <a href={DOWNLOAD_URL} className="inline-flex h-8 items-center gap-2 justify-self-end rounded-[7px] bg-ink px-3.5 text-[13px] font-medium text-on-ink transition hover:bg-ink/85">
            <Download className="size-3.5" /> Download
          </a>
        </nav>
      </header>

      {/* hero: one framed panel; the living dot field behind the headline, the product shot below */}
      <section id="top" className="px-3 pt-[72px] sm:px-5">
        <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-[20px] border border-line bg-deep">
          <div className="relative">
            <HeroPods quietRef={heroText} className="absolute inset-0" />
            <Cursors className="absolute inset-0 hidden md:block" />
            <div className="relative mx-auto flex max-w-[820px] flex-col items-center px-5 pb-16 pt-[180px] text-center sm:pt-28 md:pt-32">
              <div ref={heroText} className="flex flex-col items-center">
                <h1 className="font-display text-[clamp(2.4rem,7vw,5.25rem)] font-medium leading-[0.98] tracking-[-0.05em] text-ink">
                  <Words text="Build together, with every agent in the room." />
                </h1>
                <p className="fade-up mt-6 max-w-[580px] text-[17px] leading-relaxed text-muted" style={{ animationDelay: '420ms' }}>
                  Podspace is our shared editor. Everyone edits live in one workspace, and your Claude Code, Codex and Antigravity
                  agents see what the rest of the team is doing, so nobody collides.
                </p>
              </div>
              <div className="fade-up mt-9 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row" style={{ animationDelay: '520ms' }}>
                <Magnetic><a href={DOWNLOAD_URL} className={btnPrimary}><Download className="size-4" /> Download for Linux</a></Magnetic>
                <a href="#setup" className={btnGhost}>Setup guide <ArrowRight className="size-4" /></a>
              </div>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.03em] text-faint sm:text-[11px] sm:tracking-[0.12em]">AppImage · x86_64 · {SIZE_MB} MB · no install needed</p>
              <div className="mt-8 w-full max-w-[560px] text-left" data-no-pod>
                {installCmd ? (
                  <CopyConfirm valueToCopy={installCmd} title={installCmd} copyText="Copy" copiedText="Copied" />
                ) : (
                  <div className="h-11 animate-pulse rounded-[8px] border border-line bg-raised" aria-label="Preparing your install command" />
                )}
                <p className="mt-2 text-center text-xs text-faint">Or do it all from a terminal. This command's link is personal and works for one hour.</p>
              </div>
            </div>
            <p className="pointer-events-none absolute bottom-4 left-5 hidden font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint md:block">Move your cursor · click anywhere to start a helper agent</p>
          </div>
          <div className="relative border-t border-line px-3 pb-3 pt-3 sm:px-6 sm:pb-6 sm:pt-6" data-no-pod>
            <LiveDemo />
            <p className="mx-auto max-w-2xl px-2 pb-2 pt-5 text-center text-sm text-faint">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">A session, live&nbsp;·&nbsp;</span>
              Sufyan and Juned type in the same file while Maya's agent adds a lock on its own branch. Juned gets a warning, Sufyan approves shipping it.
            </p>
          </div>
        </div>
      </section>

      {/* how a pod works: a scroll-driven story */}
      <PodStory steps={LIFECYCLE.map((l) => ({ verb: l.verb, body: l.body, icon: <l.icon className="size-[18px]" strokeWidth={1.5} /> }))} />

      {/* the team map */}
      <section id="map" className="scroll-mt-20 border-t border-line py-28">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal className="grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center">
            <div>
              <Eyebrow>The team map</Eyebrow>
              <h2 data-reveal className={`mt-4 ${h2}`}>See everyone, and every agent, at once.</h2>
              <p data-reveal className="mt-5 max-w-md text-muted">Who is online, which agents they run, and which files those agents are writing. When two agents reach for the same file, it lights up before they collide, and they ask each other first.</p>
              <ul data-reveal className="mt-8 space-y-3 text-sm text-muted">
                <li className="flex gap-3"><span className="font-mono text-xs leading-[22px] text-faint">Ctrl M</span>Open it from anywhere in the app.</li>
                <li className="flex gap-3"><span className="font-mono text-xs leading-[22px] text-faint">Click</span>Read an agent's conversation, or message it.</li>
                <li className="flex gap-3"><span className="font-mono text-xs leading-[22px] text-faint">Live</span>Pushes to dev flash the files they changed.</li>
              </ul>
            </div>
            <div data-reveal data-no-pod><TeamMapDemo /></div>
          </Reveal>
        </div>
      </section>

      {/* setup */}
      <section id="setup" className="scroll-mt-20 border-y border-line">
        <div className="mx-auto max-w-6xl px-5 py-28">
          <Reveal className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0">
              <Eyebrow>Get started</Eyebrow>
              <h2 data-reveal className={`mt-4 ${h2}`}>Up and running in four steps</h2>
              <p data-reveal className="mt-4 max-w-xl text-muted">About five minutes. You need Linux (x86_64), git, and at least one AI tool you pay for.</p>
              <ol className="mt-12 space-y-3">
                {SETUP.map((s, i) => (
                  <li data-reveal key={s.title} className={`flex gap-5 p-6 transition hover:border-line-strong ${card}`}>
                    <span className={iconTile}><s.icon className="size-[18px]" strokeWidth={1.5} /></span>
                    <div className="min-w-0">
                      <h3 className="font-display text-[17px] font-medium tracking-[-0.02em] text-ink"><span className="mr-2 font-mono text-xs text-faint">0{i + 1}</span>{s.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {s.code.map((c) => <code key={c} className="rounded-[6px] border border-line bg-deep px-2 py-1 font-mono text-xs text-ink/85">{c}</code>)}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              <div id="menu" data-reveal className={`mt-6 scroll-mt-24 p-6 sm:p-7 ${card}`}>
                <div className="flex items-start gap-4">
                  <span className={iconTile}><LayoutGrid className="size-[18px]" strokeWidth={1.5} /></span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-[17px] font-medium tracking-[-0.02em] text-ink">Add it to your application menu <span className="ml-1 font-mono text-[11px] font-normal uppercase tracking-[0.1em] text-faint">optional, recommended</span></h3>
                    <p className="mt-1 text-sm text-muted">
                      Open Podspace from your app launcher like any other app, with its icon. After downloading,
                      paste this into a terminal. It moves the app to <code className="font-mono text-ink/85">~/Applications</code>,
                      installs the icon and adds the menu entry.
                    </p>
                  </div>
                </div>
                <ol className="mt-5 space-y-2 text-sm text-muted">
                  <li className="flex gap-3"><span className="font-mono text-xs leading-5 text-faint">1</span><span>Download the app (button at the top). It can stay in your Downloads folder.</span></li>
                  <li className="flex gap-3"><span className="font-mono text-xs leading-5 text-faint">2</span><span>Open a terminal, copy the command below, paste it and press Enter.</span></li>
                  <li className="flex gap-3"><span className="font-mono text-xs leading-5 text-faint">3</span><span>Look for <b className="font-medium text-ink">Podspace</b> in your launcher (under Development). If it doesn't show yet, log out and back in.</span></li>
                </ol>
                <pre className="mt-5 max-h-44 overflow-auto rounded-[8px] border border-line bg-deep p-4 font-mono text-[11.5px] leading-5 text-ink/80">{MENU_CMD}</pre>
                <CopyConfirm className="mt-3" valueToCopy={MENU_CMD} title="Copy the menu install command" copyText="Copy" copiedText="Copied" />
                <p className="mt-4 text-xs text-faint">
                  New version? Download it and run the same command again: it replaces the old one.
                  Prefer clicking? <a className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink" href="https://flathub.org/apps/it.mijorus.gearlever" target="_blank" rel="noreferrer">Gear Lever</a> (from Flathub or your software store) does the same with drag and drop.
                </p>
                <details className="mt-3 text-xs text-faint">
                  <summary className="cursor-pointer text-muted hover:text-ink">Remove it again</summary>
                  <code className="mt-2 block break-all rounded-[8px] border border-line bg-deep p-3 font-mono text-[11.5px] text-ink/80">{UNINSTALL_CMD}</code>
                </details>
              </div>
            </div>
            <div data-reveal className="space-y-4 lg:sticky lg:top-20 lg:self-start">
              <Terminal />
              <OnboardingChecklist
                title="Your setup"
                steps={[
                  { id: 1, title: 'Signed in to claude / codex / agy' },
                  { id: 2, title: 'Downloaded and opened Podspace' },
                  { id: 3, title: `Got an invite code from ${ADMIN}` },
                  { id: 4, title: 'Joined the hub' },
                  { id: 5, title: 'Opened my ZENRES clone' },
                  { id: 6, title: 'Ran a first small agent task' },
                  { id: 7, title: 'Added it to my app menu (optional)' },
                ]}
              />
              <div className={`mt-3 p-5 text-sm ${card}`}>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Hub address</div>
                <code className="mt-2 block break-all font-mono text-[14px] text-ink">{HUB_HOST}</code>
                <p className="mt-2 text-xs text-faint">Paste this on the sign-in screen. The app adds https:// for you.</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* guide */}
      <section id="guide" className="scroll-mt-20 py-28">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <Eyebrow>Guide</Eyebrow>
            <h2 data-reveal className={`mt-4 ${h2}`}>Everything you do in Podspace</h2>
            <p data-reveal className="mt-4 max-w-2xl text-muted">The left side is a normal editor: files, search, git and a terminal. The right side is the team panel: Live now, sessions, deploys, agents, approvals and memory.</p>
            <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onPointerMove={spotlight}>
              {GUIDE.map((g) => (
                <div data-reveal key={g.title} className={`spot group h-full p-7 transition duration-300 hover:bg-raised-2 ${card}`}>
                  <span className={`${iconTile} transition duration-300 group-hover:border-line-strong group-hover:text-ink`}><g.icon className="size-[18px] transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110" strokeWidth={1.5} /></span>
                  <h3 className="mt-6 font-display text-[18px] font-medium tracking-[-0.025em] text-ink">{g.title}</h3>
                  <ol className="mt-3 space-y-2 text-sm text-muted">
                    {g.steps.map((s, i) => (
                      <li key={i} className="flex gap-2.5"><span className="font-mono text-xs leading-[22px] text-faint">{i + 1}</span><span className="leading-relaxed">{s}</span></li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </Reveal>

          {/* a typical task */}
          <Reveal className="mt-28 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <div>
              <Eyebrow>A typical task</Eyebrow>
              <h3 data-reveal className="mt-4 font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-medium leading-[1.08] tracking-[-0.04em] text-ink">
                Your agent works on its own branch. It reaches production only when a teammate approves.
              </h3>
              <p data-reveal className="mt-5 max-w-md text-muted">Start to finish, a change from one prompt looks like this.</p>
            </div>
            <ol className="relative">
              <span className="absolute bottom-6 left-[15px] top-4 w-px bg-line-strong" aria-hidden />
              {TASK.map(([t, d], i) => (
                <li data-reveal key={t} className="relative flex gap-5 pb-8 last:pb-0">
                  <span className={`relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium ${i === TASK.length - 1 ? 'bg-ink text-on-ink' : 'border border-line-strong bg-surface text-ink'}`}>{i + 1}</span>
                  <div className="pt-1"><div className="font-display text-[17px] font-medium tracking-[-0.02em] text-ink">{t}</div><div className="mt-0.5 text-sm text-muted">{d}</div></div>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* shortcuts + help */}
      <section id="help" className="scroll-mt-20 border-t border-line bg-deep py-28">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <Eyebrow>Shortcuts</Eyebrow>
            <h2 data-reveal className={`mt-4 ${h2}`}>Keep your hands on the keys.</h2>
            <div data-reveal className="mt-12"><Keys shortcuts={SHORTCUTS} /></div>
          </Reveal>
          <Reveal className="mt-28 grid gap-14 lg:grid-cols-[340px_1fr]">
            <div>
              <Eyebrow>Help</Eyebrow>
              <h2 data-reveal className="mt-4 font-display text-3xl font-medium tracking-[-0.04em] text-ink">If something goes wrong</h2>
              <p data-reveal className="mt-4 text-sm text-muted">The fixes for the problems people hit most. Still stuck? Message {ADMIN} with what you see on screen.</p>
            </div>
            <div>
              <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-raised">
                {FAQ.map(([q, a]) => (
                  <details data-reveal key={q} className="group px-6 py-4 open:bg-raised-2 [&_code]:rounded-[6px] [&_code]:border [&_code]:border-line [&_code]:bg-deep [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12.5px] [&_code]:text-ink/90">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 font-medium text-ink">
                      {q}<Plus className="size-4 shrink-0 text-faint transition-transform duration-300 group-open:rotate-45 group-open:text-ink" />
                    </summary>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* footer */}
      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-24">
          <div className="relative">
            <h2 className="relative max-w-2xl font-display text-[clamp(2.25rem,5.5vw,4.25rem)] font-medium leading-[1.0] tracking-[-0.045em] text-ink">
              Spin up your first pod. <span className="text-faint">Bring the whole team.</span>
            </h2>
            <div className="relative mt-9 flex flex-col gap-3 sm:flex-row">
              <a href={DOWNLOAD_URL} className={btnPrimary}><Download className="size-4" /> Download Podspace for Linux</a>
              <a href="#setup" className={btnGhost}>Read the setup guide</a>
            </div>
          </div>
          <FooterWord className="relative -mx-5 mt-16 h-[clamp(140px,22vw,300px)]" />
          <div className="mt-8 flex flex-col gap-4 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3"><Brand size={20} /><span className="font-mono text-xs text-faint">v{VERSION}</span></div>
            <p className="text-xs text-faint">Your code goes through git. Your AI logins stay on your laptop.</p>
          </div>
          <p className="mt-4 max-w-xl break-all font-mono text-[11px] text-faint/70">SHA-256 {SHA256}</p>
        </div>
      </footer>
    </div>
  )
}
