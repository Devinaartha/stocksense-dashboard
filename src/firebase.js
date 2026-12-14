import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue, set, push } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyD41xCgsLBLE6t0Qx0lSTAd2gTyGixTxoE",
  authDomain: "stocksense-kitchen.firebaseapp.com",
  databaseURL: "https://stocksense-kitchen-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "stocksense-kitchen",
  storageBucket: "stocksense-kitchen.firebasestorage.app",
  messagingSenderId: "907681048283",
  appId: "1:907681048283:web:3e7e4d361ed7ab4f5ccefe",
  measurementId: "G-NFFXJ8N3D6"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export { ref, onValue, set, push };