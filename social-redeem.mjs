import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth, signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
// Firebase public web-app settings, not signing credentials.
const app = initializeApp({
 apiKey:'AIzaSyA3m3yVAGDsG_O-joG2TXAVn8akJJA_Q1s',
 authDomain:'modern-account-2026.firebaseapp.com',
 projectId:'modern-account-2026',
 appId:'1:533377628318:web:eef8c36ca949d54e85e38f'
});
const auth=getAuth(app);
const provider=document.getElementById('social-token')?.dataset.provider==='naver'?'naver':'kakao';
function back(status) { location.replace('/?login=1&provider='+provider+'&social='+status); }
try {
 const el=document.getElementById('social-token');
 const token=el.content.textContent.trim(); el.remove();
 await auth.authStateReady();
 if(auth.currentUser) back('signed-in');
 else {
   await signInWithCustomToken(auth,token);
   back('ok');
 }
} catch(error) {
 const status = {
  'auth/invalid-custom-token':'firebase-invalid',
  'auth/custom-token-mismatch':'firebase-project',
  'auth/operation-not-allowed':'firebase-disabled',
  'auth/network-request-failed':'firebase-network',
  'auth/user-disabled':'firebase-account'
 }[error?.code] || 'firebase-client';
 back(status);
}
