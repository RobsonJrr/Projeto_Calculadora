'use strict';

/* =====================================================================
   CALCULADORA — como este arquivo está organizado
   1. Elementos       -> pega as peças da página (visor, teclado, menu)
   2. Estado          -> a "memória" da calculadora enquanto você digita
   3. Utilitários     -> funções pequenas de formatação e de conta
   4. Visor           -> desenha o estado na tela
   5. Entrada         -> digitar números, vírgula, apagar, trocar sinal
   6. Operações       -> + − × ÷ e o botão de igual
   7. Funções extras  -> √, %, x² e conversão de medidas
   8. Menu oculto     -> abrir/fechar o painel de funções extras
   9. Eventos         -> cliques e teclado
   10. Início         -> prepara a tela ao abrir a página
   ===================================================================== */


/* ---------- 1. Elementos ----------
   Busca no HTML cada peça que o código precisa controlar, pelo id.
   O menu (menuEl, toggleEl, categoryEl, fromEl, toEl) está comentado no
   index.html por enquanto; nesse caso essas variáveis valem null e o
   resto do código simplesmente ignora o menu (veja os "if" mais abaixo). */
const exprEl = document.getElementById('expr');         // linha pequena com a conta
const resultEl = document.getElementById('result');     // número grande do visor
const keysEl = document.getElementById('keys');         // grade de botões
const menuEl = document.getElementById('menu');         // painel do menu oculto
const toggleEl = document.getElementById('menuToggle'); // botão ☰
const categoryEl = document.getElementById('category'); // tipo de medida (comprimento, massa...)
const fromEl = document.getElementById('from');         // unidade de origem
const toEl = document.getElementById('to');             // unidade de destino


/* ---------- 2. Estado ----------
   Tudo o que a calculadora precisa lembrar. Os botões só alteram este
   objeto e depois chamam render() para atualizar a tela. */
const state = {
  cur: '0',            // número que aparece no visor (texto, com ponto decimal)
  prev: null,          // primeiro número da conta (guardado quando você aperta um operador)
  op: null,            // operador esperando o segundo número (+ − × ÷)
  expr: '',            // conta mostrada em cinza acima do resultado
  fresh: false,        // true logo após escolher um operador (ainda sem 2º número)
  overwrite: false,    // true quando o próximo dígito deve apagar o visor e começar outro número
  justEvaluated: false,// true logo após um resultado (para limpar a conta antiga ao digitar)
  error: false,        // true quando o visor mostra "Erro"
};


/* ---------- 3. Utilitários ----------
   Pequenas funções usadas pelo resto do código. */

// texto -> número ("3.5" vira 3.5)
const num = (s) => parseFloat(s);

// número -> texto, cortando em 12 dígitos para evitar sujeira como 0.1+0.2 = 0.30000000000000004
const toStr = (n) => String(parseFloat(n.toPrecision(12)));

// troca o ponto pela vírgula, que é como mostramos no visor (3.5 -> "3,5")
const show = (s) => String(s).replace('.', ',');

// número -> texto bonito para o visor (junta toStr + show)
const fmt = (n) => show(toStr(n));

// faz a conta de dois números com o operador escolhido.
// Devolve null quando não dá para calcular (divisão por zero).
function calc(a, b, op) {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? null : a / b;
  }
  return null;
}


/* ---------- 4. Visor ---------- */

// Copia o estado para a tela: conta na linha pequena, número na linha grande.
function render() {
  exprEl.textContent = state.expr;
  resultEl.textContent = show(state.cur);
  fitResult();
}

// Se o número for grande demais para caber, diminui a fonte de 2 em 2 pixels
// até caber (nunca abaixo de 24px).
function fitResult() {
  resultEl.style.fontSize = '';
  let size = parseFloat(getComputedStyle(resultEl).fontSize);
  while (resultEl.scrollWidth > resultEl.clientWidth && size > 24) {
    size -= 2;
    resultEl.style.fontSize = size + 'px';
  }
}

// Botão AC: volta tudo ao começo.
function clearAll() {
  Object.assign(state, {
    cur: '0', prev: null, op: null, expr: '',
    fresh: false, overwrite: false, justEvaluated: false, error: false,
  });
  render();
}

// Mostra "Erro" no visor (usado em divisão por zero e raiz de número negativo).
// O próximo botão apertado limpa o erro automaticamente.
function fail() {
  clearAll();
  state.cur = 'Erro';
  state.error = true;
  render();
}


/* ---------- 5. Entrada de números ---------- */

// Chamada antes de aceitar um dígito: se o visor mostra um resultado ou
// acabou de receber um operador, começa um número novo do zero.
// Se era um resultado antigo, também apaga a conta cinza de cima.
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

// Botões 0–9: acrescenta o dígito ao número do visor (limite de 15 dígitos).
function digit(d) {
  if (state.error) clearAll();
  startNumber();
  if (state.cur.replace(/[-.]/g, '').length >= 15) return;
  state.cur = state.cur === '0' ? d : state.cur + d;
  render();
}

// Botão vírgula: adiciona a casa decimal (só uma por número).
function decimal() {
  if (state.error) clearAll();
  startNumber();
  if (!state.cur.includes('.')) state.cur += '.';
  render();
}

// Botão ⌫: apaga o último dígito; se sobrar nada, volta para 0.
// Não apaga um resultado pronto.
function backspace() {
  if (state.error) return clearAll();
  if (state.overwrite) return;
  state.cur = state.cur.slice(0, -1);
  if (state.cur === '' || state.cur === '-') state.cur = '0';
  render();
}

// Botão ±: liga/desliga o sinal de negativo do número do visor.
function toggleSign() {
  if (state.error) return clearAll();
  if (state.cur === '0') return;
  state.cur = state.cur.startsWith('-') ? state.cur.slice(1) : '-' + state.cur;
  render();
}


/* ---------- 6. Operações básicas ---------- */

// Botões + − × ÷.
// - Se já havia uma conta pendente com o 2º número digitado (ex.: 2 + 3 e agora ×),
//   resolve a pendente primeiro (vira 5) e continua a partir dela.
// - Guarda o número atual como "prev" e o operador em "op".
// - O próximo dígito digitado começa um número novo (overwrite).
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

// Botão =: faz a conta pendente, mostra o resultado grande e deixa a conta
// usada (ex.: "2 + 3 =") em cinza acima. Sem operador pendente, não faz nada.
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


/* ---------- 7. Funções extras (√, %, x²) e conversões ---------- */

// Mostra o resultado de uma função extra no visor.
// - "text" é a descrição que vai na linha cinza (ex.: "√(9)").
// - Se havia uma conta pendente (ex.: 100 + 10%), mantém ela e só troca o
//   número atual; você termina com "=".
// - Se não havia, trata como um resultado pronto.
// - r nulo ou infinito vira "Erro".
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

// Raiz quadrada do número do visor. Número negativo gera "Erro".
function sqrt() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  applyResult(`√(${fmt(v)})`, v < 0 ? null : Math.sqrt(v), true);
}

// Número do visor ao quadrado.
function square() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  applyResult(`(${fmt(v)})²`, v * v, true);
}

// Porcentagem. Sozinha, divide por 100 (50% = 0,5).
// Depois de + ou −, vira "porcentagem do primeiro número" (100 + 10% soma 10).
// Depois de × ou ÷, também divide por 100 (100 × 10% = 100 × 0,1).
function percent() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  let r = v / 100;
  if (state.op && state.prev !== null && (state.op === '+' || state.op === '−')) {
    r = (state.prev * v) / 100;
  }
  applyResult(`${fmt(v)}%`, r, true);
}

// Tabela de unidades. Cada número diz quantas unidades-base cabem na unidade
// (base: metro, quilo e litro). Temperatura é tratada à parte, por fórmula.
const UNITS = {
  comprimento: { mm: 0.001, cm: 0.01, m: 1, km: 1000, pol: 0.0254, pé: 0.3048, milha: 1609.344 },
  massa: { mg: 0.000001, g: 0.001, kg: 1, oz: 0.028349523125, lb: 0.45359237 },
  volume: { ml: 0.001, l: 1, 'gal (EUA)': 3.785411784 },
  temperatura: { '°C': 1, '°F': 1, K: 1 },
};

// Converte um valor de uma unidade para outra.
// Temperatura passa sempre por °C no meio (ex.: °F -> °C -> K).
// As demais: converte para a unidade-base e depois para a unidade de destino.
function convertValue(v, cat, from, to) {
  if (cat === 'temperatura') {
    const toC = { '°C': (x) => x, '°F': (x) => ((x - 32) * 5) / 9, K: (x) => x - 273.15 };
    const fromC = { '°C': (x) => x, '°F': (x) => (x * 9) / 5 + 32, K: (x) => x + 273.15 };
    return fromC[to](toC[from](v));
  }
  const table = UNITS[cat];
  return (v * table[from]) / table[to];
}

// Preenche as duas listas de unidades (de / para) conforme o tipo de medida escolhido.
function fillUnits() {
  const names = Object.keys(UNITS[categoryEl.value]);
  const options = names.map((n) => `<option value="${n}">${n}</option>`).join('');
  fromEl.innerHTML = options;
  toEl.innerHTML = options;
  fromEl.selectedIndex = 0;
  toEl.selectedIndex = Math.min(2, names.length - 1);
}

// Botão "Converter": converte o número do visor e fecha o menu.
function convert() {
  if (state.error) return clearAll();
  const v = num(state.cur);
  const from = fromEl.value;
  const to = toEl.value;
  const r = convertValue(v, categoryEl.value, from, to);
  applyResult(`${fmt(v)} ${from} → ${to}`, r, false);
  setMenu(false);
}


/* ---------- 8. Menu oculto ---------- */

// Abre (true) ou fecha (false) o painel do menu: troca a classe "open",
// bloqueia o teclado de números enquanto o menu está aberto e atualiza o
// texto/ícone do botão (☰ ↔ ✕) e a descrição para leitores de tela.
// Sem menu no HTML, não faz nada.
function setMenu(open) {
  if (!menuEl) return;
  menuEl.classList.toggle('open', open);
  menuEl.inert = !open;
  keysEl.inert = open;
  toggleEl.setAttribute('aria-expanded', String(open));
  toggleEl.setAttribute('aria-label', open ? 'Fechar mais funções' : 'Abrir mais funções');
  toggleEl.textContent = open ? '✕' : '☰';
}

// Responde: o menu está aberto agora? (false se o menu não existe)
const isMenuOpen = () => Boolean(menuEl) && menuEl.classList.contains('open');


/* ---------- 9. Eventos ---------- */

// Liga cada valor de data-action / data-fn do HTML à função que ele executa.
const actions = { clear: clearAll, backspace, sign: toggleSign, decimal, equals };
const fns = { sqrt, square, percent };

// Um único "ouvinte" de clique para a calculadora inteira: descobre qual botão
// foi clicado e olha seus atributos data-* para decidir o que fazer.
//   data-digit -> número | data-op -> operador | data-action -> AC, ⌫, ±, vírgula, =
//   data-fn    -> função do menu (fecha o menu depois)
document.querySelector('.calc').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const d = btn.dataset;

  if (d.digit) digit(d.digit);
  else if (d.op) setOp(d.op);
  else if (d.action) actions[d.action]();
  else if (d.fn) { fns[d.fn](); setMenu(false); }
});

// Ligações do menu. O "?." evita erro quando o menu está comentado no HTML.
toggleEl?.addEventListener('click', () => {
  setMenu(!isMenuOpen());
  if (isMenuOpen()) menuEl.querySelector('button').focus();
});
categoryEl?.addEventListener('change', fillUnits);
document.getElementById('convertBtn')?.addEventListener('click', convert);

// Teclado do computador: 0-9, vírgula/ponto, + - * /, Enter ou =, %,
// Backspace e Esc (fecha o menu, ou limpa tudo se o menu estiver fechado).
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;           // não atrapalha atalhos do navegador
  if (e.target.tagName === 'SELECT') return;                // deixa as listas funcionarem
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

  if (handled) e.preventDefault(); // impede, por exemplo, que "/" abra a busca do Firefox
});

// Ao redimensionar a janela, reajusta o tamanho da fonte do resultado.
window.addEventListener('resize', fitResult);


/* ---------- 10. Início ----------
   Prepara as listas de unidades (se o menu existir) e desenha o visor pela primeira vez. */
if (categoryEl) fillUnits();
render();
