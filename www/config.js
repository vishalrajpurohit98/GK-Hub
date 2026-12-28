// Firebase settings for GK Hub. The website and the Android app both read this file.
//
// Firebase console > Project settings > General > Your apps > Web app > "Config":
// copy the values into the quotes below. These values are not passwords; they only
// say which project to use. firestore.rules is what protects each person's data.
//
// While apiKey is empty, GK Hub works without sign-in and keeps data on the device.
window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
if (!window.FIREBASE_CONFIG.apiKey) window.FIREBASE_CONFIG = null;
