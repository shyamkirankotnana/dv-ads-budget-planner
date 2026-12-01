export const GST_RATE = 0.18;
export const DAYS_PER_MONTH = 30.4;
export const DEFAULT_RAMP = [70, 90, 100];

export const DEFAULT_INPUTS = {
  mode: 'budget',
  budget: 10000,
  targetCustomers: 8,
  platform: 'google',
  googleShare: 50,
  cpc: 20,
  clickToLead: 8,
  leadToCustomer: 20,
  orderValue: 2000,
  repeat: 1,
  gstOn: true,
  feeType: 'pct',
  feeValue: 0,
  ramp: DEFAULT_RAMP,
};

export const PRESETS = [
  { id: 'salon', name: 'Local salon', note: 'Repeat visits do the heavy lifting.', platform: 'meta', budget: 15000, targetCustomers: 20, cpc: 12, clickToLead: 10, leadToCustomer: 35, orderValue: 800, repeat: 4 },
  { id: 'clinic', name: 'Clinic', note: 'Search intent, pricier clicks.', platform: 'google', budget: 30000, targetCustomers: 25, cpc: 30, clickToLead: 8, leadToCustomer: 30, orderValue: 1500, repeat: 3 },
  { id: 'coaching', name: 'Coaching class', note: 'Few admissions, big fees.', platform: 'split', budget: 50000, targetCustomers: 10, cpc: 25, clickToLead: 6, leadToCustomer: 10, orderValue: 25000, repeat: 1 },
  { id: 'restaurant', name: 'Restaurant delivery', note: 'Cheap clicks, small orders.', platform: 'meta', budget: 20000, targetCustomers: 60, cpc: 8, clickToLead: 12, leadToCustomer: 40, orderValue: 450, repeat: 3 },
  { id: 'd2c', name: 'D2C product', note: 'A "lead" here is an add-to-cart.', platform: 'meta', budget: 60000, targetCustomers: 80, cpc: 15, clickToLead: 4, leadToCustomer: 30, orderValue: 1200, repeat: 1.5 },
];

function groupIndian(intDigits) {
  if (intDigits.length <= 3) return intDigits;
  const last3 = intDigits.slice(-3);
  const rest = intDigits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export function formatNumber(value, decimals = 0) {
  if (!Number.isFinite(value)) return '–';
  const sign = value < 0 ? '-' : '';
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, frac] = fixed.split('.');
  return sign + groupIndian(int) + (frac && Number(frac) !== 0 ? `.${frac}` : '');
}

export function formatINR(value, decimals = 0) {
  if (!Number.isFinite(value)) return '–';
  const body = formatNumber(Math.abs(value), decimals);
  return (value < 0 ? '-₹' : '₹') + body;
}

export function parseNumber(text) {
  const cleaned = String(text).replace(/[^0-9.]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function dailyBudget(monthly) {
  return monthly / DAYS_PER_MONTH;
}

function revenuePerClick(i) {
  return (i.clickToLead / 100) * (i.leadToCustomer / 100) * i.orderValue * i.repeat;
}

export function budgetForCustomers(i, customers) {
  const perClick = (i.clickToLead / 100) * (i.leadToCustomer / 100);
  if (perClick <= 0 || i.cpc <= 0) return Infinity;
  return (customers / perClick) * i.cpc;
}

export function calculate(raw) {
  const i = { ...DEFAULT_INPUTS, ...raw };
  const spend = i.mode === 'target' ? budgetForCustomers(i, i.targetCustomers) : i.budget;
  const feasible = Number.isFinite(spend) && spend > 0 && i.cpc > 0;
  if (!feasible) {
    return { inputs: i, feasible: false };
  }

  const clicks = spend / i.cpc;
  const leads = clicks * (i.clickToLead / 100);
  const customers = leads * (i.leadToCustomer / 100);
  const revenue = customers * i.orderValue * i.repeat;
  const gstRate = i.gstOn ? GST_RATE : 0;
  const gst = spend * gstRate;
  const feePct = i.feeType === 'pct' ? i.feeValue / 100 : 0;
  const feeFlat = i.feeType === 'flat' ? i.feeValue : 0;
  const fee = spend * feePct + feeFlat;
  const totalCash = spend + gst + fee;
  const profit = revenue - totalCash;
  const breakEvenCpc = (spend * revenuePerClick(i)) / (spend * (1 + gstRate + feePct) + feeFlat);

  const googleShare = i.platform === 'google' ? 100 : i.platform === 'meta' ? 0 : i.googleShare;

  return {
    inputs: i,
    feasible: true,
    spend,
    clicks,
    leads,
    customers,
    revenue,
    gst,
    fee,
    totalCash,
    profit,
    costPerLead: leads > 0 ? spend / leads : Infinity,
    cac: customers > 0 ? spend / customers : Infinity,
    roas: revenue / spend,
    breakEvenCpc,
    daily: dailyBudget(spend),
    googleSpend: spend * (googleShare / 100),
    metaSpend: spend * (1 - googleShare / 100),
  };
}

export function roasTier(roas) {
  if (roas >= 4) return 3;
  if (roas >= 2) return 2;
  if (roas >= 1) return 1;
  return 0;
}

export function whatIfs(inputs) {
  const scenarios = [
    { id: 'cpc', title: 'Clicks cost 25% more', change: { cpc: inputs.cpc * 1.25 } },
    { id: 'lead', title: 'Lead rate doubles', change: { clickToLead: Math.min(100, inputs.clickToLead * 2) } },
    { id: 'aov', title: 'Order value +20%', change: { orderValue: inputs.orderValue * 1.2 } },
  ];
  return scenarios.map((s) => ({ ...s, plan: calculate({ ...inputs, ...s.change }) }));
}

export function rampTable(plan, ramp = DEFAULT_RAMP) {
  let cumulative = 0;
  return ramp.map((pct, idx) => {
    const f = pct / 100;
    const customers = plan.customers * f;
    const revenue = plan.revenue * f;
    const profit = revenue - plan.totalCash;
    cumulative += profit;
    return {
      month: idx + 1,
      pct,
      cashOut: plan.totalCash,
      leads: plan.leads * f,
      customers,
      revenue,
      profit,
      cumulative,
    };
  });
}

export function fixAdvice(plan) {
  if (!plan.feasible || plan.profit >= 0) return null;
  const i = plan.inputs;
  const factor = i.cpc / plan.breakEvenCpc;
  return {
    cpc: plan.breakEvenCpc,
    clickToLead: i.clickToLead * factor,
    leadToCustomer: i.leadToCustomer * factor,
    orderValue: i.orderValue * factor,
  };
}

const PLATFORM_LABEL = { google: 'Google Search ads', meta: 'Meta ads (Facebook + Instagram)', split: 'Google + Meta split' };

export function summaryText(plan, ramp = DEFAULT_RAMP) {
  const i = plan.inputs;
  if (!plan.feasible) return 'Ads Budget Planner: the inputs do not produce a plan yet.';
  const lines = [
    'ADS BUDGET PLAN (₹) - Digital Veda Ads Budget Planner',
    `Platform: ${PLATFORM_LABEL[i.platform]}${i.platform === 'split' ? ` (Google ${i.googleShare}% / Meta ${100 - i.googleShare}%)` : ''}`,
    `My guesses: CPC ${formatINR(i.cpc, 2)}, click-to-lead ${formatNumber(i.clickToLead, 1)}%, lead-to-customer ${formatNumber(i.leadToCustomer, 1)}%, order value ${formatINR(i.orderValue)}, repeat purchases ${formatNumber(i.repeat, 1)}`,
    '',
    `Monthly ad spend (before GST): ${formatINR(plan.spend)}  |  Daily: ${formatINR(plan.daily)}`,
    `GST: ${formatINR(plan.gst)}  |  Fees: ${formatINR(plan.fee)}  |  Total cash out: ${formatINR(plan.totalCash)}`,
    `Clicks: ${formatNumber(plan.clicks)}  ->  Leads: ${formatNumber(plan.leads, 1)}  ->  Customers: ${formatNumber(plan.customers, 1)}  ->  Revenue: ${formatINR(plan.revenue)}`,
    `Cost per lead: ${formatINR(plan.costPerLead)}  |  Cost per customer: ${formatINR(plan.cac)}  |  ROAS: ${formatNumber(plan.roas, 2)}x`,
    `Profit after ads, GST and fees: ${formatINR(plan.profit)}`,
    `Break-even CPC: you make money as long as a click costs less than ${formatINR(plan.breakEvenCpc, 2)}`,
    '',
    '3-month ramp (assumption):',
    ...rampTable(plan, ramp).map((r) => `  Month ${r.month} (${r.pct}%): ${formatNumber(r.customers, 1)} customers, revenue ${formatINR(r.revenue)}, profit ${formatINR(r.profit)}`),
    '',
    'These are estimates from my own guesses, not a guarantee.',
  ];
  return lines.join('\n');
}

function csvCell(v) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCSV(plan, ramp = DEFAULT_RAMP) {
  const i = plan.inputs;
  const r2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : '');
  const rows = [
    ['Section', 'Item', 'Value'],
    ['Inputs', 'Mode', i.mode === 'target' ? 'Target customers' : 'Budget'],
    ['Inputs', 'Platform', PLATFORM_LABEL[i.platform]],
    ['Inputs', 'Google share %', i.platform === 'split' ? i.googleShare : i.platform === 'google' ? 100 : 0],
    ['Inputs', 'Cost per click (INR)', i.cpc],
    ['Inputs', 'Click-to-lead %', i.clickToLead],
    ['Inputs', 'Lead-to-customer %', i.leadToCustomer],
    ['Inputs', 'Order value (INR)', i.orderValue],
    ['Inputs', 'Repeat purchases', i.repeat],
    ['Inputs', 'GST on ad spend', i.gstOn ? '18%' : 'Off'],
    ['Inputs', 'Agency fee', i.feeType === 'pct' ? `${i.feeValue}%` : `INR ${i.feeValue}`],
  ];
  if (plan.feasible) {
    rows.push(
      ['Results', 'Ad spend before GST (INR)', r2(plan.spend)],
      ['Results', 'GST (INR)', r2(plan.gst)],
      ['Results', 'Fees (INR)', r2(plan.fee)],
      ['Results', 'Total cash out (INR)', r2(plan.totalCash)],
      ['Results', 'Daily budget (INR)', r2(plan.daily)],
      ['Results', 'Clicks', r2(plan.clicks)],
      ['Results', 'Leads', r2(plan.leads)],
      ['Results', 'Customers', r2(plan.customers)],
      ['Results', 'Revenue (INR)', r2(plan.revenue)],
      ['Results', 'Cost per lead (INR)', r2(plan.costPerLead)],
      ['Results', 'Cost per customer (INR)', r2(plan.cac)],
      ['Results', 'ROAS', r2(plan.roas)],
      ['Results', 'Profit (INR)', r2(plan.profit)],
      ['Results', 'Break-even CPC (INR)', r2(plan.breakEvenCpc)],
    );
    rampTable(plan, ramp).forEach((r) => {
      rows.push([`Ramp month ${r.month} (${r.pct}%)`, 'Customers', r2(r.customers)]);
      rows.push([`Ramp month ${r.month} (${r.pct}%)`, 'Revenue (INR)', r2(r.revenue)]);
      rows.push([`Ramp month ${r.month} (${r.pct}%)`, 'Profit (INR)', r2(r.profit)]);
    });
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
