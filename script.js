// =========================================
// CHI TIEU CA NHAN - flexible cashflow tracker
// LocalStorage only, no backend
// =========================================

const STORAGE_KEYS = {
  txs: 'txs',
  budget: 'budget',
  openingBalance: 'openingBalance',
  savingTarget: 'savingTarget',
  lastTx: 'lastTx',
  customPresets: 'customPresets',
};

const CATEGORIES = [
  ['Ăn uống', '🍜'],
  ['Cafe / Trà sữa', '☕'],
  ['Đi lại', '🚗'],
  ['Học tập', '📚'],
  ['Mua sắm', '🛍️'],
  ['Giải trí', '🎮'],
  ['Sức khỏe', '💊'],
  ['Điện nước', '💡'],
  ['Tụ tập', '🎉'],
  ['Khác', '📦'],
];

const INCOME_SOURCES = [
  ['Lương / Part-time', '💼'],
  ['Freelance', '🧑‍💻'],
  ['Gia đình', '🏠'],
  ['Học bổng', '🎓'],
  ['Bán đồ', '📦'],
  ['Hoàn tiền', '↩️'],
  ['Thưởng / Quà', '🎁'],
  ['Khác', '💰'],
];

const CAT_ICONS = Object.fromEntries(CATEGORIES);
const INCOME_ICONS = Object.fromEntries(INCOME_SOURCES);
const ALL_LABEL_ICONS = { ...CAT_ICONS, ...INCOME_ICONS };

const CAT_COLORS = {
  'Ăn uống': '#f97316',
  'Cafe / Trà sữa': '#a855f7',
  'Đi lại': '#3b82f6',
  'Học tập': '#10b981',
  'Mua sắm': '#ec4899',
  'Giải trí': '#f59e0b',
  'Sức khỏe': '#ef4444',
  'Điện nước': '#6366f1',
  'Tụ tập': '#14b8a6',
  'Khác': '#8b5cf6',
};

const MOOD_LABELS = {
  necessary: 'Cần thiết',
  normal: 'Bình thường',
  waste: 'Hơi phí',
  regret: 'Hối hận',
};

const DEFAULT_PRESETS = [
  { group: '🍚 Ăn tối', items: [
    { label: '25k', amount: 25000, category: 'Ăn uống', note: 'Ăn tối' },
    { label: '30k', amount: 30000, category: 'Ăn uống', note: 'Ăn tối' },
    { label: '35k', amount: 35000, category: 'Ăn uống', note: 'Ăn tối' },
    { label: '45k', amount: 45000, category: 'Ăn uống', note: 'Ăn tối' },
  ]},
  { group: '🥗 Ăn trưa', items: [
    { label: '25k', amount: 25000, category: 'Ăn uống', note: 'Ăn trưa' },
    { label: '30k', amount: 30000, category: 'Ăn uống', note: 'Ăn trưa' },
    { label: '35k', amount: 35000, category: 'Ăn uống', note: 'Ăn trưa' },
    { label: '45k', amount: 45000, category: 'Ăn uống', note: 'Ăn trưa' },
  ]},
  { group: '⚡ Nhanh', items: [
    { label: '☕ Cafe 25k', amount: 25000, category: 'Cafe / Trà sữa', note: 'Cafe' },
    { label: '⛽ Xăng 50k', amount: 50000, category: 'Đi lại', note: 'Đổ xăng' },
    { label: '🅿️ Gửi xe 5k', amount: 5000, category: 'Đi lại', note: 'Gửi xe' },
    { label: '🛍️ Mua đồ 100k', amount: 100000, category: 'Mua sắm', note: 'Mua đồ' },
  ]},
];

let activeRange = 'month';
let sheetKind = 'expense';
let editKind = 'expense';
let _chartPie = null;
let _chartBar = null;
let _chartCompare = null;

function $(id) { return document.getElementById(id); }

function safeJSONParse(value, fallback) {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
}

function getNumber(key) { return Number(localStorage.getItem(key) || 0); }
function saveNumber(key, value) { localStorage.setItem(key, String(Number(value) || 0)); }
function getBudget() { return getNumber(STORAGE_KEYS.budget); }
function getOpeningBalance() { return getNumber(STORAGE_KEYS.openingBalance); }
function getSavingTarget() { return getNumber(STORAGE_KEYS.savingTarget); }

function normalizeTx(tx) {
  if (!tx || !tx.id || !tx.date || !tx.amount) return null;
  const kind = tx.kind || (tx.flow === 'income' ? 'income' : 'expense');
  return {
    id: tx.id,
    kind,
    amount: Math.abs(Number(tx.amount)),
    category: tx.category || (kind === 'income' ? 'Khác' : 'Khác'),
    note: tx.note || '',
    date: tx.date,
    type: kind === 'expense' ? (tx.type || (tx.isFixed ? 'fixed' : 'flexible')) : '',
    mood: kind === 'expense' ? (tx.mood || 'normal') : '',
    createdAt: tx.createdAt || tx.id,
  };
}

function getTransactions() {
  const data = safeJSONParse(localStorage.getItem(STORAGE_KEYS.txs) || '[]', []);
  return Array.isArray(data) ? data.map(normalizeTx).filter(Boolean) : [];
}

function saveTransactions(txs) { localStorage.setItem(STORAGE_KEYS.txs, JSON.stringify(txs)); }
function getLastTx() { return safeJSONParse(localStorage.getItem(STORAGE_KEYS.lastTx), null); }
function saveLastTx(tx) { localStorage.setItem(STORAGE_KEYS.lastTx, JSON.stringify(tx)); }
function getCustomPresets() {
  const data = safeJSONParse(localStorage.getItem(STORAGE_KEYS.customPresets) || '[]', []);
  return Array.isArray(data) ? data : [];
}
function saveCustomPresets(items) { localStorage.setItem(STORAGE_KEYS.customPresets, JSON.stringify(items)); }

function escapeHTML(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function parseMoney(str) {
  if (!str) return NaN;
  let s = str.toString().toLowerCase().trim();
  s = s.replace(/\s/g, '').replace(/,/g, '.');
  if (/tr$/.test(s)) return Math.round(parseFloat(s.replace('tr', '')) * 1_000_000);
  if (/k$/.test(s)) return Math.round(parseFloat(s.replace('k', '')) * 1_000);
  const dots = (s.match(/\./g) || []).length;
  if (dots > 1) s = s.replace(/\./g, '');
  else if (dots === 1) {
    const parts = s.split('.');
    if (parts[1]?.length === 3) s = s.replace('.', '');
  }
  return parseFloat(s);
}

function fmtMoney(n) {
  if (isNaN(n) || n === null || n === undefined) return '—';
  return Number(n).toLocaleString('vi-VN') + ' ₫';
}
function fmtSignedMoney(n) { return n < 0 ? '-' + fmtMoney(Math.abs(n)) : fmtMoney(n); }
function toLocalISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function todayStr() { return toLocalISODate(); }
function thisMonthStr() { return todayStr().slice(0, 7); }
function lastMonthStr() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return toLocalISODate(d).slice(0, 7);
}
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function formatDate(str) {
  const d = new Date(str + 'T00:00:00');
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function daysLeftInMonth() {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(lastDay - now.getDate() + 1, 1);
}
function showToast(msg, duration = 2200) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), duration);
}

function populateSelect(select, items, includeAll = false, allLabel = 'Tất cả') {
  if (!select) return;
  select.innerHTML = includeAll ? `<option value="">${allLabel}</option>` : '';
  items.forEach(([name, icon]) => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `${icon} ${name}`;
    select.appendChild(opt);
  });
}

function populateCategorySelect(select, includeAll = false) { populateSelect(select, CATEGORIES, includeAll); }
function populateIncomeSelect(select, includeAll = false) { populateSelect(select, INCOME_SOURCES, includeAll); }
function populateMixedFilter() {
  const select = $('filterCat');
  if (!select) return;
  select.innerHTML = '<option value="">Tất cả</option>';
  const expenseGroup = document.createElement('optgroup');
  expenseGroup.label = 'Tiền ra';
  CATEGORIES.forEach(([name, icon]) => {
    const opt = document.createElement('option'); opt.value = name; opt.textContent = `${icon} ${name}`; expenseGroup.appendChild(opt);
  });
  const incomeGroup = document.createElement('optgroup');
  incomeGroup.label = 'Tiền vào';
  INCOME_SOURCES.forEach(([name, icon]) => {
    const opt = document.createElement('option'); opt.value = name; opt.textContent = `${icon} ${name}`; incomeGroup.appendChild(opt);
  });
  select.append(expenseGroup, incomeGroup);
}

function addTransaction({ kind = 'expense', amount, category, note = '', date = todayStr(), type = 'flexible', mood = 'normal' }) {
  if (!amount || isNaN(amount) || amount <= 0) {
    showToast('Số tiền không hợp lệ');
    return false;
  }
  const tx = {
    id: genId(),
    kind,
    amount: Math.round(amount),
    category: category || 'Khác',
    note,
    date,
    type: kind === 'expense' ? type : '',
    mood: kind === 'expense' ? mood : '',
    createdAt: new Date().toISOString(),
  };
  const txs = getTransactions();
  txs.unshift(tx);
  saveTransactions(txs);
  saveLastTx(tx);
  renderAll();
  showToast(`${kind === 'income' ? 'Đã ghi tiền vào' : 'Đã lưu chi tiêu'}: ${fmtMoney(tx.amount)}`);
  return true;
}

function deleteTransaction(id) {
  if (!confirm('Xóa giao dịch này?')) return;
  saveTransactions(getTransactions().filter(t => t.id !== id));
  renderAll();
  showToast('Đã xóa giao dịch');
}

function updateTransaction(id, updates) {
  const txs = getTransactions().map(t => t.id === id ? normalizeTx({ ...t, ...updates, amount: Math.round(updates.amount) }) : t).filter(Boolean);
  saveTransactions(txs);
  renderAll();
  showToast('Đã cập nhật giao dịch');
}

function currentMonthTxs(kind = '') {
  return getTransactions().filter(t => t.date.startsWith(thisMonthStr()) && (!kind || t.kind === kind));
}
function sumTxs(txs) { return txs.reduce((s, t) => s + t.amount, 0); }
function expenseTxs(txs) { return txs.filter(t => t.kind !== 'income'); }
function incomeTxs(txs) { return txs.filter(t => t.kind === 'income'); }

function getFilteredTransactions() {
  const txs = getTransactions();
  const cat = $('filterCat')?.value || '';
  const type = $('filterType')?.value || '';
  const flow = $('filterFlow')?.value || '';
  const month = $('filterMonth')?.value || thisMonthStr();
  const today = todayStr();
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const weekStart = toLocalISODate(weekAgo);

  return txs.filter(t => {
    let okRange = true;
    if (activeRange === 'today') okRange = t.date === today;
    if (activeRange === 'week') okRange = t.date >= weekStart && t.date <= today;
    if (activeRange === 'month') okRange = t.date.startsWith(month);
    if (!okRange) return false;
    if (flow && t.kind !== flow) return false;
    if (cat && t.category !== cat) return false;
    if (type && t.kind === 'expense' && t.type !== type) return false;
    if (type && t.kind === 'income') return false;
    return true;
  });
}

function renderKPI() {
  const txs = getTransactions();
  const monthExpenses = currentMonthTxs('expense');
  const monthIncomes = currentMonthTxs('income');
  const todayExpenses = expenseTxs(txs).filter(t => t.date === todayStr());
  const budget = getBudget();
  const openingBalance = getOpeningBalance();
  const savingTarget = getSavingTarget();

  const monthExpenseTotal = sumTxs(monthExpenses);
  const monthIncomeTotal = sumTxs(monthIncomes);
  const todayTotal = sumTxs(todayExpenses);
  const fixedTotal = sumTxs(monthExpenses.filter(t => t.type === 'fixed'));
  const flexibleTotal = monthExpenseTotal - fixedTotal;
  const cashBalance = openingBalance + monthIncomeTotal - monthExpenseTotal;
  const budgetRemain = budget > 0 ? budget - monthExpenseTotal : null;
  const cashAfterSaving = cashBalance - savingTarget;
  const spendableBase = budget > 0 ? Math.min(Math.max(budgetRemain, 0), Math.max(cashAfterSaving, 0)) : Math.max(cashAfterSaving, 0);
  const dailyLimit = Math.floor(spendableBase / daysLeftInMonth());

  $('kpiMonthIncome').textContent = fmtMoney(monthIncomeTotal);
  $('kpiMonthExpense').textContent = fmtMoney(monthExpenseTotal);
  $('kpiCashBalance').textContent = fmtSignedMoney(cashBalance);
  $('kpiToday').textContent = fmtMoney(todayTotal);
  $('kpiDailyLimit').textContent = spendableBase > 0 ? fmtMoney(dailyLimit) : '0 ₫';
  $('kpiMonth').textContent = fmtMoney(monthExpenseTotal);
  $('kpiRemain').textContent = budgetRemain !== null ? fmtSignedMoney(budgetRemain) : '—';
  $('kpiFixed').textContent = fmtMoney(fixedTotal);
  $('kpiFlexible').textContent = fmtMoney(flexibleTotal);
  $('kpiSavingTarget').textContent = savingTarget > 0 ? fmtMoney(savingTarget) : 'Chưa đặt';
  $('kpiSpendable').textContent = fmtMoney(Math.max(spendableBase, 0));

  renderBudgetProgress(monthExpenseTotal, budget);
  renderStatus({ monthExpenseTotal, monthIncomeTotal, cashBalance, budget, todayTotal, dailyLimit, spendableBase, savingTarget });
  renderAlerts({ monthExpenseTotal, cashBalance, budget, savingTarget, openingBalance, monthIncomeTotal });
  renderSuggestion({ monthExpenseTotal, monthIncomeTotal, cashBalance, budget, savingTarget, fixedTotal, flexibleTotal, spendableBase });
}

function renderBudgetProgress(monthExpenseTotal, budget) {
  const fill = $('budgetProgressFill');
  const pct = $('budgetPercent');
  const label = $('budgetProgressLabel');
  if (budget <= 0) {
    fill.style.width = '0%';
    fill.className = 'budget-progress-fill';
    pct.textContent = '—';
    label.textContent = 'Chưa đặt ngân sách';
    return;
  }
  const ratio = monthExpenseTotal / budget;
  fill.style.width = Math.min(ratio * 100, 100).toFixed(1) + '%';
  pct.textContent = (ratio * 100).toFixed(1) + '%';
  label.textContent = `${fmtMoney(monthExpenseTotal)} / ${fmtMoney(budget)}`;
  fill.className = 'budget-progress-fill';
  if (ratio >= 1) fill.classList.add('over');
  else if (ratio >= 0.8) fill.classList.add('warn');
}

function renderStatus(data) {
  const { monthExpenseTotal, monthIncomeTotal, cashBalance, budget, todayTotal, dailyLimit, spendableBase } = data;
  const title = $('statusTitle');
  const subtitle = $('statusSubtitle');
  const pill = $('statusPill');

  if (monthIncomeTotal <= 0 && getOpeningBalance() <= 0) {
    title.textContent = 'Chưa có dòng tiền vào';
    subtitle.textContent = 'Thu nhập không cố định thì hãy ghi từng lần nhận tiền để web tính số dư thực tế.';
    pill.textContent = 'Cần ghi tiền vào';
    pill.className = 'status-pill neutral';
    return;
  }
  if (cashBalance < 0) {
    title.textContent = 'Số dư đang âm';
    subtitle.textContent = `Bạn đã chi vượt phần tiền đang có khoảng ${fmtMoney(Math.abs(cashBalance))}.`;
    pill.textContent = 'Nguy hiểm';
    pill.className = 'status-pill danger';
    return;
  }
  if (budget > 0 && monthExpenseTotal >= budget) {
    title.textContent = 'Đã vượt ngân sách chi tiêu';
    subtitle.textContent = `Bạn đã vượt ${fmtMoney(monthExpenseTotal - budget)}. Nên dừng các khoản linh hoạt.`;
    pill.textContent = 'Vượt ngân sách';
    pill.className = 'status-pill danger';
    return;
  }
  if (spendableBase <= 0) {
    title.textContent = 'Nên tạm ngưng chi linh hoạt';
    subtitle.textContent = 'Sau khi trừ mục tiêu tiết kiệm/ngân sách, phần có thể tiêu gần như không còn.';
    pill.textContent = 'Cẩn thận';
    pill.className = 'status-pill warn';
    return;
  }
  if (todayTotal > dailyLimit && dailyLimit > 0) {
    title.textContent = 'Hôm nay hơi mạnh tay';
    subtitle.textContent = `Bạn đã vượt hạn mức gợi ý hôm nay ${fmtMoney(todayTotal - dailyLimit)}.`;
    pill.textContent = 'Chú ý hôm nay';
    pill.className = 'status-pill warn';
    return;
  }
  title.textContent = 'Dòng tiền đang ổn';
  subtitle.textContent = `Còn có thể tiêu khoảng ${fmtMoney(dailyLimit)}/ngày nếu giữ mục tiêu hiện tại.`;
  pill.textContent = 'An toàn';
  pill.className = 'status-pill good';
}

function renderAlerts(data) {
  const { monthExpenseTotal, cashBalance, budget, savingTarget, openingBalance, monthIncomeTotal } = data;
  const area = $('alertArea');
  const alerts = [];
  if (openingBalance <= 0 && monthIncomeTotal <= 0) alerts.push('<div class="alert alert-warn">💵 Bạn chưa ghi tiền vào. Với thu nhập không cố định, hãy ghi từng lần nhận tiền để số dư không bị sai.</div>');
  if (cashBalance < 0) alerts.push(`<div class="alert alert-danger">🚨 Số dư âm ${fmtMoney(Math.abs(cashBalance))}. Cần kiểm tra lại khoản chi hoặc ghi thêm tiền vào nếu có.</div>`);
  if (budget > 0) {
    const ratio = monthExpenseTotal / budget;
    if (ratio >= 1) alerts.push(`<div class="alert alert-danger">🚨 Bạn đã vượt ngân sách tháng ${fmtMoney(monthExpenseTotal - budget)}.</div>`);
    else if (ratio >= 0.8) alerts.push(`<div class="alert alert-warn">⚠️ Bạn đã dùng ${(ratio * 100).toFixed(0)}% ngân sách. Nên hạn chế các khoản không cần thiết.</div>`);
  }
  if (savingTarget > 0 && cashBalance < savingTarget) alerts.push(`<div class="alert alert-warn">🏦 Số dư hiện tại chưa đủ mục tiêu tiết kiệm. Còn thiếu ${fmtMoney(savingTarget - cashBalance)}.</div>`);
  area.innerHTML = alerts.join('');
}

function renderSuggestion(data) {
  const { monthExpenseTotal, monthIncomeTotal, cashBalance, budget, savingTarget, fixedTotal, flexibleTotal, spendableBase } = data;
  const box = $('suggestionBox');
  let html = '';
  html += `💡 Vì thu nhập không cố định, web đang dùng công thức: <strong>Số dư đầu tháng + tiền vào - tiền ra</strong> để tính số dư.<br>`;
  if (monthIncomeTotal > 0) html += `💵 Tháng này bạn đã có <strong>${fmtMoney(monthIncomeTotal)}</strong> tiền vào và <strong>${fmtMoney(monthExpenseTotal)}</strong> tiền ra.<br>`;
  if (spendableBase > 0) html += `🧭 Còn <strong>${daysLeftInMonth()} ngày</strong>. Hạn mức gợi ý là <strong>${fmtMoney(Math.floor(spendableBase / daysLeftInMonth()))}/ngày</strong>.<br>`;
  if (budget > 0 && budget < cashBalance) html += `🎯 Ngân sách đang thấp hơn số dư, nên app ưu tiên giới hạn theo ngân sách để bạn không tiêu quá tay.<br>`;
  if (fixedTotal > 0) html += `📌 Chi cố định chiếm <strong>${monthExpenseTotal ? ((fixedTotal / monthExpenseTotal) * 100).toFixed(0) : 0}%</strong>, chi linh hoạt là <strong>${fmtMoney(flexibleTotal)}</strong>.`;
  if (savingTarget > 0 && cashBalance >= savingTarget) html += `🏦 Nếu không chi thêm, bạn đang giữ được mục tiêu tiết kiệm <strong>${fmtMoney(savingTarget)}</strong>.`;
  box.innerHTML = html;
}

function renderPresets() {
  const container = $('presetContainer');
  const custom = getCustomPresets();
  const groups = [...DEFAULT_PRESETS];
  if (custom.length) groups.push({ group: '⭐ Của tôi', items: custom });

  container.innerHTML = groups.map(group => `
    <div class="preset-group">
      <span class="preset-label">${escapeHTML(group.group)}</span>
      <div class="preset-btns">
        ${group.items.map(item => `
          <button class="preset-btn" type="button" data-amount="${item.amount}" data-cat="${escapeHTML(item.category)}" data-note="${escapeHTML(item.note || item.label)}">
            ${escapeHTML(item.label)}
          </button>
        `).join('')}
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      addTransaction({ kind: 'expense', amount: Number(btn.dataset.amount), category: btn.dataset.cat, note: btn.dataset.note, date: todayStr(), type: 'flexible', mood: 'normal' });
    });
  });
}

function renderCustomPresetList() {
  const list = $('customPresetList');
  const items = getCustomPresets();
  if (!items.length) {
    list.innerHTML = '<div class="empty-small">Chưa có nút tùy chỉnh.</div>';
    return;
  }
  list.innerHTML = items.map(item => `
    <div class="custom-preset-item">
      <span>${escapeHTML(item.label)} · ${fmtMoney(item.amount)}</span>
      <button data-delete-preset="${item.id}">Xóa</button>
    </div>
  `).join('');
  list.querySelectorAll('[data-delete-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      saveCustomPresets(getCustomPresets().filter(p => p.id !== btn.dataset.deletePreset));
      renderPresets();
      renderCustomPresetList();
    });
  });
}

function renderRepeatLast() {
  const last = getLastTx();
  const area = $('repeatLastArea');
  const label = $('repeatLastLabel');
  if (!last) { area.hidden = true; return; }
  area.hidden = false;
  const sign = last.kind === 'income' ? '+' : '−';
  label.textContent = `${last.kind === 'income' ? '💵' : (CAT_ICONS[last.category] || '')} ${last.category} — ${sign}${fmtMoney(last.amount)}${last.note ? ' (' + last.note + ')' : ''}`;
}

function renderTransactions() {
  const txs = getFilteredTransactions();
  const list = $('txList');
  $('txCount').textContent = `${txs.length} giao dịch`;
  if (!txs.length) {
    list.innerHTML = '<div class="tx-empty">Không có giao dịch nào trong bộ lọc này.</div>';
    return;
  }

  list.innerHTML = txs.map(t => {
    const note = t.note ? `<span class="tx-note"> · ${escapeHTML(t.note)}</span>` : '';
    const isIncome = t.kind === 'income';
    const icon = isIncome ? (INCOME_ICONS[t.category] || '💰') : (CAT_ICONS[t.category] || '📦');
    const detail = isIncome ? 'Tiền vào' : `${t.type === 'fixed' ? 'Cố định' : 'Linh hoạt'} · ${MOOD_LABELS[t.mood] || 'Bình thường'}`;
    return `
      <article class="tx-item ${isIncome ? 'tx-income' : ''}" data-id="${t.id}">
        <div class="tx-cat-badge" style="--badge-color:${isIncome ? '#10b981' : (CAT_COLORS[t.category] || '#8b5cf6')}">${icon}</div>
        <div class="tx-body">
          <div class="tx-top"><span class="tx-cat-name">${escapeHTML(t.category)}</span>${note}</div>
          <div class="tx-date">${formatDate(t.date)} · ${detail}</div>
        </div>
        <div class="tx-amount ${isIncome ? 'income-amount' : ''}">${isIncome ? '+' : '−'}${fmtMoney(t.amount)}</div>
        <div class="tx-actions">
          <button class="tx-edit" data-edit="${t.id}" title="Sửa">Sửa</button>
          <button class="tx-delete" data-delete="${t.id}" title="Xóa">✕</button>
        </div>
      </article>
    `;
  }).join('');

  list.querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', () => deleteTransaction(btn.dataset.delete)));
  list.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => openEditSheet(btn.dataset.edit)));
}

function renderInsights() {
  const txs = getTransactions();
  const monthExpenses = currentMonthTxs('expense');
  const monthIncomes = currentMonthTxs('income');
  const prevExpenses = expenseTxs(txs).filter(t => t.date.startsWith(lastMonthStr()));
  const expenseTotal = sumTxs(monthExpenses);
  const incomeTotal = sumTxs(monthIncomes);
  const prevExpenseTotal = sumTxs(prevExpenses);
  const cashBalance = getOpeningBalance() + incomeTotal - expenseTotal;
  const budget = getBudget();
  const insights = [];

  if (!monthIncomes.length && getOpeningBalance() <= 0) insights.push({ type: 'warn', text: '💵 Tháng này chưa ghi tiền vào. Với thu nhập thất thường, nên ghi từng lần nhận tiền để app tính đúng số dư.' });
  if (!txs.some(t => t.kind === 'expense' && t.date === todayStr())) insights.push({ type: 'warn', text: '📝 Hôm nay bạn chưa ghi khoản chi nào. Bấm nút + Ghi nhanh để lưu ngay.' });
  if (monthExpenses.length) {
    const byCat = {};
    monthExpenses.forEach(t => byCat[t.category] = (byCat[t.category] || 0) + t.amount);
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    insights.push({ type: 'info', text: `📊 Tháng này bạn tiêu nhiều nhất vào <strong>${top[0]}</strong>: ${fmtMoney(top[1])}.` });
  }
  if (incomeTotal > 0) insights.push({ type: 'good', text: `💵 Tiền vào tháng này là <strong>${fmtMoney(incomeTotal)}</strong>, tiền ra là <strong>${fmtMoney(expenseTotal)}</strong>.` });
  if (prevExpenseTotal > 0) {
    const diff = expenseTotal - prevExpenseTotal;
    insights.push(diff > 0
      ? { type: 'warn', text: `📈 Tháng này đang chi nhiều hơn tháng trước ${fmtMoney(diff)}.` }
      : { type: 'good', text: `📉 Tháng này đang chi ít hơn tháng trước ${fmtMoney(Math.abs(diff))}.` });
  }
  if (budget > 0) {
    const ratio = expenseTotal / budget;
    if (ratio >= 1) insights.push({ type: 'danger', text: `🚨 Đã vượt ngân sách ${fmtMoney(expenseTotal - budget)}.` });
    else if (ratio >= 0.8) insights.push({ type: 'warn', text: `⚠️ Đã dùng ${(ratio * 100).toFixed(0)}% ngân sách.` });
  }
  const wasteTotal = sumTxs(monthExpenses.filter(t => ['waste', 'regret'].includes(t.mood)));
  if (wasteTotal > 0) insights.push({ type: 'warn', text: `🤔 Các khoản “hơi phí/hối hận” tháng này là ${fmtMoney(wasteTotal)}.` });
  if (cashBalance < 0) insights.push({ type: 'danger', text: `🚨 Số dư tháng này đang âm ${fmtMoney(Math.abs(cashBalance))}.` });

  $('insightsList').innerHTML = insights.length
    ? insights.map(i => `<div class="insight-item ${i.type}">${i.text}</div>`).join('')
    : '<div class="insight-item good">✨ Mọi thứ đang ổn. Tiếp tục ghi chép đều nhé.</div>';
}

function renderExtraStats() {
  const monthExpenses = currentMonthTxs('expense');
  const monthIncomes = currentMonthTxs('income');
  const top = [...monthExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5);
  $('topExpenses').innerHTML = top.length ? top.map((t, i) => `
    <div class="rank-item"><span>${i + 1}. ${CAT_ICONS[t.category] || ''} ${escapeHTML(t.note || t.category)}</span><strong>${fmtMoney(t.amount)}</strong></div>
  `).join('') : '<div class="empty-small">Chưa có dữ liệu chi tiêu tháng này.</div>';

  const topIn = [...monthIncomes].sort((a, b) => b.amount - a.amount).slice(0, 5);
  $('topIncomes').innerHTML = topIn.length ? topIn.map((t, i) => `
    <div class="rank-item income-rank"><span>${i + 1}. ${INCOME_ICONS[t.category] || '💰'} ${escapeHTML(t.note || t.category)}</span><strong>+${fmtMoney(t.amount)}</strong></div>
  `).join('') : '<div class="empty-small">Chưa có tiền vào tháng này.</div>';

  const byDay = {};
  monthExpenses.forEach(t => byDay[t.date] = (byDay[t.date] || 0) + t.amount);
  const maxDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
  $('biggestDay').innerHTML = maxDay ? `<strong>${formatDate(maxDay[0])}</strong><span>${fmtMoney(maxDay[1])}</span>` : '—';

  const byMood = { necessary: 0, normal: 0, waste: 0, regret: 0 };
  monthExpenses.forEach(t => byMood[t.mood || 'normal'] += t.amount);
  $('moodStats').innerHTML = Object.entries(byMood).map(([mood, val]) => `
    <div class="mood-row"><span>${MOOD_LABELS[mood]}</span><strong>${fmtMoney(val)}</strong></div>
  `).join('');
}

function chartEmptyPlugin() {
  return {
    id: 'emptyMessage',
    afterDraw(chart) {
      const data = chart.data.datasets?.flatMap(ds => ds.data || []) || [];
      const sum = data.reduce((a, b) => a + Number(b || 0), 0);
      if (sum > 0) return;
      const { ctx, chartArea } = chart;
      if (!chartArea) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px Be Vietnam Pro';
      ctx.fillText('Chưa có dữ liệu', (chartArea.left + chartArea.right) / 2, (chartArea.top + chartArea.bottom) / 2);
      ctx.restore();
    }
  };
}

function renderCharts() {
  if (typeof Chart === 'undefined') return;
  const month = $('filterMonth')?.value || thisMonthStr();
  const monthExpenses = getTransactions().filter(t => t.kind === 'expense' && t.date.startsWith(month));
  const monthIncomes = getTransactions().filter(t => t.kind === 'income' && t.date.startsWith(month));
  const expenseTotal = sumTxs(monthExpenses);

  const catTotals = {};
  monthExpenses.forEach(t => catTotals[t.category] = (catTotals[t.category] || 0) + t.amount);
  const catKeys = Object.keys(CAT_ICONS);
  const catData = catKeys.map(k => catTotals[k] || 0);

  if (_chartPie) _chartPie.destroy();
  _chartPie = new Chart($('chartPie'), {
    type: 'doughnut',
    plugins: [chartEmptyPlugin()],
    data: {
      labels: catKeys.map(k => `${CAT_ICONS[k]} ${k}`),
      datasets: [{ data: catData, backgroundColor: catKeys.map(k => CAT_COLORS[k]), borderWidth: 2, borderColor: '#fff' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { position: window.innerWidth < 640 ? 'bottom' : 'right', labels: { boxWidth: 12, font: { family: 'Be Vietnam Pro', size: 11 } } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${fmtMoney(ctx.raw)}${expenseTotal ? ` (${((ctx.raw / expenseTotal) * 100).toFixed(1)}%)` : ''}` } }
      }
    }
  });

  const [year, mon] = month.split('-').map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const dayLabels = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));
  const dayExpenses = Array(daysInMonth).fill(0);
  const dayIncomes = Array(daysInMonth).fill(0);
  monthExpenses.forEach(t => { const idx = Number(t.date.slice(8, 10)) - 1; if (idx >= 0) dayExpenses[idx] += t.amount; });
  monthIncomes.forEach(t => { const idx = Number(t.date.slice(8, 10)) - 1; if (idx >= 0) dayIncomes[idx] += t.amount; });

  if (_chartBar) _chartBar.destroy();
  _chartBar = new Chart($('chartBar'), {
    type: 'bar',
    plugins: [chartEmptyPlugin()],
    data: {
      labels: dayLabels,
      datasets: [
        { label: 'Tiền vào', data: dayIncomes, backgroundColor: '#10b98166', borderRadius: 6 },
        { label: 'Tiền ra', data: dayExpenses, backgroundColor: '#1a6cff33', borderColor: '#1a6cff', borderWidth: 1.5, borderRadius: 6 },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { boxWidth: 12, font: { family: 'Be Vietnam Pro', size: 11 } } } },
      scales: {
        y: { ticks: { callback: v => v >= 1000 ? `${v / 1000}k` : v }, grid: { color: '#f1f5f9' } },
        x: { ticks: { maxTicksLimit: window.innerWidth < 640 ? 8 : 16 }, grid: { display: false } }
      }
    }
  });

  renderCompareChart(month);
}

function renderCompareChart(currentMonth) {
  const [y, m] = currentMonth.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const allTxs = getTransactions().filter(t => t.kind === 'expense');
  const cats = Object.keys(CAT_ICONS);
  const currentData = cats.map(c => sumTxs(allTxs.filter(t => t.date.startsWith(currentMonth) && t.category === c)));
  const prevData = cats.map(c => sumTxs(allTxs.filter(t => t.date.startsWith(prevMonth) && t.category === c)));

  if (_chartCompare) _chartCompare.destroy();
  _chartCompare = new Chart($('chartCompare'), {
    type: 'bar',
    plugins: [chartEmptyPlugin()],
    data: {
      labels: cats.map(c => `${CAT_ICONS[c]} ${c}`),
      datasets: [
        { label: `Tháng ${m}`, data: currentData, backgroundColor: '#1a6cff99', borderRadius: 5 },
        { label: `Tháng ${prevDate.getMonth() + 1}`, data: prevData, backgroundColor: '#10b98166', borderRadius: 5 },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { boxWidth: 12, font: { family: 'Be Vietnam Pro', size: 11 } } } },
      scales: {
        y: { ticks: { callback: v => v >= 1000 ? `${v / 1000}k` : v }, grid: { color: '#f1f5f9' } },
        x: { ticks: { maxRotation: 35, font: { size: 10 } }, grid: { display: false } }
      }
    }
  });
}

function openSheet(sheet) {
  $('sheetBackdrop').hidden = false;
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('open'));
}
function closeSheets() {
  document.querySelectorAll('.bottom-sheet').forEach(sheet => {
    sheet.classList.remove('open');
    setTimeout(() => sheet.hidden = true, 180);
  });
  $('sheetBackdrop').hidden = true;
}
function setSheetKind(kind) {
  sheetKind = kind;
  document.querySelectorAll('[data-sheet-kind]').forEach(btn => btn.classList.toggle('active', btn.dataset.sheetKind === kind));
  if (kind === 'income') {
    populateIncomeSelect($('sheetCategory'));
    $('sheetCategory').value = 'Lương / Part-time';
    document.querySelector('.sheet-expense-extra').style.display = 'none';
  } else {
    populateCategorySelect($('sheetCategory'));
    $('sheetCategory').value = 'Ăn uống';
    document.querySelector('.sheet-expense-extra').style.display = '';
  }
}
function setEditKind(kind) {
  editKind = kind;
  document.querySelectorAll('[data-edit-kind]').forEach(btn => btn.classList.toggle('active', btn.dataset.editKind === kind));
  if (kind === 'income') {
    populateIncomeSelect($('editCategory'));
    document.querySelector('.edit-expense-extra').style.display = 'none';
  } else {
    populateCategorySelect($('editCategory'));
    document.querySelector('.edit-expense-extra').style.display = '';
  }
}
function openQuickSheet() {
  $('sheetAmount').value = '';
  $('sheetNote').value = '';
  $('sheetDate').value = todayStr();
  setSheetKind('expense');
  openSheet($('quickSheet'));
  setTimeout(() => $('sheetAmount').focus(), 100);
}
function openEditSheet(id) {
  const tx = getTransactions().find(t => t.id === id);
  if (!tx) return;
  $('editId').value = tx.id;
  $('editAmount').value = tx.amount.toLocaleString('vi-VN');
  setEditKind(tx.kind || 'expense');
  $('editCategory').value = tx.category;
  $('editDate').value = tx.date;
  $('editNote').value = tx.note || '';
  $('editType').value = tx.type || 'flexible';
  $('editMood').value = tx.mood || 'normal';
  openSheet($('editSheet'));
}

function exportCSV() {
  const txs = getTransactions();
  if (!txs.length) { showToast('Chưa có dữ liệu để xuất'); return; }
  const header = ['Ngày', 'Dòng tiền', 'Số tiền (VND)', 'Danh mục/Nguồn', 'Ghi chú', 'Loại chi', 'Cảm giác'];
  const rows = txs.map(t => [
    t.date,
    t.kind === 'income' ? 'Tiền vào' : 'Tiền ra',
    t.amount,
    t.category,
    `"${(t.note || '').replace(/"/g, '""')}"`,
    t.kind === 'expense' ? (t.type === 'fixed' ? 'Cố định' : 'Linh hoạt') : '',
    t.kind === 'expense' ? (MOOD_LABELS[t.mood] || t.mood) : '',
  ]);
  const bom = '\uFEFF';
  const csv = bom + [header, ...rows].map(r => r.join(',')).join('\n');
  downloadBlob(csv, `dong-tien-${thisMonthStr()}.csv`, 'text/csv;charset=utf-8;');
  showToast(`Đã xuất ${txs.length} giao dịch`);
}

function backupJSON() {
  const data = {
    transactions: getTransactions(),
    budget: getBudget(),
    openingBalance: getOpeningBalance(),
    savingTarget: getSavingTarget(),
    customPresets: getCustomPresets(),
    exportedAt: new Date().toISOString(),
  };
  downloadBlob(JSON.stringify(data, null, 2), `backup-chi-tieu-${todayStr()}.json`, 'application/json');
}
function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const data = safeJSONParse(reader.result, null);
    if (!data || !Array.isArray(data.transactions)) { showToast('File backup không hợp lệ'); return; }
    if (!confirm('Nhập backup sẽ ghi đè dữ liệu hiện tại. Tiếp tục?')) return;
    saveTransactions(data.transactions.map(normalizeTx).filter(Boolean));
    saveNumber(STORAGE_KEYS.budget, data.budget || 0);
    saveNumber(STORAGE_KEYS.openingBalance, data.openingBalance || data.income || 0);
    saveNumber(STORAGE_KEYS.savingTarget, data.savingTarget || 0);
    saveCustomPresets(Array.isArray(data.customPresets) ? data.customPresets : []);
    hydrateSettingsInputs(true);
    renderAll();
    showToast('Đã nhập backup');
  };
  reader.readAsText(file);
}

function renderAll() {
  renderKPI();
  renderPresets();
  renderRepeatLast();
  renderTransactions();
  renderInsights();
  renderExtraStats();
  renderCharts();
  renderCustomPresetList();
}
function hydrateSettingsInputs(clear = false) {
  if (clear) {
    $('inputBudget').value = '';
    $('inputOpeningBalance').value = '';
    $('inputSavingTarget').value = '';
  }
  if (getBudget() > 0) $('inputBudget').value = getBudget().toLocaleString('vi-VN');
  if (getOpeningBalance() > 0) $('inputOpeningBalance').value = getOpeningBalance().toLocaleString('vi-VN');
  if (getSavingTarget() > 0) $('inputSavingTarget').value = getSavingTarget().toLocaleString('vi-VN');
}
function saveSettingMoney(key, inputId, message, allowZero = true) {
  const raw = $(inputId).value.trim();
  const val = raw ? parseMoney(raw) : 0;
  if (isNaN(val) || val < 0 || (!allowZero && val <= 0)) { showToast('Giá trị không hợp lệ'); return; }
  saveNumber(key, val);
  renderAll();
  showToast(message);
}
function syncRangeButtons() {
  document.querySelectorAll('.range-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.range === activeRange));
}
function debounce(fn, wait) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function initEventListeners() {
  $('expenseForm').addEventListener('submit', e => {
    e.preventDefault();
    const ok = addTransaction({
      kind: 'expense',
      amount: parseMoney($('inputAmount').value),
      category: $('inputCategory').value,
      note: $('inputNote').value.trim(),
      date: $('inputDate').value || todayStr(),
      type: $('inputType').value,
      mood: $('inputMood').value,
    });
    if (ok) {
      $('inputAmount').value = '';
      $('inputNote').value = '';
      $('inputDate').value = todayStr();
      $('inputType').value = 'flexible';
      $('inputMood').value = 'normal';
    }
  });

  $('incomeForm').addEventListener('submit', e => {
    e.preventDefault();
    const ok = addTransaction({
      kind: 'income',
      amount: parseMoney($('incomeAmount').value),
      category: $('incomeSource').value,
      note: $('incomeNote').value.trim(),
      date: $('incomeDate').value || todayStr(),
    });
    if (ok) {
      $('incomeAmount').value = '';
      $('incomeNote').value = '';
      $('incomeDate').value = todayStr();
    }
  });

  $('btnFocusAmount').addEventListener('click', () => $('inputAmount').focus());
  $('btnFocusIncome').addEventListener('click', () => $('incomeAmount').focus());
  $('btnRepeatLast').addEventListener('click', () => {
    const last = getLastTx();
    if (!last) return;
    addTransaction({ kind: last.kind || 'expense', amount: last.amount, category: last.category, note: last.note, date: todayStr(), type: last.type || 'flexible', mood: last.mood || 'normal' });
  });

  $('btnSetBudget').addEventListener('click', () => saveSettingMoney(STORAGE_KEYS.budget, 'inputBudget', 'Đã lưu ngân sách'));
  $('btnSetOpeningBalance').addEventListener('click', () => saveSettingMoney(STORAGE_KEYS.openingBalance, 'inputOpeningBalance', 'Đã lưu số dư đầu tháng'));
  $('btnSetSavingTarget').addEventListener('click', () => saveSettingMoney(STORAGE_KEYS.savingTarget, 'inputSavingTarget', 'Đã lưu mục tiêu tiết kiệm'));

  $('filterMonth').addEventListener('change', () => { activeRange = 'month'; syncRangeButtons(); renderAll(); });
  $('filterCat').addEventListener('change', renderTransactions);
  $('filterType').addEventListener('change', renderTransactions);
  $('filterFlow').addEventListener('change', renderTransactions);
  document.querySelectorAll('.range-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeRange = btn.dataset.range;
      syncRangeButtons();
      renderTransactions();
    });
  });

  $('btnExportCSV').addEventListener('click', exportCSV);
  $('btnBackupJSON').addEventListener('click', backupJSON);
  $('inputImportJSON').addEventListener('change', e => e.target.files?.[0] && importJSON(e.target.files[0]));

  $('btnClearAll').addEventListener('click', () => {
    if (!confirm('Xóa toàn bộ dữ liệu chi tiêu?')) return;
    if (!confirm('Hành động này không thể hoàn tác. Xác nhận lần cuối?')) return;
    Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k));
    hydrateSettingsInputs(true);
    renderAll();
    showToast('Đã xóa toàn bộ dữ liệu');
  });

  $('btnAddCustomPreset').addEventListener('click', () => {
    const label = $('customPresetLabel').value.trim();
    const amount = parseMoney($('customPresetAmount').value);
    const category = $('customPresetCat').value;
    const note = $('customPresetNote').value.trim() || label;
    if (!label || isNaN(amount) || amount <= 0) { showToast('Nhập tên nút và số tiền hợp lệ'); return; }
    const items = getCustomPresets();
    items.push({ id: genId(), label, amount: Math.round(amount), category, note });
    saveCustomPresets(items);
    $('customPresetLabel').value = '';
    $('customPresetAmount').value = '';
    $('customPresetNote').value = '';
    renderPresets();
    renderCustomPresetList();
    showToast('Đã thêm nút nhập nhanh');
  });

  $('fabAdd').addEventListener('click', openQuickSheet);
  $('btnOpenSettings').addEventListener('click', () => document.querySelector('#settings').scrollIntoView({ behavior: 'smooth' }));
  $('sheetBackdrop').addEventListener('click', closeSheets);
  document.querySelectorAll('[data-close-sheet]').forEach(btn => btn.addEventListener('click', closeSheets));
  document.querySelectorAll('[data-sheet-kind]').forEach(btn => btn.addEventListener('click', () => setSheetKind(btn.dataset.sheetKind)));
  document.querySelectorAll('[data-edit-kind]').forEach(btn => btn.addEventListener('click', () => setEditKind(btn.dataset.editKind)));

  $('sheetForm').addEventListener('submit', e => {
    e.preventDefault();
    const ok = addTransaction({
      kind: sheetKind,
      amount: parseMoney($('sheetAmount').value),
      category: $('sheetCategory').value,
      note: $('sheetNote').value.trim(),
      date: $('sheetDate').value || todayStr(),
      type: $('sheetType').value,
      mood: $('sheetMood').value,
    });
    if (ok) closeSheets();
  });

  $('editForm').addEventListener('submit', e => {
    e.preventDefault();
    const amount = parseMoney($('editAmount').value);
    if (isNaN(amount) || amount <= 0) { showToast('Số tiền không hợp lệ'); return; }
    updateTransaction($('editId').value, {
      kind: editKind,
      amount,
      category: $('editCategory').value,
      note: $('editNote').value.trim(),
      date: $('editDate').value || todayStr(),
      type: editKind === 'expense' ? $('editType').value : '',
      mood: editKind === 'expense' ? $('editMood').value : '',
    });
    closeSheets();
  });

  window.addEventListener('resize', debounce(renderCharts, 250));
}

function init() {
  ['inputCategory', 'customPresetCat'].forEach(id => populateCategorySelect($(id)));
  populateIncomeSelect($('incomeSource'));
  populateMixedFilter();
  setSheetKind('expense');
  setEditKind('expense');
  $('inputDate').value = todayStr();
  $('incomeDate').value = todayStr();
  $('sheetDate').value = todayStr();
  $('filterMonth').value = thisMonthStr();
  hydrateSettingsInputs(true);
  initEventListeners();
  renderAll();
}

document.addEventListener('DOMContentLoaded', init);
