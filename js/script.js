'use strict';

/* ---------- Elementos ---------- */
const exprEl = document.getElementById('expr');
const resultEl = document.getElementById('result');
const keysEl = document.getElementById('keys');
const menuEl = document.getElementById('menu');
const toggleEl = document.getElementById('menuToggle');
const categoryEl = document.getElementById('category');
const fromEl = document.getElementById('from');
const toEl = document.getElementById('to');

/* ---------- Estado ---------- */
const state = {
  cur: '0',            // número que aparece no visor (texto, com ponto decimal)
  prev: null,          // primeiro operando
  op: null,            // operador pendente
  expr: '',            // conta mostrada acima do resultado
  fresh: false,        // true logo após escolher um operador (ainda sem 2º número)
  overwrite: false,    // próximo dígito substitui o visor
  justEvaluated: false,
  error: false,
};

/* ---------- Utilitários ---------- */
const num = (s) => parseFloat(s);
const toStr = (n) => String(parseFloat(n.toPrecision(12)));
const show = (s) => String(s).replace('.', ',');
const fmt = (n) => show(toStr(n));

function calc(a, b, op) {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? null : a / b;
  }
  return null;
}

function render() {
  exprEl.textContent = state.expr;
  resultEl.textContent = show(state.cur);
  fitResult();
}

/* reduz a fonte do resultado quando o número é grande */
function fitResult() {
  resultEl.style.fontSize = '';
  let size = parseFloat(getComputedStyle(resultEl).fontSize);
  while (resultEl.scrollWidth > resultEl.clientWidth && size > 24) {
    size -= 2;
    resultEl.style.fontSize = size + 'px';
  }
}

function clearAll() {
  Object.assign(state, {
    cur: '0', prev: null, op: null, expr: '',
    fresh: false, overwrite: false, justEvaluated: false, error: false,
  });
  render();
}

function fail() {
  clearAll();
  state.cur = 'Erro';
  state.error = true;
  render();
}

/* ---------- Entrada de números ---------- */
function startNumber() {
  if (!state.overwrite) return;
  if (state.justEvaluated) {
    state.expr = '';
    state.justEvaluated = false;
  }
  state.cur = '0';
  state.overwrite = false;
  state.fresh = false;
}

function digit(d) {
  if (state.error) clearAll();
  startNumber();
  if (state.cur.replace(/[-.]/g, '').length >= 15) return;
  state.cur = state.cur === '0' ? d : state.cur + d;
  render();
}

function decimal() {
  if (state.error) clearAll();
  startNumber();
  if (!state.cur.includes('.')) state.cur += '.';
  render();
}

function backspace() {
  if (state.error) return clearAll();
  if (state.overwrite) return;
  state.cur = state.cur.slice(0, -1);
  if (state.cur === '' || state.cur === '-') state.cur = '0';
  render();
}

function toggleSign() {
  if (state.error) return clearAll();
  if (state.cur === '0') return;
  state.cur = state.cur.startsWith('-') ? state.cur.slice(1) : '-' + state.cur;
  render();
}

/* ---------- Operações básicas ---------- */
function setOp(sym) {
  if (state.error) return clearAll();
  if (state.op && !state.fresh) {
    const r = calc(state.prev, num(state.cur), state.op);
    if (r === null) return fail();
    state.prev = r;
    state.cur = toStr(r);
  } else if (!state.op) {
    state.prev = num(state.cur);
  }
  state.op = sym;
  state.expr = `${fmt(state.prev)} ${sym}`;
  state.fresh = true;
  state.overwrite = true;
  state.justEvaluated = false;
  render();
}

function equals() {
  if (state.error) return clearAll();
  if (!state.op) return;
  const a = state.prev;
  const b = num(state.cur);
  const r = calc(a, b, state.op);
  if (r === null) return fail();
  state.expr = `${fmt(a)} ${state.op} ${fmt(b)} =`;
  state.cur = toStr(r);
  state.prev = null;
  state.op = null;
  state.fresh = false;
  state.overwrite = true;
  state.justEvaluated = true;
  render();
}

/* ---------- Funções do menu (√, %, x²) e conversões ---------- */
/* Aplica um resultado ao visor, respeitando uma operação pendente (ex.: 100 + 10%) */
function applyResult(text, r, withEquals) {
  if (r === null || !Number.isFinite(r)) return fail();
  state.cur = toStr(r);
  state.overwrite = true;
  if (state.op) {
    state.expr = `${fmt(state.prev)} ${state.op} ${text}`;
    state.fresh = false;
  } else {
    state.expr = withEquals ? `${text} =` : text;
    state.fresh = false;
    state.justEvaluated = true;
  }
  render();
}

function sqrt() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  applyResult(`√(${fmt(v)})`, v < 0 ? null : Math.sqrt(v), true);
}

function square() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  applyResult(`(${fmt(v)})²`, v * v, true);
}

function percent() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  let r = v / 100;
  // 100 + 10%  ->  10% de 100;  100 × 10%  ->  0,1
  if (state.op && state.prev !== null && (state.op === '+' || state.op === '−')) {
    r = (state.prev * v) / 100;
  }
  applyResult(`${fmt(v)}%`, r, true);
}

const UNITS = {
  comprimento: { mm: 0.001, cm: 0.01, m: 1, km: 1000, pol: 0.0254, pé: 0.3048, milha: 1609.344 },
  massa: { mg: 0.000001, g: 0.001, kg: 1, oz: 0.028349523125, lb: 0.45359237 },
  volume: { ml: 0.001, l: 1, 'gal (EUA)': 3.785411784 },
  temperatura: { '°C': 1, '°F': 1, K: 1 },
};

function convertValue(v, cat, from, to) {
  if (cat === 'temperatura') {
    const toC = { '°C': (x) => x, '°F': (x) => ((x - 32) * 5) / 9, K: (x) => x - 273.15 };
    const fromC = { '°C': (x) => x, '°F': (x) => (x * 9) / 5 + 32, K: (x) => x + 273.15 };
    return fromC[to](toC[from](v));
  }
  const table = UNITS[cat];
  return (v * table[from]) / table[to];
}

function fillUnits() {
  const names = Object.keys(UNITS[categoryEl.value]);
  const options = names.map((n) => `<option value="${n}">${n}</option>`).join('');
  fromEl.innerHTML = options;
  toEl.innerHTML = options;
  fromEl.selectedIndex = 0;
  toEl.selectedIndex = Math.min(2, names.length - 1);
}

function convert() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  const from = fromEl.value;
  const to = toEl.value;
  const r = convertValue(v, categoryEl.value, from, to);
  applyResult(`${fmt(v)} ${from} → ${to}`, r, false);
  setMenu(false);
}

/* ---------- Menu oculto ---------- */
function setMenu(open) {
  menuEl.classList.toggle('open', open);
  menuEl.inert = !open;
  keysEl.inert = open;
  toggleEl.setAttribute('aria-expanded', String(open));
  toggleEl.setAttribute('aria-label', open ? 'Fechar mais funções' : 'Abrir mais funções');
  toggleEl.textContent = open ? '✕' : '☰';
}

const isMenuOpen = () => menuEl.classList.contains('open');

/* ---------- Eventos ---------- */
const actions = { clear: clearAll, backspace, sign: toggleSign, decimal, equals };
const fns = { sqrt, square, percent };

document.querySelector('.calc').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const d = btn.dataset;

  if (d.digit) digit(d.digit);
  else if (d.op) setOp(d.op);
  else if (d.action) actions[d.action]();
  else if (d.fn) { fns[d.fn](); setMenu(false); }
});

toggleEl.addEventListener('click', () => {
  setMenu(!isMenuOpen());
  if (isMenuOpen()) menuEl.querySelector('button').focus();
});

categoryEl.addEventListener('change', fillUnits);
document.getElementById('convertBtn').addEventListener('click', convert);

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.tagName === 'SELECT') return;
  const k = e.key;
  if (k === 'Enter' && e.target.tagName === 'BUTTON') return; // deixa o botão focado agir

  let handled = true;
  if (/^\d$/.test(k)) digit(k);
  else if (k === ',' || k === '.') decimal();
  else if (k === '+') setOp('+');
  else if (k === '-') setOp('−');
  else if (k === '*') setOp('×');
  else if (k === '/') setOp('÷');
  else if (k === 'Enter' || k === '=') equals();
  else if (k === '%') percent();
  else if (k === 'Backspace') backspace();
  else if (k === 'Escape') (isMenuOpen() ? setMenu(false) : clearAll());
  else handled = false;

  if (handled) e.preventDefault();
});

window.addEventListener('resize', fitResult);

/* ---------- Início ---------- */
fillUnits();
render();