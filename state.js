// --- State Variables ---
export let budgets = {};
export let currentMonth = '';

// --- State Setters ---
export function setBudgets(newBudgets) {
    budgets = newBudgets;
}

export function setCurrentMonth(newMonth) {
    currentMonth = newMonth;
}

// --- Data Factory Helpers ---
// Generates unique IDs and default structures
export function createId(prefix = 'item') {
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function createNewMonth(month) {
    if (!budgets[month]) {
        budgets[month] = {
            plannedIncome: [],
            plannedBills: [],
            creditCards: [],
            income: [],
            fixed: [],
            semFixed: [],
            extra: [],
            loans: []
        };
    }
    // Ensure all arrays exist (for legacy data safety)
    const b = budgets[month];
    ['plannedIncome', 'plannedBills', 'creditCards', 'income', 'fixed', 'semFixed', 'extra', 'loans'].forEach(key => {
        if (!b[key]) b[key] = [];
    });
    return b;
}

// --- Calculation Logic ---
// Purely data-driven calculation. No DOM access.
export function calculate() {
    const data = budgets[currentMonth];
    if (!data) return { totalIncome: 0, totalExpenses: 0, balance: 0 };

    // Helpers
    const sum = (arr) => (arr || []).reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0);
    
    // 1. Income
    let totalIncome = sum(data.income); // Manual Income
    totalIncome += (data.plannedIncome || []).reduce((acc, item) => {
        return item.received ? acc + (parseFloat(item.amount) || 0) : acc;
    }, 0);

    // 2. Fixed Expenses
    let totalFixed = sum(data.fixed); // Manual Fixed
    totalFixed += (data.plannedBills || []).reduce((acc, item) => {
        return (item.paid && item.category === 'fixed' && item.source !== 'credit-card') 
            ? acc + (parseFloat(item.amount) || 0) : acc;
    }, 0);

    // 3. Semi-Fixed Expenses
    let totalSemiFixed = sum(data.semFixed); // Manual Semi-Fixed
    totalSemiFixed += (data.plannedBills || []).reduce((acc, item) => {
        return (item.paid && item.category === 'semifixed' && item.source !== 'credit-card') 
            ? acc + (parseFloat(item.amount) || 0) : acc;
    }, 0);
    
    // Credit Cards (treated as semi-fixed when paid)
    (data.creditCards || []).forEach(card => {
        if (card.billPaidThisMonth) {
            const cardTotal = (card.purchases || []).reduce((s, p) => {
                const amount = (parseFloat(p.totalAmount) || 0);
                const installments = parseInt(p.installmentsTotal) || 1;
                return s + (amount / installments);
            }, 0);
            totalSemiFixed += cardTotal;
        }
    });

    // 4. Extra Expenses
    let totalExtra = sum(data.extra); // Manual Extra
    totalExtra += (data.plannedBills || []).reduce((acc, item) => {
        return (item.paid && item.category === 'extra' && item.source !== 'credit-card') 
            ? acc + (parseFloat(item.amount) || 0) : acc;
    }, 0);

    const totalExpenses = totalFixed + totalSemiFixed + totalExtra;
    const balance = totalIncome - totalExpenses;

    return {
        totalIncome,
        totalFixed,
        totalSemiFixed,
        totalExtra,
        totalExpenses,
        balance
    };
}