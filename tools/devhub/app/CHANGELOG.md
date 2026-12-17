# Changelog

## 1.5.2

- A run shipped to a project without a deploy pipeline now shows "Pushed to dev" instead of waiting on checks forever.
- A finished run with no file changes says there is nothing to ship, instead of showing no buttons. A teammate's run says only they can ship it from their machine.

## 1.5.0

Orbit brings a new midnight palette, a pixel-art observatory and a faster startup to Podspace. The previous dark palette is available as Monochrome in Settings → Appearance.

- Press Ctrl+Alt+O for the project overview. Jump back to recent files, check the branch, or save the open files as a named tab set. Ctrl+M still opens the team map.
- Start a Focus sprint from the title bar. Give it a goal and a duration, then save the files you visited as a reusable tab set.
- Bookmark a line with Ctrl+Alt+L and reopen a closed file with Ctrl+Shift+T. Ctrl+K searches saved tab sets and bookmarks too.
- Select code and press Ctrl+Alt+I to insert a file and line reference into the agent prompt. Prompt starters are editable and wait for you to run them.
- Session chat drafts, agent prompts and pending attachments stay with their session in the open window. Switching projects starts a fresh editor and warns about unsent drafts.
- The terminal starts collapsed unless you already set a preference. Press Ctrl+J to open it.

## 1.4.0

Make it yours: nine new themes with living backgrounds, and a steadier app underneath.

- New themes, each with its own colours, editor colours and a moving background behind frosted panels: Abyss (the deep sea), Petri (pods under a microscope), Nebula (deep space), Halftone (the Podspace dot field), Aurora (northern lights), Horizon (a neon sunset grid), Phosphor (a green CRT), Ember (rising sparks) and Frost (bright, with snow). Pick one in Settings → Appearance, or press Ctrl K and type "theme".
- Backgrounds pause while Podspace is in the background, step down their detail on slower machines, and stand still with Reduce motion or the new "Animated background" switch.
- The hub connection now recovers by itself when the hub answers with an error while restarting, and opening another project no longer leaves a second connection running.
- Source Control handles file names with spaces, quotes or accents, and discarding a brand-new file deletes it (after asking) instead of failing.
- A run that is still waiting for a teammate's approval can now be stopped.
- If saving an agent's work fails, the run is marked as failed instead of staying "running" for everyone.
- Teammates now see the right state for runs that finished while you were offline.
- Updates: a later check no longer re-downloads an update that is already waiting, which could overwrite the copy kept for rolling back; a full disk fails the download instead of stalling it.
- Smaller fixes: the window remembers a resize made just before closing, opening the app with a file (not a folder) no longer tries to open it as a project, and a second copy no longer flashes a window.

## 1.3.1

- Your application menu now shows Podspace with the new icon. Older installs still showed "ZENRES Development Hub".

## 1.3.0

A calmer Podspace.

- Monochrome: warm off-white on black, with colour only where it means something (green for done, red for failed, orange for warnings).
- New type: Geist for everything you read, Geist Mono for code and labels.
- A single-ink logo, a simpler start-up screen, and no moving background.
- Quieter editor colours in both light and dark themes.
- The accent picker is gone; your other settings carry over.

## 1.2.0

ZENRES Development Hub is now Podspace: a new name and a new look.

- A new logo: an amoeba reaching out with one pseudopod. Every agent run is a pod that reaches out to what it needs, works in its own space, and splits off when it ships.
- New colours: eosin pink for the brand and your actions, plasma teal for running and done, lilac for types and helpers. Accents are now Eosin, Lilac, Plasma and Coral.
- New type: Bricolage Grotesque for headlines, Instrument Sans for everything you read, JetBrains Mono for code.
- A new start-up animation, sign-in screen, Team Map background and editor colours, in both light and dark themes.
- Your settings, layout and sign-in carry over.

## 1.1.0

Attach files when you hand work to an agent.

- Attach documents, PDFs, images, audio and video to a new run or a follow-up: use the paperclip, drop files on the prompt box, or paste them (screenshots too).
- Agents get readable versions: text from Word, PowerPoint, Excel and OpenDocument files and from PDFs, converted copies of older .doc/.ppt/.xls files, frames sampled from videos, and details of audio files.
- Attached files stay out of the repository and are never shipped. Teammates see only their names.

## 1.0.0

A redesign of the whole app, and the full agent loop in one place: run, review, ship, and watch it go live.

- New look: frameless window with its own title bar, a new boot animation, sign-in and Home screens, light and dark themes, four accents, interface size, glass or solid surfaces.
- Review before you ship: every file an agent changed, side by side, with Ship one click away.
- Follow it to production: shipped runs show checks, deploy and the live link. Revert undoes a shipped change.
- Follow a teammate around the code; breadcrumbs show who is in a file.
- Ctrl K searches files, commands, agent runs, people and sessions.
- Notifications under the bell; toasts with actions.
- Resizable panels, layouts, focus mode (Ctrl Alt F), image preview, drag a folder to open it.
- Offline outbox for chat, a clear offline banner, automatic recovery after a crash.
- Stable and beta update channels, and one-click rollback to the previous version.
