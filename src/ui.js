import {
  DEFAULT_INPUTS,
  PRESETS,
  calculate,
  whatIfs,
  rampTable,
  fixAdvice,
  roasTier,
  summaryText,
  buildCSV,
  formatINR,
  formatNumber,
  parseNumber,
} from './logic.js';

const FEE_CONFIG = {
  pct: { min: 0, max: 50, step: 1, unit: 'pct', decimals: 1, scale: 'linear', hint: 'Percent of ad spend. Leave at 0 if you run ads yourself.' },
  flat: { min: 0, max: 200000, step: 500, unit: 'inr', decimals: 0, scale: 'linear', hint: 'A fixed monthly fee in rupees. Leave at 0 if you run ads yourself.' },
};
const BADGE_TEXT = { 1: 'Break-even!', 2: 'Doubled!', 3: 'Money machine!' };
const GUESS_KEYS = ['cpc', 'clickToLead', 'leadToCustomer', 'orderValue', 'repeat'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function fieldConfig(el) {
  const d = el.dataset;
  return {
    name: d.field,
    min: Number(d.min),
    max: Number(d.max),
    step: Number(d.step),
    scale: d.scale || 'linear',
    unit: d.unit,
    decimals: Number(d.decimals || 0),
  };
}

function toSlider(cfg, value) {
  if (cfg.scale !== 'log') return Math.min(cfg.max, Math.max(cfg.min, value));
  const v = Math.min(cfg.max, Math.max(cfg.min, value));
  return (Math.log(v / cfg.min) / Math.log(cfg.max / cfg.min)) * 1000;
}

function fromSlider(cfg, raw) {
  const t = Number(raw);
  const v = cfg.scale === 'log' ? cfg.min * Math.pow(cfg.max / cfg.min, t / 1000) : t;
  const stepped = Math.round(v / cfg.step) * cfg.step;
  return Math.min(cfg.max, Math.max(cfg.min, Number(stepped.toFixed(4))));
}

function hardLimits(cfg) {
  const hardMax = cfg.unit === 'pct' ? 100 : 1e10;
  return { hardMin: cfg.min, hardMax };
}

const fmtCount = (v) => formatNumber(v, v < 10 ? 1 : 0);
const fmtMoney = (v) => formatINR(v, Math.abs(v) < 100 && v % 1 !== 0 ? 2 : 0);

export function createPlanner({ fx }) {
  const state = { ...DEFAULT_INPUTS, ramp: [...DEFAULT_INPUTS.ramp] };
  const fields = new Map();
  let activePreset = null;
  let tweaks = 0;
  let shownTier = 0;
  let wasLoss = false;
  const earned = new Set();

  const svg = $('.funnel-svg');
  const out = (id) => document.getElementById(`out-${id}`);

  function syncField(name) {
    const f = fields.get(name);
    if (!f) return;
    const cfg = fieldConfig(f.el);
    const value = state[name];
    if (cfg.scale === 'log') {
      f.range.min = 0;
      f.range.max = 1000;
      f.range.step = 1;
    } else {
      f.range.min = cfg.min;
      f.range.max = cfg.max;
      f.range.step = cfg.step;
    }
    f.range.value = toSlider(cfg, value);
    const pct = ((f.range.value - f.range.min) / (f.range.max - f.range.min)) * 100;
    f.range.style.setProperty('--fill', `${pct}%`);
    if (document.activeElement !== f.box) f.box.value = formatNumber(value, cfg.decimals);
  }

  function updateFill(f) {
    const pct = ((f.range.value - f.range.min) / (f.range.max - f.range.min)) * 100;
    f.range.style.setProperty('--fill', `${pct}%`);
  }

  function countTweak() {
    tweaks += 1;
    const el = $('#tweak-counter');
    el.textContent = `Tweaks: ${tweaks}`;
    fx.wiggle(el);
  }

  function setValue(name, value, { tweak = true } = {}) {
    state[name] = value;
    if (GUESS_KEYS.includes(name) || name === 'budget' || name === 'targetCustomers') activePreset = null;
    if (tweak) countTweak();
    render();
  }

  function bindFields() {
    $$('.field[data-field]').forEach((el) => {
      const range = $('input[type="range"]', el);
      const box = $('input[type="text"]', el);
      const f = { el, range, box };
      fields.set(el.dataset.field, f);

      range.addEventListener('input', () => {
        const cfg = fieldConfig(el);
        const v = fromSlider(cfg, range.value);
        updateFill(f);
        box.value = formatNumber(v, cfg.decimals);
        state[cfg.name] = v;
        if (GUESS_KEYS.includes(cfg.name) || cfg.name === 'budget' || cfg.name === 'targetCustomers') activePreset = null;
        render();
      });
      range.addEventListener('change', countTweak);

      box.addEventListener('input', () => {
        const cfg = fieldConfig(el);
        const { hardMin, hardMax } = hardLimits(cfg);
        const v = parseNumber(box.value);
        if (box.value.trim() === '' || v < hardMin || v > hardMax) return;
        state[cfg.name] = v;
        range.value = toSlider(cfg, v);
        updateFill(f);
        if (GUESS_KEYS.includes(cfg.name) || cfg.name === 'budget' || cfg.name === 'targetCustomers') activePreset = null;
        render();
      });
      box.addEventListener('focus', () => {
        const cfg = fieldConfig(el);
        f.focusValue = state[cfg.name];
        box.value = String(Number(state[cfg.name].toFixed(cfg.decimals)));
        box.select();
      });
      box.addEventListener('blur', () => {
        const cfg = fieldConfig(el);
        const { hardMin, hardMax } = hardLimits(cfg);
        const v = Math.min(hardMax, Math.max(hardMin, parseNumber(box.value)));
        const clamped = v !== state[cfg.name];
        state[cfg.name] = v;
        box.value = formatNumber(v, cfg.decimals);
        syncField(cfg.name);
        if (v !== f.focusValue) countTweak();
        if (clamped) render();
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') box.blur();
      });
      syncField(el.dataset.field);
    });
  }

  function setRadio(group, attr, value) {
    $$(`[data-${attr}]`, group).forEach((b) => {
      const on = b.dataset[attr] === value;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    });
  }

  function applyMode(mode) {
    if (mode === state.mode) return;
    const plan = calculate(state);
    if (plan.feasible) {
      if (mode === 'target') state.targetCustomers = Math.max(1, Math.round(plan.customers));
      else state.budget = Math.max(1000, Math.round(plan.spend / 500) * 500);
    }
    state.mode = mode;
    setRadio($('.mode-toggle'), 'mode', mode);
    $$('[data-mode-only]').forEach((el) => {
      el.hidden = el.dataset.modeOnly !== mode;
    });
    $('#fl-budget-name').textContent = mode === 'target' ? 'Budget needed' : 'Budget';
    syncField('budget');
    syncField('targetCustomers');
    countTweak();
    render();
  }

  function applyPlatform(platform) {
    state.platform = platform;
    setRadio($('#inputs'), 'platform', platform);
    $('[data-show="split"]').hidden = platform !== 'split';
  }

  function applyFeeType(type) {
    state.feeType = type;
    const cfg = FEE_CONFIG[type];
    const el = fields.get('feeValue').el;
    Object.assign(el.dataset, { min: cfg.min, max: cfg.max, step: cfg.step, unit: cfg.unit, decimals: cfg.decimals, scale: cfg.scale });
    $('[data-fee-pre]').hidden = type !== 'flat';
    $('[data-fee-post]').hidden = type !== 'pct';
    $('#fee-hint').textContent = cfg.hint;
    setRadio($('.fee-head'), 'fee', type);
    state.feeValue = Math.min(state.feeValue, cfg.max);
    syncField('feeValue');
  }

  function applyPreset(preset) {
    activePreset = preset ? preset.id : null;
    const src = preset || DEFAULT_INPUTS;
    GUESS_KEYS.forEach((k) => {
      state[k] = src[k];
    });
    state.budget = src.budget;
    state.targetCustomers = src.targetCustomers;
    applyPlatform(src.platform);
    if (!preset) {
      state.googleShare = DEFAULT_INPUTS.googleShare;
      state.gstOn = true;
      $('#gst-toggle').checked = true;
      state.feeValue = 0;
      applyFeeType('pct');
    }
    fields.forEach((_, name) => syncField(name));
    $$('.preset').forEach((b) => b.classList.toggle('is-on', b.dataset.preset === activePreset));
    countTweak();
    render();
  }

  function buildPresets() {
    const row = $('#preset-row');
    PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset';
      b.dataset.preset = p.id;
      const name = document.createElement('span');
      name.className = 'preset-name';
      name.textContent = p.name;
      const note = document.createElement('span');
      note.className = 'preset-note';
      note.textContent = p.note;
      const tag = document.createElement('span');
      tag.className = 'preset-tag';
      tag.textContent = 'Example, not a benchmark';
      b.append(name, note, tag);
      b.addEventListener('click', () => applyPreset(p));
      row.appendChild(b);
    });
  }

  function buildRamp() {
    const body = $('#ramp-body');
    state.ramp.forEach((pct, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>Month ${idx + 1}</td><td><input class="ramp-pct" type="text" inputmode="decimal" aria-label="Month ${idx + 1} results percent" value="${pct}" />%</td><td data-c="cash"></td><td data-c="customers"></td><td data-c="revenue"></td><td data-c="profit"></td><td data-c="cumulative"></td>`;
      const input = $('input', tr);
      input.addEventListener('input', () => {
        const v = parseNumber(input.value);
        if (input.value.trim() === '' || v > 300) return;
        state.ramp[idx] = v;
        render();
      });
      input.addEventListener('blur', () => {
        input.value = formatNumber(state.ramp[idx], 1);
        countTweak();
      });
      body.appendChild(tr);
    });
  }

  function renderRamp(plan) {
    const rows = rampTable(plan, state.ramp);
    $$('#ramp-body tr').forEach((tr, idx) => {
      const r = rows[idx];
      const set = (key, text, cls) => {
        const td = $(`[data-c="${key}"]`, tr);
        td.textContent = text;
        td.className = cls || '';
      };
      set('cash', formatINR(r.cashOut));
      set('customers', formatNumber(r.customers, 1));
      set('revenue', formatINR(r.revenue));
      set('profit', formatINR(r.profit), r.profit < 0 ? 'neg' : 'pos');
      set('cumulative', formatINR(r.cumulative), r.cumulative < 0 ? 'neg' : 'pos');
    });
  }

  function renderWhatIfs(plan) {
    const strip = $('#whatif-strip');
    const target = state.mode === 'target';
    strip.innerHTML = whatIfs(state)
      .map(({ title, plan: p }) => {
        const delta = p.profit - plan.profit;
        const main = target ? `${formatINR(p.spend)}` : `${formatNumber(p.customers, 1)} customers`;
        const sub = target ? `budget needed for ${formatNumber(state.targetCustomers)} customers` : `revenue ${formatINR(p.revenue)}`;
        return `<div class="card whatif"><span class="whatif-title">${title}</span><span class="whatif-main">${main}</span><span class="whatif-sub">${sub}</span><span class="whatif-sub">Profit ${formatINR(p.profit)}</span><span class="whatif-delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${formatINR(delta)} vs your plan</span></div>`;
      })
      .join('');
  }

  function renderGame(plan) {
    const tier = plan.profit >= 0 ? roasTier(plan.roas) : 0;
    const slot = $('#badge-slot');
    if (tier !== shownTier) {
      slot.innerHTML = '';
      if (tier > 0) {
        const badge = document.createElement('span');
        badge.className = `badge badge-${tier}`;
        badge.textContent = BADGE_TEXT[tier];
        slot.appendChild(badge);
        if (tier > shownTier) {
          fx.slam(badge);
          fx.confetti($('#confetti'));
        } else {
          badge.style.rotate = '-3deg';
        }
      }
      for (let t = 1; t <= tier; t += 1) {
        if (!earned.has(t)) {
          earned.add(t);
          const stamp = $(`[data-stamp="${t}"]`);
          stamp.classList.add('is-earned');
          fx.slam(stamp, 0, t % 2 ? 3 : -4);
        }
      }
      shownTier = tier;
    }

    const warning = $('#warning');
    const advice = fixAdvice(plan);
    warning.hidden = !advice;
    if (advice) {
      const options = [`get clicks under ${formatINR(advice.cpc, 2)}`];
      if (advice.clickToLead <= 100) options.push(`lift click-to-lead to ${formatNumber(advice.clickToLead, 1)}%`);
      if (advice.leadToCustomer <= 100) options.push(`lift lead-to-customer to ${formatNumber(advice.leadToCustomer, 1)}%`);
      options.push(`raise order value to ${formatINR(advice.orderValue)}`);
      $('#warning-body').textContent = `Your clicks cost ${formatINR(state.cpc, 2)}, but this plan only breaks even below ${formatINR(advice.cpc, 2)}. Fix any one: ${options.join(', or ')}.`;
      if (!wasLoss) fx.wiggle(warning);
    }
    wasLoss = Boolean(advice);
  }

  function renderBanner() {
    const banner = $('#example-banner');
    const isExample = activePreset !== null || GUESS_KEYS.every((k) => state[k] === DEFAULT_INPUTS[k]);
    banner.textContent = isExample ? 'Example numbers, replace them with your own' : 'Your own numbers. Nice work.';
    banner.classList.toggle('is-custom', !isExample);
  }

  function render() {
    const plan = calculate(state);
    renderBanner();
    if (!plan.feasible) return;

    fx.tick(out('budget'), plan.spend, (v) => formatINR(v));
    fx.tick(out('clicks'), plan.clicks, (v) => formatNumber(v));
    fx.tick(out('leads'), plan.leads, fmtCount);
    fx.tick(out('customers'), plan.customers, fmtCount);
    fx.tick(out('revenue'), plan.revenue, (v) => formatINR(v));
    fx.tick(out('roas'), plan.roas, (v) => `${formatNumber(v, 2)}×`);
    fx.tick(out('cpl'), plan.costPerLead, fmtMoney);
    fx.tick(out('cac'), plan.cac, fmtMoney);
    fx.tick(out('profit'), plan.profit, (v) => formatINR(v));
    fx.tick(out('daily'), plan.daily, (v) => formatINR(v));
    out('becpc').textContent = formatINR(plan.breakEvenCpc, 2);
    $('#profit-card').classList.toggle('is-loss', plan.profit < 0);

    out('spend').textContent = formatINR(plan.spend);
    out('gst').textContent = formatINR(plan.gst);
    out('fee').textContent = formatINR(plan.fee);
    out('total').textContent = formatINR(plan.totalCash);

    const splitLine = $('#split-line');
    splitLine.hidden = state.platform !== 'split';
    if (state.platform === 'split') {
      splitLine.textContent = `Google gets ${formatINR(plan.googleSpend)} (${formatINR(plan.googleSpend / 30.4)}/day), Meta gets ${formatINR(plan.metaSpend)} (${formatINR(plan.metaSpend / 30.4)}/day), before GST.`;
      $('#split-aside').textContent = `(Meta ${100 - state.googleShare}%)`;
    }

    renderWhatIfs(plan);
    renderRamp(plan);
    renderGame(plan);
    fx.dropCoins(svg, plan.spend);
    fx.fillJar(svg, plan.roas);
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-on');
    fx.slam(t, 0, -3);
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('is-on'), 2200);
  }

  async function copySummary() {
    const text = summaryText(calculate(state), state.ramp);
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied! Paste it anywhere.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? 'Copied! Paste it anywhere.' : 'Could not copy. Try again.');
    }
  }

  function downloadCSV() {
    const csv = buildCSV(calculate(state), state.ramp);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ads-budget-plan.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('CSV downloaded.');
  }

  function bindControls() {
    $$('.mode-key').forEach((b) => b.addEventListener('click', () => applyMode(b.dataset.mode)));
    $$('[data-platform]').forEach((b) =>
      b.addEventListener('click', () => {
        applyPlatform(b.dataset.platform);
        countTweak();
        render();
      }),
    );
    $$('[data-fee]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.fee === state.feeType) return;
        state.feeValue = 0;
        applyFeeType(b.dataset.fee);
        countTweak();
        render();
      }),
    );
    $('#gst-toggle').addEventListener('change', (e) => setValue('gstOn', e.target.checked));
    const tipBtn = $('.tip-btn');
    tipBtn.addEventListener('click', () => {
      const tip = $('#gst-tip');
      tip.hidden = !tip.hidden;
      tipBtn.setAttribute('aria-expanded', String(!tip.hidden));
      if (!tip.hidden) fx.slam(tip, 0, 0);
    });
    $('#reset-btn').addEventListener('click', () => applyPreset(null));
    $('#copy-btn').addEventListener('click', copySummary);
    $('#csv-btn').addEventListener('click', downloadCSV);
  }

  buildPresets();
  buildRamp();
  bindFields();
  bindControls();
  render();
  tweaks = 0;
  $('#tweak-counter').textContent = 'Tweaks: 0';
}
