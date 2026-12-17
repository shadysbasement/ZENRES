// A sprint records navigation, never file contents. Deadline-based so suspend/resume
// and background throttling don't change the length of the timer.
import { ic, fileIcon, modal } from './ui.js';
import { esc } from './live-helpers.mjs';

export function createSprint({ button, toast, currentFile, saveSet, openFile }) {
  let key, sprint, timer;
  const left = () => sprint.end ? Math.max(0, sprint.end - Date.now()) : sprint.left;
  const clock = ms => {
    const sec = Math.ceil(ms / 1000);
    return [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
  };
  function init(projectKey) {
    key = 'sprint.' + projectKey;
    try { sprint = JSON.parse(sessionStorage.getItem(key)); } catch { sprint = null; }
    button.hidden = false;
    commit();
  }
  function commit() {
    clearInterval(timer);
    if (sprint?.end) timer = setInterval(tick, 1000);
    if (sprint) sessionStorage.setItem(key, JSON.stringify(sprint));
    else sessionStorage.removeItem(key);
    tick();
  }
  function visit(file) {
    if (!sprint?.end || !left() || !file) return;
    sprint.files = [file, ...sprint.files.filter(f => f.path !== file.path)];
    sessionStorage.setItem(key, JSON.stringify(sprint));
  }
  function tick() {
    if (sprint?.end && !left()) {
      sprint.end = null; sprint.left = 0; commit();
      if (document.getElementById('sprintTime')) show();
      toast('Focus sprint complete', 'ok', 9000, { action: { label: 'Review files', run: show } });
      return;
    }
    const label = !sprint ? 'Focus sprint' : !left() ? 'Sprint recap' : clock(left());
    button.classList.toggle('timing', !!sprint);
    button.innerHTML = ic(sprint && !sprint.end ? (left() ? 'stop' : 'check') : 'clock') + `<span>${label}</span>`;
    button.title = sprint?.goal || 'Focus sprint';
    const time = document.getElementById('sprintTime');
    if (sprint && time) {
      time.textContent = clock(left());
      time.style.setProperty('--progress', (1 - left() / sprint.duration) * 360 + 'deg');
    }
  }
  function show() {
    if (!key) return;
    if (!sprint) {
      return modal(`<div class="scenery sprint-art"><h2>Focus sprint</h2></div>
        <p>Pick a goal and a timer. Podspace keeps a local list of the files you visit so you can save them as a tab set afterward.</p>
        <label for="sprintGoal">Goal <span class="dim">(optional)</span></label>
        <input id="sprintGoal" maxlength="90" placeholder="What are you working on?">
        <div class="row sprint-presets">${[15, 25, 45, 60].map(n => `<button data-min="${n}" aria-pressed="${n === 25}">${n} min</button>`).join('')}</div>
        <div class="row"><button data-cancel>Cancel</button><button class="primary" id="sprintStart">${ic('play')}Start sprint</button></div>`, (box, close) => {
        const options = box.querySelectorAll('[data-min]');
        options.forEach(b => b.onclick = () => options.forEach(o => o.setAttribute('aria-pressed', o === b)));
        box.querySelector('[data-cancel]').onclick = close;
        box.querySelector('#sprintStart').onclick = () => {
          const duration = Number(box.querySelector('[aria-pressed=true]').dataset.min) * 60000;
          sprint = { goal: box.querySelector('input').value.trim(), end: Date.now() + duration, duration, files: [] };
          visit(currentFile()); commit(); close();
        };
      }, { cls: 'sprint' });
    }
    const done = !left();
    modal(`<div class="sprint-top"><span id="sprintTime"></span><div><small>${done ? 'Complete' : sprint.end ? 'In progress' : 'Paused'}</small>
      <h2>${esc(sprint.goal || 'Focus sprint')}</h2></div></div>
      <div class="dim">Files visited · ${sprint.files.length}</div>
      <div class="sprint-files scroll">${sprint.files.map((f, i) => `<button class="jump" data-visit="${i}">${fileIcon(f.path.split('/').pop())}<b>${esc(f.path)}</b>${f.line ? `<code>L${f.line}</code>` : ''}</button>`).join('')}</div>
      <div class="row"><button id="sprintEnd">${done ? 'Dismiss' : 'Finish early'}</button>
      ${done ? '<button id="sprintSave" class="primary" ' + (sprint.files.length ? '' : 'disabled') + '>Save tab set</button>' :
        `<button id="sprintPause">${sprint.end ? 'Pause' : 'Resume'}</button><button id="sprintBack" class="primary">Back to work</button>`}</div>`, (box, close) => {
      tick();
      box.querySelectorAll('[data-visit]').forEach(b => b.onclick = () => {
        const f = sprint.files[+b.dataset.visit]; close(); openFile(f.path, f.line);
      });
      box.querySelector('#sprintEnd').onclick = () => {
        if (done) { sprint = null; commit(); close(); }
        else { visit(currentFile()); sprint.end = null; sprint.left = 0; commit(); show(); }
      };
      if (done) {
        box.querySelector('#sprintSave').onclick = async () => {
          close();
          if (await saveSet(sprint.files, sprint.goal)) { sprint = null; commit(); }
        };
      } else {
        box.querySelector('#sprintPause').onclick = () => {
          if (sprint.end) { visit(currentFile()); sprint.left = left(); sprint.end = null; }
          else { sprint.end = Date.now() + sprint.left; visit(currentFile()); }
          commit(); show();
        };
        box.querySelector('#sprintBack').onclick = close;
      }
    }, { cls: 'sprint' });
  }
  button.onclick = show;
  return { init, visit, show };
}
