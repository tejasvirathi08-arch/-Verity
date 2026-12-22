import { createHmac } from 'node:crypto';
import { getAddress } from 'ethers';

export const authUrl='https://knlllfffcfwjtglzpztg.supabase.co';

// Only a server-validated Supabase identity may select account data.
// The circuit requires a 160-bit holder ID. This is not a spendable wallet.
export async function accountFor(jwt,key,storage) {
  if(!key || !jwt || jwt.length>8192) return null;
  const res=await fetch(authUrl+'/auth/v1/user',{
    headers:{apikey:key,authorization:'Bearer '+jwt},
    redirect:'error',signal:AbortSignal.timeout(8000)
  });
  if(!res.ok) return null;
  const user=await res.json();
  if(!user.id || user.is_anonymous || !(user.email_confirmed_at || user.phone_confirmed_at)) return null;
  const digest=createHmac('sha256',storage).update('verity/account/'+user.id).digest('hex');
  return getAddress('0x'+digest.slice(0,40));
}
