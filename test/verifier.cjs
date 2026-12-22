const assert = require('node:assert/strict');
const { ethers } = require('hardhat');
const { groth16 } = require('snarkjs');

describe('Verity scholarship', function () {
  it('verifies the signed sample on a local EVM', async function () {
    const input = require('../out/input.json');
    const proof = require('../out/proof.json');
    const signals = require('../out/public.json');
    assert.deepEqual(signals, [
      '1', signals[1], input.issuerPubKeyX, input.issuerPubKeyY, input.holder,
      input.serial, String(input.expiry), input.challenge, '5'
    ]);
    const data = await groth16.exportSolidityCallData(proof, signals);
    const verifier = await ethers.deployContract('Groth16Verifier');
    await verifier.waitForDeployment();
    assert.equal(await verifier.verifyProof(...JSON.parse('[' + data + ']')), true);
  });
});
