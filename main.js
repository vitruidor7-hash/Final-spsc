import { db, doc, getDoc, setDoc, APP_ID, SHARED_DOCUMENT_ID } from './firebase-config.js';
import { budgets, currentMonth, setCurrentMonth, setBudgets, createId, createNewMonth } from './state.js';
import * as UI from './ui.js';

// --- Globals ---
let saveTimeout = null;
const userId = SHARED_DOCUMENT_ID; 

// --- Initialization ---
// 1. Fire up the UI immediately (Don't wait for data)
document.addEventListener('DOMContentLoaded', () => {
    // Set initial date immediately so the UI isn't blank
    const now = new Date();
    const initMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    setCurrentMonth(initMonth);

    const monthInput = document.getElementById('month');
    if(monthInput) monthInput.value = initMonth;

    // Make buttons/tabs clickable immediately
    attachListeners();
    
    // Start data loading in the background
    initializeFirebase();
});

async function initializeFirebase() {
    const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
    
    // Safety check
    if (!firebaseConfig.apiKey && !db) {
        console.error("Firebase config missing");
        UI.showErrorToast("Config missing");
        return;
    }

    await initAppData();
}

async function initAppData() {
    UI.setLoading(true);
    
    // Load data
    await loadBudgetsFromFirestore();
    
    // Ensure structure exists for the current month
    createNewMonth(currentMonth);
    
    // Render the data
    UI.render(budgets[currentMonth]);
    UI.updateImportMonthOptions(budgets, currentMonth);
    
    UI.setLoading(false);
}

// --- Persistence ---
async function loadBudgetsFromFirestore() {
    if (!userId) return;
    
    const appIdToUse = typeof __app_id !== 'undefined' ? __app_id : APP_ID;
    const docRef = doc(db, `artifacts/${appIdToUse}/users/${userId}/budgets/allData`);
    
    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            setBudgets(docSnap.data() || {});
        } else {
            setBudgets({});
        }
    } catch (error) {
        console.error("Error loading:", error);
        UI.showErrorToast('Failed to load data. Check console.');
    }
}

async function saveBudgetsToFirestore() {
    if (!userId) return;
    const appIdToUse = typeof __app_id !== 'undefined' ? __app_id : APP_ID;
    const docRef = doc(db, `artifacts/${appIdToUse}/users/${userId}/budgets/allData`);
    try {
        await setDoc(docRef, budgets);
    } catch (error) {
        console.error("Error saving:", error);
        UI.showErrorToast('Failed to save changes!');
    }
}

function triggerDebouncedSave() {
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
        saveBudgetsToFirestore();
        UI.showSaveIndicator();
    }, 1000);
}

// --- Event Handlers (State-Driven) ---

function handleInput(target) {
    const section = target.closest('div.credit-card-section') || target.closest('tr');
    if (!section) return;

    const id = section.dataset.id;
    const type = section.dataset.type;
    const field = target.dataset.field;

    // Handle standard rows
    if (type && budgets[currentMonth][type]) {
        const item = budgets[currentMonth][type].find(i => i.id === id);
        if (item && field) {
            item[field] = target.value;
            triggerDebouncedSave();
            UI.updateTotalsDisplay(); 
        }
    } 
    // Handle Credit Card header fields
    else if (section.classList.contains('credit-card-section')) {
        const cardId = section.dataset.id;
        const card = budgets[currentMonth].creditCards.find(c => c.id === cardId);
        
        // Purchase Row
        const purchaseRow = target.closest('tr');
        if (purchaseRow && card) {
            const purchaseId = purchaseRow.dataset.id;
            const purchase = card.purchases.find(p => p.id === purchaseId);
            if (purchase && field) {
                purchase[field] = target.value;
                // Update derived fields
                if (field === 'totalAmount' || field === 'installmentsTotal') {
                    const monthlyInput = purchaseRow.querySelector('input[readonly]');
                    const m = (parseInt(purchase.installmentsTotal) > 0) 
                        ? (parseFloat(purchase.totalAmount) / parseInt(purchase.installmentsTotal)).toFixed(2) 
                        : '0.00';
                    monthlyInput.value = m;
                    
                    const totalBill = card.purchases.reduce((sum, p) => sum + ((parseFloat(p.totalAmount) || 0) / (parseInt(p.installmentsTotal) || 1)), 0);
                    section.querySelector('.credit-card-total-input').value = '$' + totalBill.toFixed(2);
                }
            }
        } 
        // Card Name
        else if (card && field === 'name') {
            card.name = target.value;
        }
        triggerDebouncedSave();
        UI.updateTotalsDisplay();
    }
}

function handleCheckbox(target) {
    const isChecked = target.checked;
    const section = target.closest('tr') || target.closest('.credit-card-section');
    if (!section) return;

    if (target.classList.contains('action-toggle-status')) {
        const type = section.dataset.type;
        const item = budgets[currentMonth][type].find(i => i.id === section.dataset.id);
        if (item) {
            if (type === 'plannedIncome') item.received = isChecked;
            if (type === 'plannedBills') item.paid = isChecked;
            UI.render(budgets[currentMonth]); 
        }
    } 
    else if (target.classList.contains('action-toggle-card-paid')) {
        const cardId = section.dataset.id;
        const card = budgets[currentMonth].creditCards.find(c => c.id === cardId);
        if (card) {
            card.billPaidThisMonth = isChecked;
            UI.render(budgets[currentMonth]);
        }
    }
    else if (target.dataset.field === 'finished') {
        const cardId = section.closest('.credit-card-section').dataset.id;
        const purchaseId = section.dataset.id;
        const card = budgets[currentMonth].creditCards.find(c => c.id === cardId);
        const purchase = card.purchases.find(p => p.id === purchaseId);
        if (purchase) {
            purchase.finished = isChecked;
            triggerDebouncedSave();
        }
    }
    triggerDebouncedSave();
    UI.updateTotalsDisplay();
}

function handleAdd(action, dataset) {
    const b = budgets[currentMonth];
    
    if (action === 'add-planned-income') {
        b.plannedIncome.push({ id: createId('inc'), description: '', amount: '', received: false });
    } else if (action === 'add-planned-bill') {
        b.plannedBills.push({ id: createId('bill'), description: '', amount: '', dueDate: '', category: 'fixed', paid: false });
    } else if (action === 'add-card') {
        b.creditCards.push({ id: createId('cc'), name: '', billPaidThisMonth: false, purchases: [] });
    } else if (action === 'add-purchase') {
        const card = b.creditCards.find(c => c.id === dataset.cardId);
        if (card) card.purchases.push({ id: createId('pur'), description: '', totalAmount: '', installmentsCurrent: 1, installmentsTotal: 12, finished: false });
    } else if (action === 'add-row') {
        const targetType = dataset.target === 'incomeBody' ? 'income' : 
                           dataset.target === 'fixedBody' ? 'fixed' :
                           dataset.target === 'semiFixedBody' ? 'semFixed' : 'extra';
        b[targetType].push({ id: createId('man'), description: '', amount: '' });
    } else if (action === 'add-loan') {
        b.loans.push({ id: createId('loan'), name: '', amountLeft: '', monthlyPayment: '' });
    }

    UI.render(b);
    triggerDebouncedSave();
}

function handleDelete(target) {
    const section = target.closest('tr') || target.closest('.credit-card-section');
    if (!section) return;
    
    if (!confirm("Delete this item?")) return;

    const b = budgets[currentMonth];
    const id = section.dataset.id;

    if (target.classList.contains('action-delete-card')) {
        b.creditCards = b.creditCards.filter(c => c.id !== id);
    } else if (target.classList.contains('action-delete-purchase')) {
        const cardSection = target.closest('.credit-card-section');
        const card = b.creditCards.find(c => c.id === cardSection.dataset.id);
        if (card) card.purchases = card.purchases.filter(p => p.id !== id);
    } else {
        const type = section.dataset.type; 
        if (type && b[type]) {
            b[type] = b[type].filter(i => i.id !== id);
        }
    }
    
    UI.render(b);
    triggerDebouncedSave();
}

// --- Listeners ---
function attachListeners() {
    const container = document.querySelector('.container');
    if (!container) return; // Guard clause

    container.addEventListener('click', (e) => {
        const target = e.target;
        
        // Tabs
        if (target.matches('.tab-link')) {
            document.querySelectorAll(".tab-content").forEach(tc => tc.style.display = "none");
            document.querySelectorAll(".tab-link").forEach(tl => tl.classList.remove("active"));
            
            const tabContent = document.getElementById(target.dataset.tab);
            if(tabContent) tabContent.style.display = "block";
            target.classList.add("active");
            return;
        }
        if (target.matches('.sub-tab-link')) {
             const parent = target.closest('.section');
             parent.querySelectorAll('.sub-tab-content').forEach(c => c.style.display = 'none');
             parent.querySelectorAll('.sub-tab-link').forEach(l => l.classList.remove('active'));
             parent.querySelector('#' + target.dataset.tab).style.display = 'block';
             target.classList.add('active');
             return;
        }

        // Add Actions
        if (target.matches('[data-action]')) {
            if (target.dataset.action === 'import') {
                const srcMonth = document.getElementById('importMonth').value;
                if(srcMonth && budgets[srcMonth]) {
                    const type = target.dataset.type;
                    budgets[currentMonth][type] = JSON.parse(JSON.stringify(budgets[srcMonth][type]));
                    UI.render(budgets[currentMonth]);
                    triggerDebouncedSave();
                }
            } else {
                handleAdd(target.dataset.action, target.dataset);
            }
            return;
        }

        // Delete Actions
        if (target.classList.contains('delete')) {
            handleDelete(target);
            return;
        }
        
        // Loan Increase logic
        if (target.classList.contains('action-increase-loan')) {
             const tr = target.closest('tr');
             const loan = budgets[currentMonth].loans.find(l => l.id === tr.dataset.id);
             const input = tr.querySelector('.loan-increase-input');
             if (loan && input.value) {
                 loan.amountLeft = ((parseFloat(loan.amountLeft) || 0) + (parseFloat(input.value) || 0));
                 UI.render(budgets[currentMonth]);
                 triggerDebouncedSave();
             }
        }
    });

    // Inputs
    container.addEventListener('input', (e) => {
        if (e.target.matches('input[type="text"], input[type="number"], input[type="date"], select')) {
            handleInput(e.target);
        }
    });

    // Changes
    container.addEventListener('change', (e) => {
        if (e.target.id === 'month') {
            setCurrentMonth(e.target.value);
            createNewMonth(currentMonth);
            UI.render(budgets[currentMonth]);
            UI.updateImportMonthOptions(budgets, currentMonth);
            return;
        }
        if (e.target.type === 'checkbox') {
            handleCheckbox(e.target);
        }
    });
}