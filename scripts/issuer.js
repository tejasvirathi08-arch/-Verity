import { randomBytes } from 'node:crypto';
import { buildEddsa, buildPoseidon } from 'circomlibjs';

export const randomId = () => BigInt('0x' + randomBytes(16).toString('hex')).toString();
export async function issuer(key) {
  const ed = await buildEddsa();
  const hash = await buildPoseidon();
  const field = x => ed.babyJub.F.toObject(x).toString();
  const [issuerPubKeyX, issuerPubKeyY] = ed.prv2pub(key).map(field);
  const pub = {issuerPubKeyX, issuerPubKeyY};
  function sign({age, income, stateCode, student, employed, holder, expiry}) {
    const claims = {age, income, stateCode, student, employed, holder, serial: randomId(), expiry, salt: randomId()};
    const sig = ed.signPoseidon(key, hash(Object.values(claims).map(BigInt)));
    return {...pub, ...claims, R8x:field(sig.R8[0]), R8y:field(sig.R8[1]), S:String(sig.S)};
  }
  return {pub, sign};
}
