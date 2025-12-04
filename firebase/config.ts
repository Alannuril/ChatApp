// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, collection } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCisvAfa4ibfPhZ1CKE_ZkPZRCOrIS1U74",
  authDomain: "chatapp-af0f0.firebaseapp.com",
  projectId: "chatapp-af0f0",
  storageBucket: "chatapp-af0f0.firebasestorage.app",
  messagingSenderId: "398085321650",
  appId: "1:398085321650:web:c06a2df3ddec245ce72aab",
  measurementId: "G-TG65MKEY58"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export auth - getAuth() secara otomatis akan menggunakan AsyncStorage di React Native
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const messagesRef = collection(db, 'messages');