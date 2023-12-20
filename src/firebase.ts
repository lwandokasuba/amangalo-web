/* eslint-disable import/no-extraneous-dependencies */
// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: 'AIzaSyCK9lj2CDf6FsxAFqWqN--0elzDzGJkCsU',
  authDomain: 'amangalo-app.firebaseapp.com',
  projectId: 'amangalo-app',
  storageBucket: 'amangalo-app.appspot.com',
  messagingSenderId: '1084795051575',
  appId: '1:1084795051575:web:09e329d0999dcf661aa9b2',
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
