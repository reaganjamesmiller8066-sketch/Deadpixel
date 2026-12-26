import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, reload } from 'firebase/auth';
export function initFirebase(config) {
  const app=initializeApp(config),auth=getAuth(app);
  if(config.measurementId){
    import('firebase/analytics').then(async({isSupported,getAnalytics})=>{
      if(await isSupported())getAnalytics(app);
    }).catch(()=>{});
  }
  return {
    ready:()=>new Promise(resolve=>{const off=onAuthStateChanged(auth,()=>{off();resolve();});}),
    token:()=>auth.currentUser?.getIdToken()||null,
    register:async(email,password)=>{const user=auth.currentUser?.email===email?auth.currentUser:(await createUserWithEmailAndPassword(auth,email,password)).user;await sendEmailVerification(user);},
    login:(email,password)=>signInWithEmailAndPassword(auth,email,password),
    reset:email=>sendPasswordResetEmail(auth,email),
    resend:()=>sendEmailVerification(auth.currentUser),
    refresh:async()=>{if(auth.currentUser){await reload(auth.currentUser);await auth.currentUser.getIdToken(true);}},
    logout:()=>signOut(auth)
  };
}
