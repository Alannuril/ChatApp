// firebase/config.ts
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, collection } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCisvAfa4ibfPhZ1CKE_ZkPZRCOrIS1U74",
  authDomain: "chatapp-af0f0.firebaseapp.com",
  projectId: "chatapp-af0f0",
  // NOTE: corrected storageBucket to typical format
  storageBucket: "chatapp-af0f0.appspot.com",
  messagingSenderId: "398085321650",
  appId: "1:398085321650:web:c06a2df3ddec245ce72aab",
  measurementId: "G-TG65MKEY58"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const messagesRef = collection(db, "messages");
