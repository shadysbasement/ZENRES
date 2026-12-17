// Podspace themes. "mono" and "light" are the plain monochrome looks defined in styles.css; each custom
// theme sets its own colours (as CSS variables on <body>), its own editor colours, and a living
// background scene (see backgrounds.js). No theme uses yellow: the brand keeps hue 38–68° out.
//
// vars: CSS variables applied inline on <body>. --ink and --acc* are "r g b" triplets.
// syntax: Monaco token colours (hex without #).

const v = (o) => o;

export const THEMES = [
  { id: 'dark', name: 'Orbit', blurb: 'Midnight blue with periwinkle highlights and cool mint syntax.', light: false, scene: null,
    preview: "url('orbit.png') right center / cover",
    vars: v({ '--bg': '#0a0d15', '--ink': '217 228 255', '--text': '#edf1ff', '--text-2': '#c3cce2', '--dim': '#99a6c1', '--faint': '#808da9',
      '--acc': '154 177 255', '--acc2': '183 157 255', '--acc3': '107 225 204', '--acc-ink': '#afc3ff', '--on-acc': '#0a1432',
      '--surface': '#111621', '--surface-center': '#0e131e', '--surface-solid': '#111621', '--elev': '#171e2e', '--well': '#0c101a',
      '--scrim': 'rgba(5, 8, 16, .76)', '--map-bg': 'radial-gradient(ellipse at 50% 45%, #1b2540, #0b101b 82%)' }),
    syntax: { keyword: 'c3a6ff', string: '84e3c5', number: 'ffad92', type: '8fbeff', comment: '8391ab', identifier: 'd6dff5', delimiter: 'a8b3ce', tag: 'ff9fca', attr: '90baff' } },
  { id: 'mono', name: 'Monochrome', blurb: 'Warm off-white on black. Calm and plain.', light: false, scene: null,
    preview: 'linear-gradient(160deg, #141416, #0a0a0a)', dots: ['#f4f3f1', '#a9a9b1', '#5f5f66'] },
  { id: 'light', name: 'Paper', blurb: 'Near-black on warm white, for bright rooms.', light: true, scene: null,
    preview: 'linear-gradient(160deg, #ffffff, #ebeae7)', dots: ['#0a0a0a', '#45454c', '#a9a9b1'] },
  { id: 'system', name: 'Match system', blurb: 'Orbit or Paper, following your desktop.', light: null, scene: null,
    preview: 'linear-gradient(135deg, #0a0a0a 50%, #f4f3f1 50%)', dots: ['#f4f3f1', '#0a0a0a', '#a9a9b1'] },

  { id: 'abyss', name: 'Abyss', blurb: 'The deep sea. Light shafts from above, glowing plankton rising.', light: false, scene: 'abyss',
    vars: v({ '--bg': '#020c14', '--ink': '214 240 246', '--text': '#e3f4f7', '--text-2': '#b5d3da', '--dim': '#86a8b1', '--faint': '#678892',
      '--acc': '79 209 197', '--acc2': '56 152 224', '--acc3': '130 110 240', '--acc-ink': '#8ff0e6', '--on-acc': '#021014',
      '--surface': 'rgba(4, 24, 36, .42)', '--surface-center': 'rgba(4, 24, 36, .6)', '--surface-solid': '#06202e', '--elev': 'rgba(6, 28, 42, .96)', '--well': 'rgba(1, 8, 14, .6)',
      '--scrim': 'rgba(1, 8, 14, .55)', '--map-bg': 'rgba(1, 10, 16, .55)' }),
    syntax: { keyword: '5ee6d4', string: '9be0b0', number: 'f2a07b', type: '7cc4ff', comment: '4f7782', identifier: 'd4eef2', delimiter: '7fa3ad', tag: '5ee6d4', attr: '7cc4ff' } },

  { id: 'petri', name: 'Petri', blurb: 'Under the microscope: pods drift and reach across the dish.', light: false, scene: 'petri',
    vars: v({ '--bg': '#050d09', '--ink': '224 245 232', '--text': '#e6f3ea', '--text-2': '#bcd6c4', '--dim': '#8aa996', '--faint': '#6a8875',
      '--acc': '142 230 160', '--acc2': '120 200 220', '--acc3': '200 160 230', '--acc-ink': '#b4f2c2', '--on-acc': '#04140a',
      '--surface': 'rgba(9, 24, 16, .42)', '--surface-center': 'rgba(9, 24, 16, .6)', '--surface-solid': '#0c1d14', '--elev': 'rgba(12, 28, 20, .96)', '--well': 'rgba(3, 9, 6, .6)',
      '--scrim': 'rgba(3, 9, 6, .55)', '--map-bg': 'rgba(3, 10, 6, .55)' }),
    syntax: { keyword: '8ee6a0', string: 'b8d9a0', number: 'e6a3c8', type: '84cfe0', comment: '527562', identifier: 'd6ecdc', delimiter: '86a592', tag: '8ee6a0', attr: '84cfe0' } },

  { id: 'nebula', name: 'Nebula', blurb: 'Deep space. Stars that follow your cursor, the odd shooting star.', light: false, scene: 'nebula',
    vars: v({ '--bg': '#07051a', '--ink': '236 232 255', '--text': '#ece8ff', '--text-2': '#c6bfe8', '--dim': '#9790bf', '--faint': '#756f9d',
      '--acc': '182 156 255', '--acc2': '255 110 199', '--acc3': '110 168 255', '--acc-ink': '#d4c6ff', '--on-acc': '#0c0820',
      '--surface': 'rgba(16, 12, 40, .42)', '--surface-center': 'rgba(16, 12, 40, .6)', '--surface-solid': '#120e2a', '--elev': 'rgba(18, 14, 44, .96)', '--well': 'rgba(4, 3, 15, .6)',
      '--scrim': 'rgba(4, 3, 15, .55)', '--map-bg': 'rgba(5, 4, 18, .55)' }),
    syntax: { keyword: 'c3a8ff', string: 'f3a6d6', number: 'ff9b8a', type: '8fb8ff', comment: '615a8c', identifier: 'e2dcff', delimiter: '918ab8', tag: 'c3a8ff', attr: '8fb8ff' } },

  { id: 'halftone', name: 'Halftone', blurb: 'The Podspace dot field. It swells where your cursor goes.', light: false, scene: 'halftone',
    vars: v({ '--bg': '#08080a', '--ink': '244 243 241', '--text': '#f4f3f1', '--text-2': '#c9c8c4', '--dim': '#a9a9b1', '--faint': '#8a8a92',
      '--acc': '244 243 241', '--acc2': '169 169 177', '--acc3': '138 138 146', '--acc-ink': '#f4f3f1', '--on-acc': '#0a0a0a',
      '--surface': 'rgba(12, 12, 14, .42)', '--surface-center': 'rgba(12, 12, 14, .6)', '--surface-solid': '#101012', '--elev': 'rgba(18, 18, 20, .97)', '--well': 'rgba(4, 4, 5, .6)',
      '--scrim': 'rgba(5, 5, 5, .6)', '--map-bg': 'rgba(6, 6, 8, .6)' }),
    syntax: { keyword: 'f4f3f1', string: 'a9c2a4', number: 'c9a99b', type: 'a7b4cc', comment: '6b6b73', identifier: 'd9d8d4', delimiter: '8a8a92', tag: 'f4f3f1', attr: 'a7b4cc' } },

  { id: 'aurora', name: 'Aurora', blurb: 'Northern lights rippling over a dark ridge.', light: false, scene: 'aurora',
    vars: v({ '--bg': '#030a12', '--ink': '230 248 242', '--text': '#e8f5f0', '--text-2': '#bcd9d0', '--dim': '#8aaba3', '--faint': '#6a8a83',
      '--acc': '110 231 183', '--acc2': '125 211 252', '--acc3': '192 132 252', '--acc-ink': '#a7f3d0', '--on-acc': '#03140e',
      '--surface': 'rgba(6, 18, 28, .42)', '--surface-center': 'rgba(6, 18, 28, .6)', '--surface-solid': '#08161f', '--elev': 'rgba(8, 22, 32, .96)', '--well': 'rgba(2, 7, 12, .6)',
      '--scrim': 'rgba(2, 7, 12, .55)', '--map-bg': 'rgba(2, 8, 14, .55)' }),
    syntax: { keyword: '6ee7b7', string: 'a5e3c9', number: 'f0a3c0', type: '7dd3fc', comment: '557a72', identifier: 'dcf2ea', delimiter: '88a8a0', tag: '6ee7b7', attr: 'c4a1fb' } },

  { id: 'horizon', name: 'Horizon', blurb: 'A neon grid racing toward a striped sunset.', light: false, scene: 'horizon',
    vars: v({ '--bg': '#0d0517', '--ink': '251 233 255', '--text': '#fbe9ff', '--text-2': '#dcbfe6', '--dim': '#ae90bd', '--faint': '#8c6fa1',
      '--acc': '255 110 199', '--acc2': '140 110 255', '--acc3': '0 229 255', '--acc-ink': '#ffb3e4', '--on-acc': '#1a0414',
      '--surface': 'rgba(24, 8, 36, .42)', '--surface-center': 'rgba(24, 8, 36, .6)', '--surface-solid': '#180a24', '--elev': 'rgba(28, 10, 42, .96)', '--well': 'rgba(8, 3, 15, .6)',
      '--scrim': 'rgba(8, 3, 15, .55)', '--map-bg': 'rgba(9, 3, 16, .55)' }),
    syntax: { keyword: 'ff6ec7', string: '7ff5ff', number: 'ff9f7a', type: 'a993ff', comment: '7a5a8c', identifier: 'f6e2ff', delimiter: 'a98bb8', tag: 'ff6ec7', attr: '7ff5ff' } },

  { id: 'phosphor', name: 'Phosphor', blurb: 'A green CRT: scanlines, glow and a slow rain of glyphs.', light: false, scene: 'phosphor',
    vars: v({ '--bg': '#020803', '--ink': '184 245 196', '--text': '#c4f7cf', '--text-2': '#94dca4', '--dim': '#66ad75', '--faint': '#4f8c5c',
      '--acc': '74 222 128', '--acc2': '34 211 238', '--acc3': '134 239 172', '--acc-ink': '#86efac', '--on-acc': '#021006',
      '--surface': 'rgba(4, 16, 7, .42)', '--surface-center': 'rgba(4, 16, 7, .6)', '--surface-solid': '#06140a', '--elev': 'rgba(5, 20, 9, .97)', '--well': 'rgba(1, 5, 2, .6)',
      '--scrim': 'rgba(1, 5, 2, .6)', '--map-bg': 'rgba(1, 6, 2, .6)', '--display': "'Geist Mono Variable', ui-monospace, monospace" }),
    syntax: { keyword: '4ade80', string: 'a7f3d0', number: '67e8f9', type: '86efac', comment: '3f6b4a', identifier: 'c4f7cf', delimiter: '66ad75', tag: '4ade80', attr: '67e8f9' } },

  { id: 'ember', name: 'Ember', blurb: 'Sparks rising off a warm, dark glow.', light: false, scene: 'ember',
    vars: v({ '--bg': '#0d0705', '--ink': '248 235 228', '--text': '#f8ebe4', '--text-2': '#dcc3b6', '--dim': '#ad8f80', '--faint': '#8a6e61',
      '--acc': '255 122 69', '--acc2': '255 77 109', '--acc3': '200 120 255', '--acc-ink': '#ffb196', '--on-acc': '#1a0702',
      '--surface': 'rgba(26, 12, 8, .42)', '--surface-center': 'rgba(26, 12, 8, .6)', '--surface-solid': '#1a0d09', '--elev': 'rgba(30, 14, 10, .96)', '--well': 'rgba(7, 3, 2, .6)',
      '--scrim': 'rgba(7, 3, 2, .55)', '--map-bg': 'rgba(8, 4, 2, .55)' }),
    syntax: { keyword: 'ff7a45', string: 'b8d9a8', number: 'ff8fa8', type: 'd0a2ff', comment: '7a5a4c', identifier: 'f4e3da', delimiter: 'a88a7c', tag: 'ff7a45', attr: 'd0a2ff' } },

  { id: 'frost', name: 'Frost', blurb: 'Bright and icy, with snow drifting in the wind.', light: true, scene: 'frost',
    vars: v({ '--bg': '#e8f1f8', '--ink': '11 27 43', '--text': '#0b1b2b', '--text-2': '#24384c', '--dim': '#4a6075', '--faint': '#5f7489',
      '--acc': '37 99 235', '--acc2': '14 165 233', '--acc3': '124 58 237', '--acc-ink': '#1d4ed8', '--on-acc': '#ffffff',
      '--surface': 'rgba(255, 255, 255, .55)', '--surface-center': 'rgba(255, 255, 255, .68)', '--surface-solid': '#f7fbff', '--elev': 'rgba(255, 255, 255, .97)', '--well': 'rgba(214, 228, 240, .6)',
      '--scrim': 'rgba(225, 236, 246, .55)', '--map-bg': 'rgba(11, 27, 43, .94)' }),
    syntax: { keyword: '1d4ed8', string: '0f7a5a', number: 'b4366b', type: '6d28d9', comment: '7a8ea3', identifier: '0b1b2b', delimiter: '4a6075', tag: '1d4ed8', attr: '6d28d9' } },
];

export const THEME_IDS = THEMES.map((t) => t.id);
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

// Monaco editor theme for a themed look (mono/light use the plain zen-dark / zen-light themes).
export function monacoTheme(t) {
  const s = t.syntax, V = t.vars, hex = (rgb, a = '') => '#' + rgb.split(' ').map((n) => (+n).toString(16).padStart(2, '0')).join('') + a;
  const acc = hex(V['--acc']), ink = V['--ink'];
  const inkA = (a) => hex(ink, a);
  return {
    base: t.light ? 'vs' : 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: s.comment, fontStyle: 'italic' }, { token: 'keyword', foreground: s.keyword, fontStyle: 'bold' },
      { token: 'string', foreground: s.string }, { token: 'number', foreground: s.number }, { token: 'type', foreground: s.type },
      { token: 'type.identifier', foreground: s.type }, { token: 'identifier', foreground: s.identifier }, { token: 'delimiter', foreground: s.delimiter },
      { token: 'tag', foreground: s.tag }, { token: 'attribute.name', foreground: s.attr }, { token: 'attribute.value', foreground: s.string },
      { token: 'regexp', foreground: s.number }, { token: 'key', foreground: s.type },
    ],
    colors: {
      'editor.background': '#00000000', 'editorGutter.background': '#00000000', 'minimap.background': '#00000000',
      'editorOverviewRuler.background': '#00000000', 'editorOverviewRuler.border': '#00000000', 'scrollbar.shadow': '#00000000',
      'editor.lineHighlightBackground': inkA('0a'), 'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': acc + '40', 'editor.inactiveSelectionBackground': acc + '20', 'editor.findMatchHighlightBackground': acc + '30',
      'editorBracketHighlight.foreground1': '#' + s.type, 'editorBracketHighlight.foreground2': '#' + s.keyword, 'editorBracketHighlight.foreground3': '#' + s.string,
      'editorLineNumber.foreground': inkA('75'), 'editorLineNumber.activeForeground': inkA('b0'),
      'editorCursor.foreground': acc, 'editorIndentGuide.background1': inkA('12'), 'editorIndentGuide.activeBackground1': inkA('30'),
      'editorWidget.background': V['--surface-solid'] + 'f7', 'editorWidget.border': inkA('20'), 'editorSuggestWidget.background': V['--surface-solid'] + 'f7',
      'editorSuggestWidget.selectedBackground': acc + '30', 'editorHoverWidget.background': V['--surface-solid'] + 'f7', 'editorHoverWidget.border': inkA('20'),
      'scrollbarSlider.background': inkA('18'), 'scrollbarSlider.hoverBackground': inkA('2a'), 'scrollbarSlider.activeBackground': inkA('38'),
      'diffEditor.insertedTextBackground': '#5fd4a026', 'diffEditor.removedTextBackground': '#f2706f26',
      'diffEditor.insertedLineBackground': '#5fd4a012', 'diffEditor.removedLineBackground': '#f2706f12',
      'stickyScroll.background': V['--surface-solid'], 'editorStickyScrollHover.background': V['--surface-solid'],
      'editorBracketMatch.background': acc + '25', 'editorBracketMatch.border': acc + '80',
    },
  };
}
