import { describe, expect, it } from 'vitest';
import { ensureTemplatesForMonth } from '../../services/localRepo';
import { AppState } from '../../types';

describe('ensureTemplatesForMonth', () => {
  it('auto-creates active recurring expenses once per month and does not re-add deleted ones', () => {
    const state: AppState = {
      settings: {
        siteName: 'Test Sitesi',
        bankName: '',
        iban: '',
        accountHolder: '',
        defaultDuesAmount: 1500,
        dueDayOfMonth: 15,
        openingCashBalance: 0,
        siteShareUrl: '',
      },
      apartments: [],
      periods: [{ monthKey: '2026-12', duesAmount: 1500 }],
      payments: [],
      pendingReceipts: [],
      expenseTemplates: [
        {
          id: 'tpl-1',
          title: 'Ortak Elektrik',
          category: 'elektrik',
          defaultAmount: 2000,
          dueDayOfMonth: 18,
          isActive: true,
        },
        {
          id: 'tpl-2',
          title: 'Temizlik',
          category: 'temizlik',
          defaultAmount: 3000,
          dueDayOfMonth: 28,
          isActive: true,
        },
      ],
      expenses: [],
      extraCharges: [],
    };

    const changedFirst = ensureTemplatesForMonth(state, '2027-01');
    expect(changedFirst).toBe(true);
    expect(state.expenses.filter((e) => e.monthKey === '2027-01')).toHaveLength(2);
    expect(state.periods.find((p) => p.monthKey === '2027-01')?.templatesApplied).toBe(true);

    // Yönetici bir gideri sildiğinde tekrar aynı aya eklenmemeli
    state.expenses = state.expenses.filter((e) => e.title !== 'Temizlik');
    const changedSecond = ensureTemplatesForMonth(state, '2027-01');
    expect(changedSecond).toBe(false);
    expect(state.expenses.filter((e) => e.monthKey === '2027-01')).toHaveLength(1);
  });
});
