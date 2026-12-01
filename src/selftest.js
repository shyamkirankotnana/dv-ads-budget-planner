import { calculate, budgetForCustomers, formatINR, dailyBudget } from './logic.js';

const base = { mode: 'budget', budget: 10000, cpc: 20, clickToLead: 8, leadToCustomer: 20, orderValue: 2000, repeat: 1, feeValue: 0 };
const near = (a, b) => Math.abs(a - b) < 1e-6;

export function runSelfTest() {
  const off = calculate({ ...base, gstOn: false });
  const on = calculate({ ...base, gstOn: true });
  const checks = [
    ['clicks 500', near(off.clicks, 500)],
    ['leads 40', near(off.leads, 40)],
    ['customers 8', near(off.customers, 8)],
    ['revenue 16000', near(off.revenue, 16000)],
    ['cost per lead 250', near(off.costPerLead, 250)],
    ['CAC 1250', near(off.cac, 1250)],
    ['ROAS 1.6', near(off.roas, 1.6)],
    ['break-even CPC 32', near(off.breakEvenCpc, 32)],
    ['GST 1800', near(on.gst, 1800)],
    ['total cash out 11800', near(on.totalCash, 11800)],
    ['profit with GST 4200', near(on.profit, 4200)],
    ['reverse: 8 customers needs 10000', near(budgetForCustomers({ ...base }, 8), 10000)],
    ['reverse mode plan spend 10000', near(calculate({ ...base, mode: 'target', targetCustomers: 8, gstOn: false }).spend, 10000)],
    ['formatINR(150000)', formatINR(150000) === '₹1,50,000'],
    ['formatINR(12500000)', formatINR(12500000) === '₹1,25,00,000'],
    ['daily budget 30400 -> 1000', near(dailyBudget(30400), 1000)],
  ];
  const failures = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const passed = checks.length - failures.length;
  const message = failures.length
    ? `SELFTEST FAIL ${passed}/${checks.length}: ${failures.join('; ')}`
    : `SELFTEST PASS ${passed}/${checks.length}`;
  return { passed, total: checks.length, failures, message };
}
