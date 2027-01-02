// Shared, private sign-in controls for both workspaces.
export function createLoginUI(getStore,root=document){
 const $=id=>root.getElementById(id),form=$('loginForm'),password=$('loginPassword'),check=$('showPassword'),button=$('loginSubmit');
 const resetPassword=()=>{password.value='';check.checked=false;password.type='password'};
 const status=(kind,text='')=>{
  const busy=kind==='busy',blocked=kind==='blocked';
  button.disabled=busy||blocked;
  button.textContent=busy?'Please wait…':'Sign in';
  form.setAttribute('aria-busy',String(busy));
  $('loginMessage').textContent=text;
  $('loginMessage').classList.toggle('login-error',kind==='error'||blocked);
  $('loginReload').hidden=kind!=='error'&&!blocked;
  $('loginSignOut').hidden=busy||blocked||!getStore()?.auth?.currentUser;
 };
 check.addEventListener('change',()=>{password.type=check.checked?'text':'password'});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(button.disabled)return;
  const store=getStore();
  if(!store){status('blocked','The app has not started. Reload the page and try again.');return}
  if(password.type==='text'){check.checked=false;password.type='password'}
  status('busy','Signing in to Firebase Authentication…');
  try{await store.login($('loginEmail').value,password.value)}
  catch(error){status(store.authBlocked?'blocked':'error',error.message)}
  finally{resetPassword()}
 });
 $('loginReload').addEventListener('click',()=>location.reload());
 status('busy','Connecting to Firebase…');
 return {status,resetPassword};
}
