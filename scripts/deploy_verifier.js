import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  const artifactPath = path.resolve('artifacts/contracts/Verifier.sol/Groth16Verifier.json');

  if (!fs.existsSync(artifactPath)) {
    throw new Error('Verifier artifact not found. Run `npx hardhat compile` first.');
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
  const signer = await provider.getSigner();

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  console.log('Verifier deployed to:', await contract.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
