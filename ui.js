import { calculate } from './state.js';

// --- Global UI Helpers ---
export function setLoading(isLoading) {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = isLoading ? 'flex' : 'none';
}

export function showErrorToast(message) {
    const toast = document.getElementById('errorToast');
    if (!toast) return;
    toast.textContent = message || 'An error occurred';
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

export function showSaveIndicator() {
    const indicator = document.getElementById('saveIndicator');
    if (indicator) {
        indicator.style.display = 'inline-block';
        setTimeout(() => { indicator.style.display = 'none'; }, 2000);
    }
}

export function updateImportMonthOptions(budgets, currentMonth) {
    const select = document.getElementById('importMonth');
    if (!select) return;
    select.innerHTML = '<option value="">Select month to import from</option>';
    Object.keys(budgets).sort().reverse().forEach(month => {
        if (month !== currentMonth) {
            const option = document.createElement('option');
            option.value = month;
            option.textContent = month;
            select.appendChild(option);
        }
    });
}

// --- Main Render Function ---
// Rebuilds the entire view based on the provided state data
export function render(monthData) {
    if (!monthData) {
        clearAllTables();
        return;
    }

    // 1. Plan Tab
    renderPlannedIncome(monthData.plannedIncome);
    renderPlannedBills(monthData.plannedBills, monthData.creditCards); // Pass credit cards to calc derived bills
    renderCreditCards(monthData.creditCards);

    // 2. Expenses Tab (Derived + Manual)
    renderIncomeTable(monthData.plannedIncome, monthData.income);
    renderFixedTable(monthData.plannedBills, monthData.fixed);
    renderSemiFixedTable(monthData.plannedBills, monthData.creditCards, monthData.semFixed);
    renderExtraTable(monthData.plannedBills, monthData.extra);
    renderLoans(monthData.loans);

    // 3. Totals
    updateTotalsDisplay();
}

// --- Sub-Renderers ---

function clearAllTables() {
    ['plannedIncomeBody', 'plannedBillsBody', 'creditCardContainer', 'incomeBody', 'fixedBody', 'semiFixedBody', 'extraBody', 'loansBody'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '';
    });
}

function renderPlannedIncome(items = []) {
    const tbody = document.getElementById('plannedIncomeBody');
    tbody.innerHTML = '';
    items.forEach(item => {
        const tr = document.createElement('tr');
        tr.dataset.id = item.id;
        tr.dataset.type = 'plannedIncome';
        if (item.received) tr.classList.add('paid');

        tr.innerHTML = `
            <td><input type="text" data-field="description" value="${item.description || ''}" placeholder="Source"></td>
            <td><input type="number" step="0.01" data-field="amount" value="${item.amount || ''}" placeholder="0.00"></td>
            <td><input type="checkbox" data-field="received" class="action-toggle-status" ${item.received ? 'checked' : ''}></td>
            <td><button class="delete action-delete">Delete</button></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderPlannedBills(bills = [], creditCards = []) {
    const tbody = document.getElementById('plannedBillsBody');
    tbody.innerHTML = '';

    // 1. Regular Planned Bills
    bills.forEach(item => {
        // Skip credit card auto-generated bills in the main list if stored in DB,
        // BUT for state-driven, we usually store everything or derive everything.
        // Assuming 'plannedBills' contains user entries. 
        if (item.source === 'credit-card') return; // We derive these below

        const tr = document.createElement('tr');
        tr.dataset.id = item.id;
        tr.dataset.type = 'plannedBills';
        if (item.paid) tr.classList.add('paid');

        tr.innerHTML = `
            <td><input type="text" data-field="description" value="${item.description || ''}" placeholder="Bill Name"></td>
            <td><input type="number" step="0.01" data-field="amount" class="bill-amount" value="${item.amount || ''}" placeholder="0.00"></td>
            <td><input type="date" data-field="dueDate" value="${item.dueDate || ''}"></td>
            <td>
                <select data-field="category">
                    <option value="fixed" ${item.category === 'fixed' ? 'selected' : ''}>Fixed</option>
                    <option value="semifixed" ${item.category === 'semifixed' ? 'selected' : ''}>Semi-Fixed</option>
                    <option value="extra" ${item.category === 'extra' ? 'selected' : ''}>Extra</option>
                </select>
            </td>
            <td><input type="checkbox" data-field="paid" class="action-toggle-status" ${item.paid ? 'checked' : ''}></td>
            <td><button class="delete action-delete">Delete</button></td>
        `;
        tbody.appendChild(tr);
    });

    // 2. Derived Credit Card Bills (Read-Only in Plan)
    creditCards.forEach(card => {
        const totalBill = (card.purchases || []).reduce((sum, p) => sum + ((parseFloat(p.totalAmount) || 0) / (parseInt(p.installmentsTotal) || 1)), 0);
        if (totalBill > 0) {
            const tr = document.createElement('tr');
            tr.dataset.id = card.id; // Use card ID
            tr.dataset.isDerived = "true";
            if (card.billPaidThisMonth) tr.classList.add('paid');
            
            tr.innerHTML = `
                <td><input type="text" value="${card.name} Bill" readonly></td>
                <td><input type="number" value="${totalBill.toFixed(2)}" readonly></td>
                <td><input type="date" readonly></td>
                <td><select disabled><option selected>Semi-Fixed</option></select></td>
                <td><input type="checkbox" disabled ${card.billPaidThisMonth ? 'checked' : ''}></td>
                <td><span style="font-size:0.8em; color:gray;">(Auto)</span></td>
            `;
            tbody.appendChild(tr);
        }
    });
}

function renderCreditCards(cards = []) {
    const container = document.getElementById('creditCardContainer');
    container.innerHTML = '';
    cards.forEach(card => {
        const totalBill = (card.purchases || []).reduce((sum, p) => sum + ((parseFloat(p.totalAmount) || 0) / (parseInt(p.installmentsTotal) || 1)), 0);
        
        const section = document.createElement('div');
        section.className = 'credit-card-section';
        section.dataset.id = card.id;

        section.innerHTML = `
            <div class="credit-card-header">
                <input type="text" class="credit-card-name" data-field="name" value="${card.name || ''}" placeholder="Card Name">
                <div class="credit-card-header-controls">
                    <div class="credit-card-total-display">
                        <label>Monthly Bill:</label>
                        <input type="text" class="credit-card-total-input" value="$${totalBill.toFixed(2)}" readonly>
                    </div>
                    <div class="card-paid-control">
                        <label>Paid</label>
                        <input type="checkbox" class="action-toggle-card-paid" ${card.billPaidThisMonth ? 'checked' : ''}>
                    </div>
                    <button class="delete action-delete-card">Delete Card</button>
                </div>
            </div>
            <table>
                <thead>
                    <tr><th>Description</th><th style="width: 130px;">Total</th><th style="width: 150px;">Installments</th><th style="width: 130px;">Monthly</th><th style="width: 180px;">Finished</th><th style="width: 100px;">Action</th></tr>
                </thead>
                <tbody class="credit-card-purchases-body">
                    ${(card.purchases || []).map(p => {
                        const monthly = (parseInt(p.installmentsTotal) > 0) ? (parseFloat(p.totalAmount) / parseInt(p.installmentsTotal)).toFixed(2) : '0.00';
                        const isFinished = p.installmentsCurrent >= p.installmentsTotal;
                        return `
                        <tr data-id="${p.id}" data-type="purchase">
                            <td><input type="text" data-field="description" value="${p.description || ''}"></td>
                            <td><input type="number" step="0.01" data-field="totalAmount" value="${p.totalAmount || ''}"></td>
                            <td>
                                <div class="installments-input">
                                    <input type="number" data-field="installmentsCurrent" value="${p.installmentsCurrent || ''}">
                                    <span>/</span>
                                    <input type="number" data-field="installmentsTotal" value="${p.installmentsTotal || ''}">
                                </div>
                            </td>
                            <td><input type="number" value="${monthly}" readonly></td>
                            <td>${isFinished ? `<label>Finished <input type="checkbox" data-field="finished" ${p.finished ? 'checked' : ''}></label>` : 'N/A'}</td>
                            <td><button class="delete action-delete-purchase">Delete</button></td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
            <button data-action="add-purchase" data-card-id="${card.id}">+ Add Purchase</button>
        `;
        container.appendChild(section);
    });
}

// --- Expenses Tab Renderers (Manual + Derived) ---

function createManualRow(item, type) {
    return `
        <tr data-id="${item.id}" data-type="${type}">
            <td><input type="text" data-field="description" value="${item.description || ''}" placeholder="Description"></td>
            <td><input type="number" step="0.01" data-field="amount" value="${item.amount || ''}" placeholder="0.00"></td>
            <td><button class="delete action-delete">Delete</button></td>
        </tr>
    `;
}

function createDerivedRow(description, amount, sourceId) {
    return `
        <tr data-derived-from="${sourceId}" class="derived-row">
            <td><input type="text" value="${description}" readonly class="read-only-input"></td>
            <td><input type="number" value="${parseFloat(amount).toFixed(2)}" readonly class="read-only-input"></td>
            <td><span class="status-badge">Planned</span></td>
        </tr>
    `;
}

function renderIncomeTable(planned = [], manual = []) {
    const tbody = document.getElementById('incomeBody');
    tbody.innerHTML = '';
    // 1. Derived from Plan
    planned.forEach(item => {
        if (item.received) tbody.insertAdjacentHTML('beforeend', createDerivedRow(item.description, item.amount, item.id));
    });
    // 2. Manual
    manual.forEach(item => tbody.insertAdjacentHTML('beforeend', createManualRow(item, 'income')));
}

function renderFixedTable(bills = [], manual = []) {
    const tbody = document.getElementById('fixedBody');
    tbody.innerHTML = '';
    bills.forEach(item => {
        if (item.paid && item.category === 'fixed' && item.source !== 'credit-card') {
            tbody.insertAdjacentHTML('beforeend', createDerivedRow(item.description, item.amount, item.id));
        }
    });
    manual.forEach(item => tbody.insertAdjacentHTML('beforeend', createManualRow(item, 'fixed')));
}

function renderSemiFixedTable(bills = [], cards = [], manual = []) {
    const tbody = document.getElementById('semiFixedBody');
    tbody.innerHTML = '';
    
    // Bills
    bills.forEach(item => {
        if (item.paid && item.category === 'semifixed' && item.source !== 'credit-card') {
            tbody.insertAdjacentHTML('beforeend', createDerivedRow(item.description, item.amount, item.id));
        }
    });
    
    // Credit Cards
    cards.forEach(card => {
        if (card.billPaidThisMonth) {
            const totalBill = (card.purchases || []).reduce((sum, p) => sum + ((parseFloat(p.totalAmount) || 0) / (parseInt(p.installmentsTotal) || 1)), 0);
            if(totalBill > 0) tbody.insertAdjacentHTML('beforeend', createDerivedRow(`${card.name} Bill`, totalBill, card.id));
        }
    });

    // Manual
    manual.forEach(item => tbody.insertAdjacentHTML('beforeend', createManualRow(item, 'semFixed')));
}

function renderExtraTable(bills = [], manual = []) {
    const tbody = document.getElementById('extraBody');
    tbody.innerHTML = '';
    bills.forEach(item => {
        if (item.paid && item.category === 'extra' && item.source !== 'credit-card') {
            tbody.insertAdjacentHTML('beforeend', createDerivedRow(item.description, item.amount, item.id));
        }
    });
    manual.forEach(item => tbody.insertAdjacentHTML('beforeend', createManualRow(item, 'extra')));
}

function renderLoans(loans = []) {
    const tbody = document.getElementById('loansBody');
    tbody.innerHTML = '';
    loans.forEach(loan => {
        const monthsLeft = (loan.monthlyPayment > 0 && loan.amountLeft) ? Math.ceil(loan.amountLeft / loan.monthlyPayment) : 0;
        const tr = document.createElement('tr');
        tr.dataset.id = loan.id;
        tr.dataset.type = 'loans';
        tr.innerHTML = `
            <td><input type="text" data-field="name" value="${loan.name || ''}" placeholder="Loan Name"></td>
            <td><input type="number" step="0.01" data-field="amountLeft" class="loan-left" value="${loan.amountLeft || ''}" placeholder="0.00"></td>
            <td><input type="number" step="0.01" data-field="monthlyPayment" value="${loan.monthlyPayment || ''}" placeholder="0.00"></td>
            <td><input type="number" value="${monthsLeft}" readonly></td>
            <td><div class="loan-increase-controls"><input type="number" step="0.01" class="loan-increase-input" placeholder="0.00"><button class="increase-btn action-increase-loan">Pay/Add</button></div></td>
            <td><button class="delete action-delete">Delete</button></td>
        `;
        tbody.appendChild(tr);
    });
}

// --- Updates (Non-Rendering) ---
export function updateTotalsDisplay() {
    const results = calculate();
    
    const set = (id, val) => { const el = document.getElementById(id); if(el) el.textContent = '$' + val.toFixed(2); };
    
    set('totalIncome', results.totalIncome);
    set('totalFixed', results.totalFixed);
    set('totalSemiFixed', results.totalSemiFixed);
    set('totalExtra', results.totalExtra);
    set('totalExpenses', results.totalExpenses);
    
    const elBal = document.getElementById('finalBalance');
    if (elBal) {
        elBal.textContent = '$' + results.balance.toFixed(2);
        elBal.className = 'balance-amount ' + (results.balance >= 0 ? 'positive' : 'negative');
    }

    // Extract
    const grid = document.getElementById('extractGrid');
    if (grid) {
        grid.innerHTML = '';
        const items = [
            { title: 'Total Income', val: results.totalIncome, color: '#2ecc71' },
            { title: 'Fixed Expenses', val: results.totalFixed, color: '#e74c3c' },
            { title: 'Semi-Fixed', val: results.totalSemiFixed, color: '#e67e22' },
            { title: 'Extra Expenses', val: results.totalExtra, color: '#f39c12' },
            { title: 'Total Expenses', val: results.totalExpenses, color: '#c0392b' },
            { title: 'Balance', val: results.balance, color: results.balance >= 0 ? '#27ae60' : '#e74c3c' }
        ];
        items.forEach(i => {
            grid.insertAdjacentHTML('beforeend', `
                <div class="extract-item" style="border-left-color: ${i.color}">
                    <h4>${i.title}</h4><div class="amount">$${i.val.toFixed(2)}</div>
                </div>
            `);
        });
    }
}