// Per-user settings in ~/.config/teamide/config.json (mode 600: it holds the hub token).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIR = process.env.TEAMIDE_HOME || path.join(os.homedir(), '.config', 'teamide');
const FILE = path.join(DIR, 'config.json');
const DATA = process.env.TEAMIDE_DATA || path.join(os.homedir(), '.local', 'share', 'teamide');

const DEFAULTS = {
  hubUrl: '', token: '', name: '', recent: [], autosave: true, sharedBranch: 'dev', customAgents: [],
  autoUpdate: true, updateChannel: 'stable',
  // Look and feel (v1): theme dark | light | system, accent ice | violet | mint | rose, interface zoom,
  // editor font size, and seeThrough: a transparent window your compositor blurs (Hyprland, KDE, macOS).
  surface: 'glass', reduceMotion: false, theme: 'dark', accent: 'ice', uiScale: 1, editorFontSize: 13,
  minimap: true, wordWrap: false, seeThrough: false, animatedBg: true, window: null,
};

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
function save(patch) {
  const next = { ...load(), ...patch };
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  return next;
}
// What the renderer may see: never the token itself.
const publicView = (c = load()) => ({ ...c, token: undefined, signedIn: !!c.token });

module.exports = { load, save, publicView, DATA };
