# Verity — ZK Credential Demo

Verity is a local demonstration of a zero-knowledge credential proof. It uses a sample credential signed by a bundled demo issuer key to prove an age-eligibility condition without publishing the age, state code, income, or nonce in the proof's public signals.

> **Demo only:** This project does not verify real-world identity or accept credentials from a government, school, employer, or other external issuer. The bundled issuer key and local trusted-setup parameters are for experimentation only; do not use them for real credentials or production deployments.

## What the demo verifies

The circuit in `circuits/credential.circom`:

1. Checks an EdDSA Poseidon signature over the sample credential claims.
2. Checks whether the signed age is at least 18.
3. Publishes the eligibility result plus the issuer public key and signature values needed for verification.

Age, state code, income, and nonce are private circuit inputs. Editing a claim in the browser without a matching issuer signature makes the witness invalid. The UI's wallet selector is a demo control; it does not connect to a wallet.

## Run locally

Requirements: Node.js/npm and Python 3 (for the static frontend server).

From the project root:

```
npm ci
npm run full-demo
npm test
python -m http.server 8765 --bind 127.0.0.1
```

The first build generates local demo parameters with a contribution in each setup phase. This can take several minutes. Each full build generates a new proving key and matching contract. The test compares public signals with the signed sample and verifies the proof on an in-memory Hardhat chain.

Keep the server terminal open, then visit <http://127.0.0.1:8765/frontend/>.

`full-demo` builds the circuit, prepares or reuses the local Powers of Tau file, creates the Groth16 proving and verification keys, generates the sample signed input, generates and checks a witness, creates and verifies a proof, and compiles the Solidity verifier. The proof verification step should report `OK`.

On Windows, `powershell -ExecutionPolicy Bypass -File .\run_demo.ps1` runs the same full pipeline after dependencies have been installed.

## Individual commands

| Command | Purpose |
| --- | --- |
| `npm run build:circuit` | Compile the circuit into `out/`. |
| `npm run setup:ptau` | Create and prepare local Powers of Tau parameters if no prepared file exists. |
| `npm run setup` | Generate the Groth16 proving key and verification key. |
| `npm run generate:input` | Create the bundled demo issuer's signed sample credential at `out/input.json`. |
| `npm run prove` | Calculate and check the witness, then create `out/proof.json` and `out/public.json`. Requires the circuit, keys, and input to exist. |
| `npm run verify` | Verify the generated proof off-chain with snarkJS. |
| `npm run prepare:verifier` | Generate `contracts/Verifier.sol` from the verification key. |
| `npm run compile:verifier` | Compile the Solidity verifier with Hardhat. |

The browser uses snarkJS from the local npm installation. The frontend loads the generated WASM, proving key, verification key, and sample input from `out/`. Run the static server from the project root so these files are reachable.

## Optional local-chain deployment

The full demo compiles the verifier but does **not** deploy it or submit proofs on-chain. To deploy to a local Hardhat node, start the node in one terminal:

```
.\node_modules\.bin\hardhat.cmd node
```

Then, in another terminal, run:

```
npm run deploy:verifier
```

This deploys the generated verifier to the local chain at `http://127.0.0.1:8545`. The browser demo currently verifies proofs off-chain; it does not call the deployed contract.

## Project layout

- `circuits/` — Circom circuit source.
- `contracts/` — generated Solidity verifier.
- `frontend/` — local browser demo.
- `scripts/` — circuit compilation, setup, sample input, proof, and deployment scripts.
- `out/` — generated circuit, key, witness, proof, and public-signal files.
- `out/previous-build/` — older circuit outputs retained from the project root.
- `artifacts/` and `cache/` — generated Hardhat compiler outputs.

## Real credential integration

To support real credentials, the project needs the issuer's credential format, public verification method (such as a public key or JWKS endpoint), claim schema, and any expiry or revocation rules. The issuer's signing secret must remain with the issuer and must never be placed in the frontend or repository. The current custom EdDSA Poseidon circuit is not automatically compatible with standard W3C Verifiable Credentials, SD-JWT VC, or signed JWT credentials.
