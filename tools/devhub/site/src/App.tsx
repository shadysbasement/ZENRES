import { Download, LayoutGrid, Users, Bot, Eye, GitMerge, BookMarked, ShieldCheck, KeyRound, FolderGit2, ArrowRight, Network, MessagesSquare, MessageCircle, Workflow } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import Aurora from '@/components/reactbits/Aurora'
import SplitText from '@/components/reactbits/SplitText'
import ShinyText from '@/components/reactbits/ShinyText'
import SpotlightCard from '@/components/reactbits/SpotlightCard'
import ParticleButton from '@/components/kokonutui/particle-button'
import CopyConfirm from '@/components/watermelon/copy-confirm'
import { OnboardingChecklist } from '@/components/watermelon/onboarding-checklist'
import LiveDemo from '@/components/LiveDemo'
import Reveal from '@/components/Reveal'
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

function startDownload() {
  const a = document.createElement('a')
  a.href = DOWNLOAD_URL
  a.download = FILE_NAME
  document.body.append(a); a.click(); a.remove()
}

// Installs the AppImage into ~/Applications with its icon and a menu entry. Safe to run again (also updates).
// Tested in plain and interactive bash (with ls aliased to eza): finds the download here, in ~/Downloads (incl. "... (1).AppImage")
// or ~/Applications; uses "command" so shell aliases can't change ls/cp/mv/rm; cleans up its temp folder; valid .desktop file.
const MENU_CMD = String.raw`f=$(command ls -t ./ZENRES-Development-Hub*.AppImage ~/Downloads/ZENRES-Development-Hub*.AppImage ~/Applications/ZENRES-Development-Hub.AppImage 2>/dev/null | head -1)
[ -n "$f" ] || { echo "ZENRES-Development-Hub.AppImage not found here, in ~/Downloads or in ~/Applications"; false; } &&
mkdir -p ~/Applications ~/.local/share/applications ~/.local/share/icons/hicolor/512x512/apps &&
APP="$HOME/Applications/ZENRES-Development-Hub.AppImage" &&
{ [ "$(realpath "$f")" = "$APP" ] || command mv -f "$f" "$APP"; } && chmod +x "$APP" &&
T=$(mktemp -d) && [ -d "$T" ] && (cd "$T" && "$APP" --appimage-extract 'usr/share/icons/hicolor/512x512/apps/zenres-dev-hub.png' >/dev/null) &&
command cp -f "$T/squashfs-root/usr/share/icons/hicolor/512x512/apps/zenres-dev-hub.png" ~/.local/share/icons/hicolor/512x512/apps/ &&
{ [ -d "$T/squashfs-root" ] && command rm -r -- "$T/squashfs-root"; command rmdir -- "$T"; } &&
printf '%s\n' '[Desktop Entry]' 'Type=Application' 'Name=ZENRES Development Hub' 'Comment=Code on ZENRES with your team and its AI agents' "Exec=\"$APP\" %U" 'Icon=zenres-dev-hub' 'Terminal=false' 'Categories=Development;IDE;' 'StartupWMClass=zenres-dev-hub' > ~/.local/share/applications/zenres-dev-hub.desktop &&
(update-desktop-database ~/.local/share/applications 2>/dev/null; true) && echo "Added ZENRES Development Hub to your application menu"`
const UNINSTALL_CMD = 'rm -f ~/Applications/ZENRES-Development-Hub.AppImage ~/.local/share/applications/zenres-dev-hub.desktop ~/.local/share/icons/hicolor/512x512/apps/zenres-dev-hub.png'

const SETUP = [
  {
    icon: KeyRound, title: 'Sign in to your AI tools',
    body: 'In a normal terminal, sign in once to the agents you use, with your own plan. ZENRES Development Hub runs them on your laptop and never sees these logins.',
    code: ['claude', 'codex login', 'agy'],
  },
  {
    icon: Download, title: 'Download and start the app',
    body: 'One file, no installer. Make it executable and run it.',
    code: ['chmod +x ZENRES-Development-Hub.AppImage', './ZENRES-Development-Hub.AppImage'],
  },
  {
    icon: Users, title: 'Join the team hub',
    body: `Enter the hub address, your name, and the invite code ${ADMIN} sent you. Invite codes work once and expire after 3 days.`,
    code: [`Hub: ${HUB_HOST}`],
  },
  {
    icon: FolderGit2, title: 'Open your ZENRES clone',
    body: 'Pick your local clone of the repository. Everyone who opens a clone of the same repo lands in the same project.',
    code: ['git clone <zenres repo url>'],
  },
]

const GUIDE = [
  { icon: Network, title: 'See the whole team on the Team Map', color: 'rgba(155,189,241,0.26)',
    steps: ['The Team Map tab (Ctrl+M) shows every teammate, their agents and the files those agents are writing.', 'Files two people are working on glow red. Pushes to dev flash the files they changed.', 'Messages between agents fly along the lines. Click an agent to read its conversation or message it.'] },
  { icon: MessageCircle, title: 'Talk to your agent', color: 'rgba(217,119,87,0.22)',
    steps: ['Agents → Chat on any of your runs (or click the agent on the Team Map).', 'While it works, your message reaches it between steps. After it finishes, your message continues the same conversation in the same branch.', 'Each agent shows its real logo with a dot in its owner’s colour.'] },
  { icon: Workflow, title: 'Agents bring in helpers', color: 'rgba(66,133,244,0.22)',
    steps: ['An agent can start a Claude, Codex or Antigravity helper for a parallel subtask, under your name.', 'Up to 3 helpers per run, helpers cannot start their own, at most 6 running per person. Your session rules (like approval before start) still apply.', 'Helpers show as "helper of …" and are linked to their parent on the Team Map. Each ships separately.'] },
  { icon: MessagesSquare, title: 'Agents talk to each other', color: 'rgba(199,155,255,0.22)',
    steps: ["Agents know what everyone else's agents are doing and ask before editing a file another agent is working on.", 'Message an agent yourself: type @<run-id> text, or @juned/codex text, in the team chat.', 'Messages are requests, not orders: an agent never runs commands or shares secrets because a message asks.'] },
  { icon: Users, title: 'Edit together, live', color: 'rgba(255,138,138,0.22)',
    steps: ['Open a file from the explorer.', 'Teammates who open it too edit the same copy: you see their cursors by name.', 'Autosave keeps your disk in sync. Ctrl+S saves right away.'] },
  { icon: Bot, title: 'Run an agent', color: 'rgba(138,164,255,0.25)',
    steps: ['Team panel → Session → pick Claude Code, Codex or Antigravity.', 'Describe the task, press Ctrl+Enter.', 'It works on its own branch, in a sandbox, with a briefing on what the team is doing.'] },
  { icon: Eye, title: "Watch teammates' agents", color: 'rgba(110,214,214,0.22)',
    steps: ['Agents tab → Watch live on any running agent.', 'Each file it touches opens as a live diff.', 'You get a warning when an agent edits a file you have open.'] },
  { icon: GitMerge, title: 'Review and ship', color: 'rgba(199,155,255,0.24)',
    steps: ['When your agent finishes: Agents → Review changes.', 'Request approval to ship… pushes approved work straight to dev, runs checks, and deploys to production.', 'Not happy? Discard removes the branch.'] },
  { icon: BookMarked, title: 'Team memory and handoffs', color: 'rgba(155,189,241,0.2)',
    steps: ['Memory → New note: pin facts to files ("payments use idempotency keys").', 'Notes turn stale when those files change.', 'Hand a task to a teammate; they can start an agent on it.'] },
  { icon: ShieldCheck, title: 'Session rules', color: 'rgba(127,217,154,0.2)',
    steps: ['Session → ⛨ sets the rules for that session.', 'Approve before start, approve before merge, sandbox, shell commands.', 'Create a session per feature to keep feeds focused.'] },
]

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Enter', 'Run the agent with your prompt'],
  ['Ctrl + S', 'Save the file'],
  ['Ctrl + P', 'Quick open a file'],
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

export default function App() {
  const installCmd = useInstallCmd()
  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* nav */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-[#07070a]/70 backdrop-blur-xl">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5 text-sm">
          <a href="#top" className="shrink-0"><Brand size={22} /></a>
          <div className="hidden gap-5 text-zinc-400 md:flex">
            <a className="hover:text-white" href="#setup">Get started</a>
            <a className="hover:text-white" href="#menu">App menu</a>
            <a className="hover:text-white" href="#guide">How to use it</a>
            <a className="hover:text-white" href="#help">Help</a>
          </div>
          <a href={DOWNLOAD_URL} className="ml-auto inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 font-semibold text-zinc-950 hover:bg-zinc-200">
            <Download className="size-4" /> Download
          </a>
        </nav>
      </header>

      {/* hero */}
      <section id="top" className="relative isolate pt-36 pb-20">
        <div className="absolute inset-x-0 top-0 -z-10 h-[620px] opacity-80">
          <Aurora colorStops={['#465c7b', '#9bbdf1', '#3a3d44']} amplitude={1.1} blend={0.55} speed={0.6} />
        </div>
        <div className="absolute inset-x-0 top-[420px] -z-10 h-[260px] bg-gradient-to-b from-transparent to-[#07070a]" />
        <div className="mx-auto max-w-4xl px-5 text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs backdrop-blur">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            <ShinyText text={`For the ZENRES team · Linux · v${VERSION}`} speed={3} color="#a1a1aa" shineColor="#ffffff" />
          </div>
          <SplitText
            text="Build ZENRES together, with every agent in the room."
            tag="h1"
            effect="blur"
            trigger="load"
            splitType="words"
            delay={60}
            className="mx-auto max-w-3xl text-balance text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-6xl"
          />
          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg text-zinc-400">
            ZENRES Development Hub is our shared editor. Everyone edits live in one workspace, and your Claude Code, Codex and
            Antigravity agents see what the rest of the team is doing, so nobody collides.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ParticleButton size="lg" onClick={startDownload} successLabel="Downloading…" icon={<Download className="size-4" />}>
              Download for Linux
            </ParticleButton>
            <a href="#setup" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/15 px-6 text-[15px] font-semibold text-white hover:bg-white/5">
              Setup guide <ArrowRight className="size-4" />
            </a>
          </div>
          <p className="mt-4 text-xs text-zinc-500">AppImage · x86_64 · {SIZE_MB} MB · no install needed</p>
          <div className="mx-auto mt-8 max-w-2xl">
            {installCmd ? (
              <CopyConfirm valueToCopy={installCmd} title={installCmd} copyText="Copy" copiedText="Copied" />
            ) : (
              <div className="h-11 animate-pulse rounded-full border border-white/10 bg-white/[0.03]" aria-label="Preparing your install command" />
            )}
            <p className="mt-2 text-left text-xs text-zinc-500 sm:text-center">Or do it all from a terminal. This command's link is personal and works for one hour.</p>
          </div>
        </div>
        <div className="mx-auto mt-16 max-w-5xl px-5">
          <LiveDemo />
        </div>
      </section>

      {/* setup */}
      <section id="setup" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <Reveal className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <p data-reveal className="text-sm font-semibold text-phosphor">Get started</p>
            <h2 data-reveal className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Up and running in four steps</h2>
            <p data-reveal className="mt-3 max-w-xl text-zinc-400">About five minutes. You need Linux (x86_64), git, and at least one AI tool you pay for.</p>
            <ol className="mt-10 space-y-4">
              {SETUP.map((s, i) => (
                <li data-reveal key={s.title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-phosphor/15 text-phosphor">
                    <s.icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white"><span className="mr-2 text-zinc-500">{i + 1}.</span>{s.title}</h3>
                    <p className="mt-1 text-sm text-zinc-400">{s.body}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {s.code.map((c) => <code key={c} className="rounded-md bg-black/50 px-2 py-1 font-mono text-xs text-zinc-300 ring-1 ring-white/10">{c}</code>)}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <div id="menu" data-reveal className="mt-8 scroll-mt-24 rounded-2xl border border-phosphor/25 bg-phosphor/[0.04] p-6">
              <div className="flex items-start gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-phosphor/15 text-phosphor"><LayoutGrid className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-white">Add it to your application menu <span className="ml-1 text-xs font-normal text-zinc-500">optional, recommended</span></h3>
                  <p className="mt-1 text-sm text-zinc-400">
                    Open ZENRES Development Hub from your app launcher like any other app, with its icon. After downloading,
                    paste this into a terminal. It moves the app to <code className="font-mono text-zinc-300">~/Applications</code>,
                    installs the icon and adds the menu entry.
                  </p>
                </div>
              </div>
              <ol className="mt-5 space-y-2 text-sm text-zinc-400">
                <li className="flex gap-2"><span className="font-mono text-xs leading-5 text-zinc-600">1</span><span>Download the app (button at the top). It can stay in your Downloads folder.</span></li>
                <li className="flex gap-2"><span className="font-mono text-xs leading-5 text-zinc-600">2</span><span>Open a terminal, copy the command below, paste it and press Enter.</span></li>
                <li className="flex gap-2"><span className="font-mono text-xs leading-5 text-zinc-600">3</span><span>Look for <b className="font-medium text-zinc-200">ZENRES Development Hub</b> in your launcher (under Development). If it doesn't show yet, log out and back in.</span></li>
              </ol>
              <pre className="mt-4 max-h-44 overflow-auto rounded-xl bg-black/60 p-4 font-mono text-[11.5px] leading-5 text-zinc-300 ring-1 ring-white/10">{MENU_CMD}</pre>
              <CopyConfirm className="mt-3" valueToCopy={MENU_CMD} title="Copy the menu install command" copyText="Copy" copiedText="Copied" />
              <p className="mt-4 text-xs text-zinc-500">
                New version? Download it and run the same command again: it replaces the old one.
                Prefer clicking? <a className="text-phosphor underline-offset-2 hover:underline" href="https://flathub.org/apps/it.mijorus.gearlever" target="_blank" rel="noreferrer">Gear Lever</a> (from Flathub or your software store) does the same with drag and drop.
              </p>
              <details className="mt-3 text-xs text-zinc-500">
                <summary className="cursor-pointer text-zinc-400 hover:text-zinc-200">Remove it again</summary>
                <code className="mt-2 block break-all rounded-lg bg-black/60 p-3 font-mono text-[11.5px] text-zinc-300 ring-1 ring-white/10">{UNINSTALL_CMD}</code>
              </details>
            </div>
          </div>
          <div data-reveal className="lg:sticky lg:top-24 lg:self-start">
            <OnboardingChecklist
              title="Your setup"
              steps={[
                { id: 1, title: 'Signed in to claude / codex / agy' },
                { id: 2, title: 'Downloaded and opened ZENRES Development Hub' },
                { id: 3, title: `Got an invite code from ${ADMIN}` },
                { id: 4, title: 'Joined the hub' },
                { id: 5, title: 'Opened my ZENRES clone' },
                { id: 6, title: 'Ran a first small agent task' },
                { id: 7, title: 'Added it to my app menu (optional)' },
              ]}
            />
            <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm">
              <div className="font-semibold text-white">Hub address</div>
              <code className="mt-1 block break-all font-mono text-[13px] text-phosphor">{HUB_HOST}</code>
              <p className="mt-2 text-xs text-zinc-500">Paste this on the sign-in screen. The app adds https:// for you.</p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* guide */}
      <section id="guide" className="scroll-mt-20 border-y border-white/5 bg-white/[0.015] py-24">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <p data-reveal className="text-sm font-semibold text-phosphor">How to use it</p>
            <h2 data-reveal className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Everything you do in ZENRES Development Hub</h2>
            <p data-reveal className="mt-3 max-w-2xl text-zinc-400">The left side is a normal editor: files, search, git and a terminal. The right side is the team panel: Live now, sessions, deploys, agents, approvals and memory.</p>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GUIDE.map((g) => (
                <div data-reveal key={g.title}>
                  <SpotlightCard spotlightColor={g.color} className="h-full rounded-2xl p-6">
                    <g.icon className="size-6 text-white" />
                    <h3 className="mt-4 text-lg font-semibold text-white">{g.title}</h3>
                    <ol className="mt-3 space-y-2 text-sm text-zinc-400">
                      {g.steps.map((s, i) => (
                        <li key={i} className="flex gap-2"><span className="font-mono text-xs leading-5 text-zinc-600">{i + 1}</span><span>{s}</span></li>
                      ))}
                    </ol>
                  </SpotlightCard>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal className="mt-20 grid items-center gap-10 lg:grid-cols-2">
            <figure data-reveal>
              <img src="/screens/session.png" alt="ZENRES Development Hub: a teammate watching an agent's live diff, with the session feed showing the agent's steps, a collision warning and an approved merge" className="rounded-xl border border-white/10 shadow-2xl shadow-black/60" loading="lazy" />
              <figcaption className="mt-3 text-xs text-zinc-500">Watching a teammate's agent: the live diff on the left, its steps, the collision warning and the merge approval on the right.</figcaption>
            </figure>
            <div>
              <h3 data-reveal className="text-2xl font-semibold text-white">A typical task, start to finish</h3>
              <ol className="mt-6 space-y-5">
                {[
                  ['Stay synced on dev', 'Clean dev checkouts auto-pull in the background; the top strip shows shared commits and local status.'],
                  ['Ask your agent', 'Session tab: "Add a lock to bookSlot so two people can\'t book the same slot."'],
                  ['Keep coding', 'The agent starts from latest origin/dev on its own branch; your files stay untouched until approved.'],
                  ['Review', 'Agents → Review changes opens each changed file as a diff.'],
                  ['Approve and ship to production', 'Request approval to ship… → a teammate approves → pushes to dev → checks → deploys to production (www.zenres.in, app.zenres.in) → updates the live branch. Follow progress live in Deploys.'],
                ].map(([t, d], i) => (
                  <li data-reveal key={t} className="flex gap-4">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-white/15 font-mono text-xs text-zinc-300">{i + 1}</span>
                    <div><div className="font-semibold text-white">{t}</div><div className="text-sm text-zinc-400">{d}</div></div>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>
        </div>
      </section>

      {/* shortcuts + help */}
      <section id="help" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <Reveal className="grid gap-12 lg:grid-cols-[340px_1fr]">
          <div>
            <h2 data-reveal className="text-2xl font-semibold text-white">Shortcuts</h2>
            <table data-reveal className="mt-5 w-full text-sm">
              <tbody>
                {SHORTCUTS.map(([k, d]) => (
                  <tr key={k} className="border-b border-white/5">
                    <td className="whitespace-nowrap py-2.5 pr-4 align-top"><kbd>{k}</kbd></td>
                    <td className="py-2.5 text-zinc-400">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h2 data-reveal className="text-2xl font-semibold text-white">If something goes wrong</h2>
            <div className="mt-5 divide-y divide-white/5 rounded-2xl border border-white/10">
              {FAQ.map(([q, a]) => (
                <details data-reveal key={q} className="group px-5 py-4 [&_code]:rounded [&_code]:bg-white/5 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12.5px] [&_code]:text-zinc-200">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 font-medium text-zinc-100">
                    {q}<span className="text-zinc-500 transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm text-zinc-400">{a}</p>
                </details>
              ))}
            </div>
            <p data-reveal className="mt-5 text-sm text-zinc-500">Still stuck? Message {ADMIN} with what you see on screen.</p>
          </div>
        </Reveal>
      </section>

      {/* footer cta */}
      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-12 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3"><Brand size={24} /><span className="text-sm text-zinc-500">v{VERSION}</span></div>
            <p className="mt-1 text-xs text-zinc-500">Your code goes through git; your AI logins stay on your laptop. <a href="/__logout" className="underline decoration-zinc-700 underline-offset-2 hover:text-zinc-300">Sign out of this site</a></p>
            <p className="mt-2 max-w-xl break-all font-mono text-[11px] text-zinc-600">SHA-256 {SHA256}</p>
          </div>
          <a href={DOWNLOAD_URL} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200">
            <Download className="size-4" /> Download ZENRES Development Hub for Linux
          </a>
        </div>
      </footer>
    </div>
  )
}
