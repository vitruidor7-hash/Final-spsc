// --- Firebase SDK Imports ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// --- Firebase Configuration ---
const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBBldcELdbWroTVAoy5L1kw0_urUFfxMSc",
    authDomain: "finances-c7df4.firebaseapp.com",
    projectId: "finances-c7df4",
    storageBucket: "finances-c7df4.firebasestorage.app",
    messagingSenderId: "47587476297",
    appId: "1:47587476297:web:1077b1533e072b13801098",
    measurementId: "G-FEKN3WMBFS"
};

export const APP_ID = FIREBASE_CONFIG.appId;
export const SHARED_DOCUMENT_ID = "Budget_Global_Shared_Master"; 

// --- Initialize Firebase ---
// We check for global overrides (from the Canvas environment) or use the default config
const configToUse = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : FIREBASE_CONFIG;
const appIdToUse = typeof __app_id !== 'undefined' ? __app_id : APP_ID;

export const app = initializeApp(configToUse);
export const db = getFirestore(app);

// --- Export SDK Functions ---
export { doc, getDoc, setDoc };