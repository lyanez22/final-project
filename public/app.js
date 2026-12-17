const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const STAMPS = { parchment: '✦', airmail: '✈', blush: '♥' };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = { to: '', design: 'all', sort: 'newest' };

const els = {
  intro: $('#intro'),
  enterBtn: $('#enterBtn'),
  aboutBtn: $('#aboutBtn'),
  searchForm: $('#searchForm'),
  searchInput: $('#searchInput'),
  writeBtn: $('#writeBtn'),
  searchStatus: $('#searchStatus'),
  composer: $('#composer'),
  letterForm: $('#letterForm'),
  toInput: $('#toInput'),
  subjectInput: $('#subjectInput'),
  bodyInput: $('#bodyInput'),
  bodyCount: $('#bodyCount'),
  formError: $('#formError'),
  discardBtn: $('#discardBtn'),
  doneBtn: $('#doneBtn'),
  archiveTitle: $('#archiveTitle'),
  gallery: $('#gallery'),
  emptyState: $('#emptyState'),
  sortSelect: $('#sortSelect'),
  stage: $('#stage'),
  modal: $('#letterModal'),
  letterView: $('#letterView'),
  toast: $('#toast'),
};

/* ---------- helpers ---------- */
function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDate(iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Date(iso).toLocaleDateString(undefined, opts);
}

// A stable little tilt per letter so the gallery looks hand-placed
function tiltFor(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 7) - 3) * 0.5;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function animate(el, keyframes, opts) {
  return el.animate(keyframes, { fill: 'forwards', easing: 'cubic-bezier(.6,.05,.3,1)', ...opts }).finished;
}

let toastTimer;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3200);
}

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) {
    const detail = data && data.details ? ' ' + data.details.join(' ') : '';
    throw new Error(((data && data.error) || `Request failed (${res.status}).`) + detail);
  }
  return data;
}

/* ---------- intro ---------- */
function hideIntro() {
  els.intro.classList.add('is-hidden');
  try { sessionStorage.setItem('dlo-seen-intro', '1'); } catch { /* storage unavailable */ }
  els.searchInput.focus({ preventScroll: true });
}
function showIntro() {
  els.intro.classList.remove('is-hidden');
  els.enterBtn.focus();
}
els.enterBtn.addEventListener('click', hideIntro);
els.aboutBtn.addEventListener('click', showIntro);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.intro.classList.contains('is-hidden')) hideIntro();
});
try {
  if (sessionStorage.getItem('dlo-seen-intro')) els.intro.classList.add('is-hidden');
} catch { /* storage unavailable */ }

/* ---------- loading + rendering the archive ---------- */
let loadSeq = 0;
async function loadEntries(highlightId) {
  const seq = ++loadSeq;
  const params = new URLSearchParams({ sort: state.sort });
  if (state.to) params.set('to', state.to);
  if (state.design !== 'all') params.set('design', state.design);

  try {
    const entries = await api('/entries?' + params);
    if (seq !== loadSeq) return; // a newer search already finished
    render(entries, highlightId);
  } catch (err) {
    if (seq !== loadSeq) return;
    els.gallery.innerHTML = '';
    els.emptyState.hidden = false;
    els.emptyState.textContent = 'The mail room is jammed: ' + err.message;
  }
}

function render(entries, highlightId) {
  const name = state.to;

  // Title + status line under the search bar
  els.archiveTitle.textContent = name ? `Letters to ${name}` : 'Recently undelivered';
  if (name) {
    els.searchStatus.textContent = entries.length
      ? `${entries.length} letter${entries.length === 1 ? '' : 's'} waiting for “${name}”.`
      : `No one has written to “${name}” yet. Be the first.`;
  } else {
    els.searchStatus.textContent = '';
  }

  els.gallery.innerHTML = entries
    .map((e, i) => `
      <button class="envelope-card env-${esc(e.design)}${e._id === highlightId ? ' just-arrived' : ''}"
              data-id="${esc(e._id)}" style="--i:${Math.min(i, 20)};--tilt:${tiltFor(e._id)}deg"
              aria-label="Open letter to ${esc(e.to)}: ${esc(e.subject)}">
        <span class="stamp" aria-hidden="true">${STAMPS[e.design] || '✦'}</span>
        <span class="postmark" aria-hidden="true">${esc(fmtDate(e.createdAt, { month: 'short', day: 'numeric' }))}<br>${new Date(e.createdAt).getFullYear()}</span>
        <span class="card-to"><small>To</small>${esc(e.to)}</span>
        <span class="card-subject">re: ${esc(e.subject)}</span>
      </button>`)
    .join('');

  els.emptyState.hidden = entries.length > 0;
  if (!entries.length) {
    els.emptyState.textContent = state.design !== 'all'
      ? 'Nothing on that stationery yet.'
      : 'The archive is empty. Write the first letter.';
  }

  if (highlightId) {
    const card = els.gallery.querySelector(`[data-id="${CSS.escape(highlightId)}"]`);
    if (card) card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }
}

/* ---------- search bar ---------- */
let searchTimer;
function updateWriteBtn() {
  const name = els.searchInput.value.trim();
  els.writeBtn.textContent = name ? `Write to ${name.length > 14 ? name.slice(0, 13) + '…' : name} →` : 'Write a letter →';
}

els.searchInput.addEventListener('input', () => {
  updateWriteBtn();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.to = els.searchInput.value.trim();
    loadEntries();
  }, 250);
});

els.searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  openComposer(els.searchInput.value.trim());
});

/* ---------- filters ---------- */
$$('.chip').forEach((chip) =>
  chip.addEventListener('click', () => {
    $$('.chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    state.design = chip.dataset.design;
    loadEntries();
  })
);
els.sortSelect.addEventListener('change', () => {
  state.sort = els.sortSelect.value;
  loadEntries();
});

/* ---------- composer ---------- */
function setPaper(el, design) {
  el.classList.remove('paper-parchment', 'paper-airmail', 'paper-blush');
  el.classList.add('paper-' + design);
}

function openComposer(name = '') {
  if (name) els.toInput.value = name;
  els.composer.classList.add('is-open');
  els.composer.setAttribute('aria-hidden', 'false');
  els.formError.textContent = '';
  setTimeout(() => {
    (els.toInput.value ? els.subjectInput : els.toInput).focus({ preventScroll: true });
    els.composer.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, 250);
}

function closeComposer({ reset = false } = {}) {
  els.composer.classList.remove('is-open');
  els.composer.setAttribute('aria-hidden', 'true');
  if (reset) {
    els.letterForm.reset();
    setPaper(els.letterForm, 'parchment');
    els.bodyCount.textContent = '0';
    els.formError.textContent = '';
  }
}

els.discardBtn.addEventListener('click', () => {
  const hasText = els.subjectInput.value.trim() || els.bodyInput.value.trim();
  if (hasText && !confirm('Throw this letter away?')) return;
  closeComposer({ reset: true });
});

els.bodyInput.addEventListener('input', () => {
  const n = els.bodyInput.value.length;
  els.bodyCount.textContent = n;
  els.bodyCount.parentElement.classList.toggle('is-near', n > 1800);
});

$$('input[name="design"]').forEach((r) =>
  r.addEventListener('change', () => setPaper(els.letterForm, r.value))
);

function shake() {
  els.letterForm.classList.remove('is-shaking');
  void els.letterForm.offsetWidth;
  els.letterForm.classList.add('is-shaking');
}

els.letterForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const letter = {
    to: els.toInput.value.trim(),
    subject: els.subjectInput.value.trim(),
    body: els.bodyInput.value.trim(),
    design: ($('input[name="design"]:checked') || {}).value || 'parchment',
  };

  const missing = ['to', 'subject', 'body'].filter((k) => !letter[k]);
  if (missing.length) {
    els.formError.textContent = `Your letter still needs: ${missing.map((m) => (m === 'body' ? 'a message' : m)).join(', ')}.`;
    shake();
    return;
  }

  els.doneBtn.disabled = true;
  els.formError.textContent = '';

  try {
    const saved = await api('/entries', { method: 'POST', body: JSON.stringify(letter) });
    closeComposer();
    await playSendAnimation(saved);
    closeComposer({ reset: true });

    // Show the archive for the person they just wrote to, with their letter highlighted
    state.to = saved.to;
    els.searchInput.value = saved.to;
    updateWriteBtn();
    if (state.design !== 'all' && state.design !== saved.design) {
      state.design = 'all';
      $$('.chip').forEach((c) => c.classList.toggle('is-active', c.dataset.design === 'all'));
    }
    await loadEntries(saved._id);
    toast(`Your letter to ${saved.to} has been filed.`);
  } catch (err) {
    els.formError.textContent = err.message;
    shake();
  } finally {
    els.doneBtn.disabled = false;
  }
});

/* ---------- the fold → envelope → slide-away animation ---------- */
async function playSendAnimation(entry) {
  if (reduceMotion) return;

  const W = Math.round(Math.min(300, window.innerWidth * 0.75));
  const PH = Math.round(W * 0.5);          // height of one folded third
  const ENV_TOP = Math.round(PH * 1.55);   // where the envelope sits

  const sheet = `
    <div class="sheet paper-${esc(entry.design)}">
      <p class="s-line"><b>To:</b><span class="s-hand">${esc(entry.to)}</span></p>
      <p class="s-line"><b>Subject:</b><span class="s-hand">${esc(entry.subject)}</span></p>
      <p class="s-body">${esc(entry.body)}</p>
    </div>`;
  const panel = (n) => `
    <div class="panel p${n}">
      <div class="face face-front">${sheet}</div>
      <div class="face face-back"></div>
    </div>`;

  els.stage.innerHTML = `
    <div class="stage-inner" style="--w:${W}px;--ph:${PH}px;--envtop:${ENV_TOP}px">
      <div class="fold-paper d-${esc(entry.design)}">${panel(1)}${panel(2)}${panel(3)}</div>
      <div class="env">
        <div class="env-back"></div>
        <div class="env-pocket"></div>
        <div class="env-addr">${esc(entry.to)}</div>
        <div class="env-flap"></div>
        <div class="env-seal">D</div>
      </div>
    </div>`;
  els.stage.hidden = false;

  const inner = $('.stage-inner', els.stage);
  const paper = $('.fold-paper', els.stage);
  const p1 = $('.p1', els.stage);
  const p3 = $('.p3', els.stage);
  const flap = $('.env-flap', els.stage);
  const seal = $('.env-seal', els.stage);
  const envParts = $$('.env-back, .env-pocket, .env-addr, .env-flap', els.stage);

  await animate(els.stage, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });

  // 1. the letter floats in
  await animate(paper, [
    { transform: 'translateY(40px) rotate(-3deg)', opacity: 0 },
    { transform: 'translateY(0) rotate(0deg)', opacity: 1 },
  ], { duration: 450 });
  await wait(150);

  // 2. fold the bottom third up, then the top third down
  await animate(p3, [
    { transform: 'rotateX(0deg) translateZ(0px)' },
    { transform: 'rotateX(180deg) translateZ(-1px)' },
  ], { duration: 600 });
  await animate(p1, [
    { transform: 'rotateX(0deg) translateZ(0px)' },
    { transform: 'rotateX(-180deg) translateZ(-2px)' },
  ], { duration: 600 });

  // 3. the envelope appears beneath it
  await Promise.all(envParts.map((p) => animate(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 })));

  // 4. folded letter slides down into the envelope
  const drop = ENV_TOP + 17 - PH;
  await animate(paper, [
    { transform: 'translateY(0)' },
    { transform: `translateY(-14px)`, offset: 0.25 },
    { transform: `translateY(${drop}px)` },
  ], { duration: 650, easing: 'cubic-bezier(.5,0,.4,1)' });

  // 5. flap closes, wax seal stamps down
  flap.style.zIndex = 5;
  await animate(flap, [
    { transform: 'perspective(700px) rotateX(180deg)' },
    { transform: 'perspective(700px) rotateX(0deg)' },
  ], { duration: 450 });
  await animate(seal, [
    { opacity: 0, transform: 'scale(2.2)' },
    { opacity: 1, transform: 'scale(.9)', offset: 0.7 },
    { opacity: 1, transform: 'scale(1)' },
  ], { duration: 320 });
  await wait(300);

  // 6. whoosh, off the screen
  await animate(inner, [
    { transform: 'translate(0,0) rotate(0deg)' },
    { transform: 'translate(-14px,-6px) rotate(-3deg)', offset: 0.2 },
    { transform: `translate(${window.innerWidth}px, 60px) rotate(14deg)` },
  ], { duration: 750, easing: 'cubic-bezier(.55,0,.75,.3)' });

  await animate(els.stage, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
  els.stage.hidden = true;
  els.stage.innerHTML = '';
  els.stage.getAnimations().forEach((a) => a.cancel());
}

/* ---------- reading a letter ---------- */
let currentLetter = null;

async function openLetter(id) {
  try {
    const entry = await api('/entries/' + encodeURIComponent(id));
    currentLetter = entry;
    setPaper(els.letterView, entry.design);
    $('#viewDate').textContent = 'Postmarked ' + fmtDate(entry.createdAt);
    $('#viewTo').textContent = entry.to;
    $('#viewSubject').textContent = entry.subject;
    $('#viewBody').textContent = entry.body;
    if (!els.modal.open) els.modal.showModal();
    history.replaceState(null, '', '#letter-' + entry._id);
  } catch (err) {
    toast(err.message);
    history.replaceState(null, '', location.pathname);
  }
}

function closeLetter() {
  els.modal.close();
}

els.modal.addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));
els.modal.addEventListener('click', (e) => { if (e.target === els.modal) closeLetter(); });
$('#closeModal').addEventListener('click', closeLetter);

els.gallery.addEventListener('click', (e) => {
  const card = e.target.closest('.envelope-card');
  if (card) openLetter(card.dataset.id);
});

/* ---------- boot ---------- */
updateWriteBtn();
loadEntries();
if (location.hash.startsWith('#letter-')) {
  try { sessionStorage.setItem('dlo-seen-intro', '1'); } catch { /* storage unavailable */ }
  els.intro.classList.add('is-hidden');
  openLetter(location.hash.slice('#letter-'.length));
}
