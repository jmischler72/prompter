import {
  DEFAULT_WPM,
  WPM_STEP,
  clampWpm,
  tokenizeScript,
  wordDurationMs,
} from './core.js';

const TOP_PADDING_PX = 2;
const STORAGE_WPM_KEY = 'prompter_wpm';
const PLACEHOLDER_SCRIPT =
  'Welcome to Prompter.\n\nClick Text to paste or type your own script, then press Space to start.';

const viewportEl = document.getElementById('viewport');
const scriptContainerEl = document.getElementById('script-container');
const btnPlay = document.getElementById('btn-play');
const btnSlower = document.getElementById('btn-slower');
const btnFaster = document.getElementById('btn-faster');
const wpmLabel = document.getElementById('wpm-label');
const progressLabel = document.getElementById('progress-label');
const btnEdit = document.getElementById('btn-edit');
const btnLight = document.getElementById('btn-light');
const btnFullscreen = document.getElementById('btn-fullscreen');
const editorPanel = document.getElementById('editor-panel');
const scriptInput = document.getElementById('script-input');
const btnCancelEdit = document.getElementById('btn-cancel-edit');
const btnApplyEdit = document.getElementById('btn-apply-edit');

let currentRawText = '';
let isPlaceholder = true;
let tokens = [];
let wordEls = [];
let currentIndex = 0;
let isPlaying = false;
let timerId = null;
let lastLineTop = null;
let wpm = clampWpm(localStorage.getItem(STORAGE_WPM_KEY) || DEFAULT_WPM);

function updateSpeedUI() {
  wpmLabel.textContent = `${wpm} wpm`;
}

function updatePlayUI() {
  btnPlay.textContent = isPlaying ? '⏸ Pause' : '▶ Play';
  btnPlay.classList.toggle('playing', isPlaying);
}

function updateProgressUI() {
  if (tokens.length === 0) {
    progressLabel.textContent = '0 / 0';
    return;
  }
  progressLabel.textContent = `${currentIndex + 1} / ${tokens.length}`;
}

function renderScript(rawText, { placeholder = false } = {}) {
  stop();
  currentRawText = typeof rawText === 'string' ? rawText : '';
  isPlaceholder = placeholder;
  tokens = tokenizeScript(currentRawText);
  wordEls = [];
  currentIndex = 0;
  lastLineTop = null;
  scriptContainerEl.innerHTML = '';

  if (tokens.length === 0) {
    const msg = document.createElement('div');
    msg.className = 'empty-message';
    msg.textContent = 'No script loaded. Click Text to paste or type a script.';
    scriptContainerEl.appendChild(msg);
    updateProgressUI();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const span = document.createElement('span');
    span.className = 'word';
    span.dataset.index = String(i);
    span.textContent = token.text;
    wordEls.push(span);
    fragment.appendChild(span);

    if (token.paragraphBreakAfter) {
      const br = document.createElement('span');
      br.className = 'para-break';
      fragment.appendChild(br);
    } else if (i < tokens.length - 1) {
      fragment.appendChild(document.createTextNode(' '));
    }
  }

  scriptContainerEl.appendChild(fragment);
  applyWordClasses(0);
  alignLineToTop(0, { force: true, smooth: false });
  updateProgressUI();
}

function applyWordClasses(targetIndex) {
  for (let i = 0; i < wordEls.length; i++) {
    const el = wordEls[i];
    el.classList.toggle('past', i < targetIndex);
    el.classList.toggle('current', i === targetIndex);
  }
}

function alignLineToTop(index, { force = false, smooth = true } = {}) {
  const el = wordEls[index];
  if (!el) return;

  const lineTop = Math.max(0, el.offsetTop - TOP_PADDING_PX);
  if (force || lastLineTop === null || Math.abs(lineTop - lastLineTop) > 4) {
    lastLineTop = lineTop;
    viewportEl.scrollTo({
      top: lineTop,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }
}

function clearTimer() {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

function scheduleNextWord() {
  clearTimer();
  if (!isPlaying || tokens.length === 0) return;

  const token = tokens[currentIndex];
  const delay = wordDurationMs(token.text, wpm, token.paragraphBreakAfter);

  timerId = setTimeout(() => {
    if (!isPlaying) return;

    if (currentIndex >= tokens.length - 1) {
      isPlaying = false;
      clearTimer();
      updatePlayUI();
      return;
    }

    currentIndex += 1;
    applyWordClasses(currentIndex);
    alignLineToTop(currentIndex, { force: false, smooth: true });
    updateProgressUI();
    scheduleNextWord();
  }, delay);
}

function play() {
  if (tokens.length === 0) return;
  if (currentIndex >= tokens.length - 1) {
    currentIndex = 0;
    applyWordClasses(0);
    alignLineToTop(0, { force: true, smooth: true });
    updateProgressUI();
  }
  isPlaying = true;
  updatePlayUI();
  scheduleNextWord();
}

function stop() {
  isPlaying = false;
  clearTimer();
  updatePlayUI();
}

function togglePlay() {
  if (isPlaying) {
    stop();
  } else {
    play();
  }
}

function jumpToWord(index) {
  if (tokens.length === 0) return;
  const clamped = Math.max(0, Math.min(tokens.length - 1, index));
  currentIndex = clamped;
  applyWordClasses(currentIndex);
  alignLineToTop(currentIndex, { force: true, smooth: true });
  updateProgressUI();

  if (isPlaying) {
    scheduleNextWord();
  }
}

function changeWpm(delta) {
  wpm = clampWpm(wpm + delta);
  localStorage.setItem(STORAGE_WPM_KEY, String(wpm));
  updateSpeedUI();
  if (isPlaying) {
    scheduleNextWord();
  }
}

function toggleLightBackdrop() {
  const isLight = document.body.classList.toggle('light-backdrop');
  btnLight.classList.toggle('active', isLight);
}

function openEditor() {
  stop();
  scriptInput.value = isPlaceholder ? '' : currentRawText;
  editorPanel.hidden = false;
  btnEdit.classList.add('active');
  btnEdit.setAttribute('aria-expanded', 'true');
  scriptInput.focus();
}

function closeEditor() {
  editorPanel.hidden = true;
  btnEdit.classList.remove('active');
  btnEdit.setAttribute('aria-expanded', 'false');
}

function toggleEditor() {
  if (editorPanel.hidden) {
    openEditor();
  } else {
    closeEditor();
  }
}

function applyEditorText() {
  renderScript(scriptInput.value, { placeholder: false });
  closeEditor();
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore if fullscreen is blocked by browser policy
  }
}

// Click any word to jump directly to it
scriptContainerEl.addEventListener('click', (event) => {
  const wordEl = event.target.closest('.word');
  if (!wordEl) return;
  const idx = Number(wordEl.dataset.index);
  if (Number.isInteger(idx)) {
    jumpToWord(idx);
  }
});

btnPlay.addEventListener('click', togglePlay);
btnSlower.addEventListener('click', () => changeWpm(-WPM_STEP));
btnFaster.addEventListener('click', () => changeWpm(WPM_STEP));
btnEdit.addEventListener('click', toggleEditor);
btnCancelEdit.addEventListener('click', closeEditor);
btnApplyEdit.addEventListener('click', applyEditorText);
btnLight.addEventListener('click', toggleLightBackdrop);
btnFullscreen.addEventListener('click', toggleFullscreen);

scriptInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeEditor();
  } else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    applyEditorText();
  }
});

document.addEventListener('fullscreenchange', () => {
  const isFs = Boolean(document.fullscreenElement);
  btnFullscreen.classList.toggle('active', isFs);
  btnFullscreen.textContent = isFs ? 'Exit' : 'Full';
  alignLineToTop(currentIndex, { force: true, smooth: false });
});

window.addEventListener('resize', () => {
  alignLineToTop(currentIndex, { force: true, smooth: false });
});

// Keyboard shortcuts
document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.tagName === 'TEXTAREA' ||
      target.tagName === 'INPUT' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return;
  }

  switch (event.code) {
    case 'Space':
      event.preventDefault();
      togglePlay();
      break;
    case 'ArrowUp':
    case 'Equal':
    case 'NumpadAdd':
      event.preventDefault();
      changeWpm(WPM_STEP);
      break;
    case 'ArrowDown':
    case 'Minus':
    case 'NumpadSubtract':
      event.preventDefault();
      changeWpm(-WPM_STEP);
      break;
    case 'ArrowLeft':
      event.preventDefault();
      jumpToWord(currentIndex - 1);
      break;
    case 'ArrowRight':
      event.preventDefault();
      jumpToWord(currentIndex + 1);
      break;
    case 'KeyR':
      event.preventDefault();
      jumpToWord(0);
      break;
    case 'KeyE':
      event.preventDefault();
      toggleEditor();
      break;
    case 'KeyF':
      event.preventDefault();
      toggleFullscreen();
      break;
    case 'KeyL':
      event.preventDefault();
      toggleLightBackdrop();
      break;
    case 'Escape':
      if (!editorPanel.hidden) {
        event.preventDefault();
        closeEditor();
      }
      break;
    default:
      break;
  }
});

updateSpeedUI();
updatePlayUI();
renderScript(PLACEHOLDER_SCRIPT, { placeholder: true });
