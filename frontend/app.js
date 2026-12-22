const $ = id => document.getElementById(id);
const all = selector => document.querySelectorAll(selector);
const policies = [
  ['Age 18 or above','आयु 18 या अधिक'],
  ['Annual income below ₹250,000','वार्षिक आय ₹250,000 से कम'],
  ['Residence in state 12','राज्य 12 में निवास'],
  ['Student status','विद्यार्थी स्थिति'],
  ['Employment status','रोज़गार स्थिति'],
  ['Scholarship','छात्रवृत्ति']
];
let hindi = localStorage.lang === 'hi';
let authClient, accountId, token, profile, provider, pending, receipt, running=false;
const tr=(en,hi)=>hindi?hi:en;
const policyName=n=>policies[n][Number(hindi)];
const verdict=ok=>ok?tr('Eligible','पात्र'):tr('Not eligible','अपात्र');
const date=n=>new Date(1000*n).toLocaleString(hindi?'hi-IN':'en-IN');
function notify(text,error=false) {
  $('notice').className=error?'error':'';
  $('notice').textContent=text;
}
function task(fn) {
  return async event=>{
    event?.preventDefault();
    if(running) return;
    running=true;
    document.body.classList.add('busy');
    all('button').forEach(b=>b.disabled=true);
    try {await fn(event);}
    catch(e){if($('authDialog').open) $('authFeedback').textContent=e.shortMessage||e.message; else {notify(e.shortMessage || e.message,true);$('notice').scrollIntoView({block:'nearest'});}}
    finally {
      running=false;
      $('demo').firstElementChild.textContent=tr('Try the demo','डेमो आज़माएँ');
      document.body.classList.remove('busy');
      all('button').forEach(b=>b.disabled=false);
    }
  };
}
async function api(path,data={}) {
  let bearer=token;
  if(accountId){
    const {data:{session}}=await authClient.auth.getSession();
    if(session?.user.id!==accountId) throw Error('Please sign in again.');
    bearer=session.access_token;
  }
  const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',
    Authorization:'Bearer '+(bearer||'')},body:JSON.stringify(data)});
  const reply=await r.json();
  if(!r.ok) throw Error(reply.error);
  return reply;
}
function add(parent,tag,text,cls='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  parent.append(el);
  return el;
}
function tab(id) {
  if(!profile) id='';
  else if(window.scrollY>100) window.scrollTo(0,0);
  all('section.grid').forEach(s=>s.hidden=s.id!==id);
  all('[data-tab]').forEach(b=>{ b.classList.toggle('selected',b.dataset.tab===id); b.setAttribute('aria-pressed',String(b.dataset.tab===id)); });
}
all('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
tab('holder');
function rule(){
  $('rule').textContent=$('policy').value==='5'?tr(
    'Ages 18–25, annual income below ₹250,000, state 12 and student status.',
    'आयु 18–25, वार्षिक आय ₹250,000 से कम, राज्य 12 और विद्यार्थी होना आवश्यक।'):policyName($('policy').value);
}
function language(){
  document.documentElement.lang=hindi?'hi':'en';
  localStorage.lang=document.documentElement.lang;
  all('[data-hi]').forEach(el=>{
    el.dataset.en??=el.textContent;
    el.textContent=tr(el.dataset.en,el.dataset.hi);
  });
  for(const id of ['requestId','collect']) $(id).placeholder=tr('Paste the request code','अनुरोध कोड डालें');
  $('lang').textContent=tr('हिन्दी','English');
  const n=$('policy').value||'5';
  $('policy').replaceChildren(...policies.map((_,i)=>new Option(policyName(i),i)));
  $('policy').value=n;
  const chosen=$('choice').value||'5';
  $('choice').replaceChildren(...policies.map((_,i)=>new Option(policyName(i),i)));
  $('choice').value=chosen;
  criteria();
  rule();
  render();
}
$('theme').onclick=()=>localStorage.theme=document.documentElement.classList.toggle('dark')?'dark':'light';
document.documentElement.classList.toggle('dark',localStorage.theme==='dark');
$('lang').onclick=()=>{
  hindi=!hindi;
  language();
  if(profile){
    notify(accountId?tr('Signed in','साइन इन किया गया'):provider?tr('Wallet connected','वॉलेट जुड़ गया'):tr('Your temporary wallet lasts until you reload.','रीलोड करने पर अस्थायी वॉलेट हट जाएगा।'));
    if(receipt){
      const summary=policyName(receipt.policy)+' · '+verdict(receipt.eligible);
      $('result').textContent=summary;
      if(!$('seeHistory').hidden) $('demoResult').textContent=tr('Proof verified','प्रमाण सत्यापित')+' · '+summary;
    }
  }
};
$('policy').onchange=rule;
function render(){
  const mine=profile?.cards.filter(c=>c.wallet===profile.wallet)||[];
  const active=mine.filter(c=>!c.revoked && c.expiry>Date.now()/1000);
  const selected=$('serial').value;
  $('serial').replaceChildren(...active.map(c=>new Option('#'+c.serial.slice(-10),c.serial)));
  if(active.some(c=>c.serial===selected)) $('serial').value=selected;
  $('unlock').hidden=$('code').hidden=!!profile&&!profile.local;
  $('issue').hidden=!profile?.issuer;
  $('unlockBox').hidden=!!profile?.issuer||!!profile?.sampleMode;
  $('sampleBox').hidden=!profile?.sampleMode||active.length>0;
  $('sampleNotice').hidden=!profile?.sampleMode;
  if(profile) {
    $('authDialog').close();
    $('connect').textContent=accountId?tr('Sign out','साइन आउट'):tr('Disconnect','डिस्कनेक्ट');
    $('identity').hidden=false;
    $('identity').textContent=(accountId?tr('Verity account','Verity खाता'):provider?tr('Connected wallet','वॉलेट'):tr('Temporary wallet','अस्थायी वॉलेट'))+'  ·  '+profile.wallet.slice(0,6)+'…'+profile.wallet.slice(-4);
    $('identity').title=profile.wallet;
    $('landing').hidden=true;
    document.querySelector('nav').hidden=false;
    document.querySelector('[data-tab=guide]').hidden=!profile.sampleMode;
    document.querySelector('[data-tab=issuer]').hidden=profile.sampleMode;
    $('advanced').hidden=!provider;
  }
  for(const [id,rows] of [['cards',mine],['registry',profile?.issuer?profile.cards:[]]]){
    const box=$(id);
    box.replaceChildren();
    if(!rows.length && (id!=='cards'||!profile?.sampleMode)) add(box,'p',tr('No credentials yet.','अभी कोई प्रमाणपत्र नहीं।'));
    for(const c of rows){
      const row=add(box,'div','','row');
      add(row,'strong','#'+c.serial.slice(-10));
      add(row,'span',c.revoked?tr('Revoked','रद्द'):c.expiry<=Date.now()/1000?tr('Expired','समाप्त'):tr('Active','सक्रिय'));
      if(id==='registry') add(row,'p',c.wallet);
      add(row,'p',tr('Expires ','समाप्ति ')+date(c.expiry));
      if(id==='registry'&&!c.revoked){
        for(const action of ['renew','revoke']){
          const label=action==='renew'?tr('Renew 30 days','30 दिन नवीनीकरण'):tr('Revoke','रद्द करें');
          add(row,'button',label,'soft').onclick=task(async()=>{
            if(!confirm(label+' #'+c.serial.slice(-10)+'?')) return;
            await api(action,{serial:c.serial,days:30});
            await refresh();
            notify(tr('Registry updated','रजिस्ट्री अपडेट हुई'));
          });
        }
      }
    }
  }
  const history=profile?.history||[];
  $('stats').textContent=history.length+tr(' recent checks · ',' हाल की जाँच · ')+history.filter(r=>r.eligible).length+tr(' eligible',' पात्र');
  $('history').replaceChildren();
  for(const item of history){
    const row=add($('history'),'div','','row');
    add(row,'strong',policyName(item.policy));
    add(row,'span',verdict(item.eligible));
    add(row,'p',date(item.stamp));
  }
}
language();
async function refresh(){profile=await api('status');render();}
all('.refresh').forEach(b=>b.onclick=task(refresh));
setInterval(()=>{if((token||accountId)&&!running&&!document.hidden) refresh().catch(e=>notify(e.message,true));},20000);
async function connect(demo){
  if(accountId){
    const {error}=await authClient.auth.signOut({scope:'local'});
    if(error) throw error;
    location.replace(location.pathname);
    return;
  }
  if(token){
    try{await api('logout');}finally{location.reload();}
    return;
  }
  if(demo) $('demo').firstElementChild.textContent=tr('Starting…','शुरू हो रहा है…');
  if(!demo && !window.ethereum) throw Error('Install MetaMask or use the temporary demo wallet');
  if(demo) provider=null;
  if(!demo) provider=new ethers.BrowserProvider(window.ethereum);
  const signer=demo?ethers.Wallet.createRandom():await provider.getSigner();
  const address=await signer.getAddress();
  const {message}=await api('nonce',{address});
  const signature=await signer.signMessage(message);
  token=(await api('login',{message,signature})).token;
  if(!demo) window.ethereum.on('accountsChanged',()=>location.reload());
  await refresh();
  tab(profile.sampleMode?'guide':'holder');
  window.scrollTo(0,0);
  if(profile.sampleMode){notify(demo?tr('Your temporary wallet lasts until you reload. Try any check below.','रीलोड करने पर अस्थायी वॉलेट हट जाएगा। नीचे जाँच चुनें।'):tr('Choose a check to try with sample data.','नमूने की जाँच चुनें।'));return;}
  notify(demo?tr('Temporary wallet. Reloading loses access. Open Issuer to create a credential.','अस्थायी वॉलेट। रीफ़्रेश करने पर पहुँच समाप्त होगी।'):tr('Wallet connected','वॉलेट जुड़ गया'));
}
$('connect').onclick=task(()=>connect(false));
$('walletLogin').onclick=task(()=>connect(false));
$('demo').onclick=task(()=>connect(true));
$('sample').onclick=task(async()=>{
  await api('sample');
  await refresh();
  notify(tr('Sample ready. Open Verify to create a request or paste a code here.','नमूना तैयार है। सत्यापनकर्ता से कोड लें।'));
});
$('unlock').onclick=task(async()=>{
  await api('unlock',{code:$('code').value.trim()});
  $('code').value='';
  await refresh();
  notify(tr('Issuer tools unlocked','जारीकर्ता उपकरण उपलब्ध हैं'));
});
$('mine').onclick=()=>{$('recipient').value=profile.wallet;};
$('issue').onsubmit=task(async()=>{
  const values={wallet:$('recipient').value.trim(),student:+$('student').checked,employed:+$('employed').checked};
  for(const name of ['age','income','stateCode','days']) values[name]=$(name).valueAsNumber;
  await api('issue',values);
  await refresh();
  notify(tr('Credential issued. Create a request under Verifier.','प्रमाणपत्र जारी हुआ। सत्यापनकर्ता में अनुरोध बनाएँ।'));
});
async function qr(box,id){
  box.replaceChildren();
  const img=add(box,'img','');
  img.alt='Verity QR';
  img.src=(await api('qr',{id})).url;
  add(box,'code',id);
  add(box,'button',tr('Copy code','कोड कॉपी करें'),'soft').onclick=task(async()=>{
    await navigator.clipboard.writeText(id);
    notify(tr('Copied','कॉपी हुआ'));
  });
}
function resetReview(){
  pending=null;
  $('reviewBox').hidden=true;
  $('shared').replaceChildren();
}
$('serial').onchange=resetReview;
$('requestId').oninput=resetReview;
$('request').onclick=task(async()=>{
  $('demoResult').textContent='';
  $('seeHistory').hidden=true;
  const {id}=await api('request',{policy:Number($('policy').value)});
  resetReview();
  $('collect').value=$('requestId').value=id;
  $('result').textContent='';
  await qr($('invite'),id);
  add($('invite'),'button',tr('Continue in my wallet','मेरे वॉलेट में जाएँ'),'soft').onclick=()=>tab('holder');
  notify(tr('Share the code with the holder or continue in My wallet.','कोड साझा करें या धारक टैब खोलें।'));
});
all('[data-target]').forEach(input=>input.onchange=task(async()=>{
  const image=await createImageBitmap(input.files[0]);
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  const scale=Math.min(1,1500/Math.max(image.width,image.height));
  canvas.width=image.width*scale;
  canvas.height=image.height*scale;
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  const result=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
  if(!result||!/^\d{1,39}$/.test(result.data)) throw Error('No Verity code found');
  if(input.dataset.target==='requestId') resetReview();
  $(input.dataset.target).value=result.data;
  input.value='';
  notify(tr('Code scanned','कोड स्कैन हुआ'));
}));
$('review').onclick=task(async()=>{
  resetReview();
  const {requester,...input}=await api('input',{serial:$('serial').value,id:$('requestId').value.trim()});
  pending=input;
  $('details').textContent=policyName(input.policy)+' · '+requester;
  $('reviewBox').hidden=false;
  $('reviewBox').scrollIntoView({block:'nearest'});
  notify(tr('Review the requirement and requesting wallet.','शर्त और अनुरोधकर्ता का पता जाँचें।'));
});
$('present').onclick=task(async()=>{
  const input=pending;
  if(!input) throw Error('Review the request first');
  notify(tr('Generating proof in this browser…','इस ब्राउज़र में प्रमाण बन रहा है…'));
  const proof=await snarkjs.groth16.fullProve(input,'/credential.wasm','/credential.zkey');
  const {eligible}=await api('present',{id:input.challenge,...proof});
  resetReview();
  notify(verdict(eligible)+tr(' · Proof submitted',' · प्रमाण भेजा गया'));
  await qr($('shared'),input.challenge);
  if($('collect').value===input.challenge) add($('shared'),'button',tr('Continue to verification','सत्यापन करें')).onclick=()=>tab('verifier');
});
$('verify').onclick=task(async()=>{
  receipt=null;
  $('result').textContent='';
  receipt=await api('verify',{id:$('collect').value.trim()});
  $('result').textContent=policyName(receipt.policy)+' · '+verdict(receipt.eligible);
  $('invite').replaceChildren();
  await refresh();
  notify(tr('Proof verified. Request consumed.','प्रमाण सत्यापित। अनुरोध उपयोग हो गया।'));
});
async function network(){
  if(!token||!provider) throw Error('Connect MetaMask to use this feature');
  const {chainId}=await provider.getNetwork();
  if(![31337n,11155111n].includes(chainId)) throw Error('Choose Hardhat or Sepolia');
  const artifact=await (await fetch('/contract.json')).json();
  return {artifact,signer:await provider.getSigner()};
}
$('deploy').onclick=task(async()=>{
  const {artifact,signer}=await network();
  const deployed=await new ethers.ContractFactory(artifact.abi,artifact.bytecode,signer).deploy();
  $('tx').textContent=deployed.deploymentTransaction().hash;
  notify('Waiting for deployment…');
  await deployed.waitForDeployment();
  $('contract').value=await deployed.getAddress();
  notify('Verifier deployed');
});
$('chain').onclick=task(async()=>{
  if(!receipt) throw Error('Collect a proof first');
  const {artifact,signer}=await network();
  const addr=ethers.getAddress($('contract').value.trim());
  if(await provider.getCode(addr)!==artifact.deployedBytecode) throw Error('Contract differs from this build');
  const data=await snarkjs.groth16.exportSolidityCallData(receipt.proof,receipt.signals);
  const valid=await new ethers.Contract(addr,artifact.abi,signer).verifyProof(...JSON.parse('['+data+']'));
  notify(valid?'EVM proof valid · '+verdict(receipt.eligible):'EVM proof invalid',!valid);
});

async function hostedMode(){
  const response=await fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(!response.ok) throw Error('Account settings unavailable');
  const {standalone,authUrl,publishableKey}=await response.json();
  if(!standalone&&publishableKey) return initAccounts(authUrl,publishableKey);
  if(!standalone) return walletOnly();
  if(!standalone) return;
  $('landing').hidden=true;
  $('offline').hidden=false;
  for(const el of all('nav,section.grid,#connect,#identity,#notice')) el.hidden=true;
  $('tryProof').onclick=task(async()=>{
    $('offlineResult').textContent='Generating the proof...';
    $('proofDetails').hidden=true;
    try {
      const [sample,key]=await Promise.all(['/example.json','/verification_key.json'].map(async url=>(await fetch(url)).json()));
      const challenge=BigInt(ethers.hexlify(ethers.randomBytes(16))).toString();
      const {proof,publicSignals}=await snarkjs.groth16.fullProve({...sample,challenge,policy:5},'/credential.wasm','/credential.zkey');
      const valid=await snarkjs.groth16.verify(key,publicSignals,proof);
      $('offlineResult').textContent=valid?'Verified · '+verdict(publicSignals[0]==='1'):'Proof invalid';
      $('proofText').textContent=JSON.stringify({proof,publicSignals},null,2);
      $('proofDetails').hidden=false;
    } catch(e) { $('offlineResult').textContent='Proof generation failed. Reload and try again.'; }
  });
}
function walletOnly(){
  $('accountOptions').hidden=$('changeMode').hidden=true;
  $('signIn').onclick=()=>{ $('authTitle').textContent='Log in';$('authFeedback').textContent='Use a wallet or try the demo.';$('authDialog').showModal(); };
  $('register').onclick=()=>{ $('authTitle').textContent='Create account';$('authFeedback').textContent='Account registration is available on the hosted site. You can also try the demo.';$('authDialog').showModal(); };
}
$('closeAuth').onclick=()=>$('authDialog').close();
const initialized=hostedMode().catch(walletOnly);
for(const id of ['signIn','register']){
  const waitForSettings=async()=>{
    await initialized;
    if(!profile && $(id).onclick!==waitForSettings) $(id).click();
  };
  $(id).onclick=waitForSettings;
}

function criteria(){
  $('criteria').textContent=$('choice').value==='5'
    ? tr('Ages 18–25, annual income below ₹250,000, state 12 and student status.','आयु 18–25, सालाना आय ₹250,000 से कम, राज्य 12 और विद्यार्थी होना ज़रूरी है।')
    :policyName($('choice').value);
}
$('choice').onchange=()=>{
  criteria();
  $('demoResult').textContent='';
  $('seeHistory').hidden=true;
};
$('seeHistory').onclick=()=>{
  tab('verifier');
  $('history').scrollIntoView({block:'center'});
};
$('runDemo').onclick=task(async()=>{
  const policy=Number($('choice').value);
  const status=$('demoResult');
  $('seeHistory').hidden=true;
  $('choice').disabled=true;
  status.textContent=tr('Getting your sample…','नमूना मिल रहा है…');
  status.scrollIntoView({block:'nearest'});
  try {
    const {serial}=await api('sample');
    const {id}=await api('request',{policy});
    const {requester,...input}=await api('input',{serial,id});
    status.textContent=tr('Generating proof in your browser…','प्रमाण बन रहा है…');
    const proof=await snarkjs.groth16.fullProve(input,'/credential.wasm','/credential.zkey');
    status.textContent=tr('Verifying proof…','प्रमाण जाँचा जा रहा है…');
    await api('present',{id,...proof});
    receipt=await api('verify',{id});
    status.textContent=tr('Proof verified','प्रमाण सत्यापित')+' · '+policyName(policy)+' · '+verdict(receipt.eligible);
    $('seeHistory').hidden=false;
    $('result').textContent=policyName(policy)+' · '+verdict(receipt.eligible);
    await refresh();
  } catch(e) {
    if($('seeHistory').hidden) status.textContent=tr('Check failed. Please try again.','फिर से कोशिश करें।');
    throw e;
  } finally { $('choice').disabled=false; }
});

async function initAccounts(url,key){
  authClient=supabase.createClient(url,key,{auth:{flowType:'pkce',detectSessionInUrl:true}});
  const dialog=$('authDialog');
  let creating=false, phone=false, mobile='', providers={}, busy=false;
  const feedback=(text,error=false)=>{
    $('authFeedback').textContent=text;
    $('authFeedback').className=error?'error':'';
  };
  function showMethod(usePhone){
    $('alternatives').hidden=creating;
    phone=usePhone;
    mobile='';
    $('accountOtp').value='';
    $('authTitle').textContent=creating?tr('Create account','खाता बनाएँ'):tr('Log in','लॉग इन');
    $('changeMode').textContent=creating?tr('Already registered? Sign in','पहले से खाता है? साइन इन'):tr('New here? Create account','नए हैं? खाता बनाएँ');
    $('phoneMethod').setAttribute('aria-pressed',String(phone));
    $('emailMethod').setAttribute('aria-pressed',String(!phone));
    $('emailField').hidden=$('accountEmail').disabled=phone;
    $('phoneField').hidden=$('accountPhone').disabled=!phone;
    $('otpField').hidden=$('accountOtp').disabled=true;
    $('authSubmit').textContent=phone?tr('Send SMS code','कोड भेजें'):creating?tr('Send confirmation link','पुष्टि लिंक भेजें'):tr('Send sign-in link','साइन इन लिंक भेजें');
    $('authSubmit').hidden=phone&&!providers.phone;
    $('phoneField').hidden=phone?!providers.phone:true;
    $('googleAuth').classList.toggle('unavailable',!providers.google);
    $('googleAuth').textContent=providers.google?tr('Continue with Google','Google से जारी रखें'):tr('Google · Not available yet','Google · अभी उपलब्ध नहीं');
    feedback(phone&&!providers.phone?tr('SMS sign-in is not enabled yet. Please use email.','एसएमएस अभी उपलब्ध नहीं है। ईमेल चुनें।'):tr('Open the email link in this same browser.','ईमेल लिंक इसी ब्राउज़र में खोलें।'));
    if(phone&&providers.phone) feedback(tr('We will send a one-time verification code.','एक सत्यापन कोड भेजा जाएगा।'));
  }
  async function perform(fn){
    if(busy) return;
    busy=true;
    const controls=dialog.querySelectorAll('button,input');
    const previous=Array.from(controls,c=>c.disabled);
    controls.forEach(c=>c.disabled=true);
    feedback(tr('Please wait…','कृपया प्रतीक्षा करें…'));
    try { await fn(); }
    catch(e){
      feedback(e.status===429?'Too many requests. Wait before trying again.':
        e.code==='email_address_not_authorized'?'Public email delivery is not enabled yet. You can still try the demo.':
        e.message||'Sign-in failed. Please try again.',true);
    }finally{
      controls.forEach((c,i)=>c.disabled=previous[i]);
      if(mobile) $('accountOtp').disabled=false;
      busy=false;
    }
  }
  function open(create){
    if(busy)return;
    creating=create;
    showMethod(false);
    dialog.showModal();
    dialog.scrollTop=0;
    $('accountEmail').focus();
  }
  $('signIn').onclick=()=>open(false);
  $('register').onclick=()=>open(true);
  $('closeAuth').onclick=()=>dialog.close();
  $('changeMode').onclick=()=>{creating=!creating;showMethod(phone);};
  $('emailMethod').onclick=()=>showMethod(false);
  $('phoneMethod').onclick=()=>showMethod(true);
  $('googleAuth').onclick=()=>perform(async()=>{
    if(!providers.google) return feedback('Google sign-in is not enabled yet. Please use email.');
    const {error}=await authClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/'}});
    if(error)throw error;
  });
  $('authForm').onsubmit=event=>{
    event.preventDefault();
    perform(async()=>{
      if(mobile){
        const {error}=await authClient.auth.verifyOtp({phone:mobile,token:$('accountOtp').value.trim(),type:'sms'});
        if(error)throw error;
        location.replace('/');
        return;
      }
      const options={shouldCreateUser:creating};
      if(phone){
        const number=$('accountPhone').value.replace(/[\s()-]/g,'');
        if(!providers.phone||!/^\+[1-9]\d{7,14}$/.test(number))throw Error('Include the country code, for example +91.');
        const {error}=await authClient.auth.signInWithOtp({phone:number,options});
        if(error)throw error;
        mobile=number;
        $('phoneField').hidden=true;
        $('otpField').hidden=false;
        $('authSubmit').textContent=tr('Verify code','कोड जाँचें');
        feedback('Enter the code sent to your mobile. Select Mobile number again to start over.');
      }else{
        const {error}=await authClient.auth.signInWithOtp({email:$('accountEmail').value.trim(),
          options:{...options,emailRedirectTo:location.origin+'/'}});
        if(error)throw error;
        feedback(tr('Check your inbox and open the link in this browser.','अपना ईमेल देखें और लिंक इसी ब्राउज़र में खोलें।'));
      }
    });
  };
  const settings=fetch(url+'/auth/v1/settings',{headers:{apikey:key}})
    .then(r=>r.json()).then(data=>{providers=data.external||{};}).catch(()=>{});
  const {data:{session}}=await authClient.auth.getSession();
  authClient.auth.onAuthStateChange((event,next)=>{
    if(accountId&&(!next||next.user.id!==accountId))location.replace('/');
    if(!accountId&&next&&event==='SIGNED_IN'&&!profile&&!busy&&!session)location.replace('/');
  });
  if(session&&!token){
    accountId=session.user.id;
    try {
      await refresh();
      tab(profile.sampleMode?'guide':'holder');
      notify(tr('Signed in. Your credentials and history are saved to this account.','आपका खाता जुड़ गया है।'));
      return;
    }catch(e){
      accountId=null;
      notify(e.message,true);
    }
  }
  await settings;
  if(dialog.open&&!busy&&!mobile) showMethod(phone);

}
