# Verity · Credential studio

Verity lets an issuer sign fictional claims, a holder prove one eligibility rule in a browser and a verifier collect a one-time result. The local service uses Node.js, SQLite, EdDSA Poseidon and snarkJS Groth16. The generated Solidity contract can check the same proof on an EVM.

**Research demo. Use fictional data and test wallets only.** No external institution validates a claim. The operator can access the signed claims. A successful proof establishes the selected rule about those signed values.

## Try the live demo

Open [Verity](https://verity-credential-studio.vercel.app), select **Log in → Try the demo**, pick a requirement and select **Generate & verify**. The public site uses fictional samples. **My wallet** and **Verify** support the separate QR workflow.

## Accounts

Choose **Create account** or **Log in** on the hosted site. Open the emailed link in the same browser. Google and SMS depend on the configured Supabase providers. Account history is separate from wallet history. Guest sessions remain available through **Try the demo**.

## Cloud deployment

See [Vercel and Supabase setup](DEPLOY.md) for the hosted version. The following instructions cover local SQLite mode.

## Start on your computer

Use Node.js 24 with npm. Run these commands from a clean checkout of this branch. The first build needs network access for dependencies and the Solidity compiler.

```sh
npm ci
npm run full-demo
npm test
npm start
```

Open [the local studio](http://127.0.0.1:8765). Keep the terminal open. The server prints a local issuer access code when no issuer wallet is configured. Anyone with that code and a connected wallet can issue or revoke credentials during this run. Keep it private.

On Windows you can use `npm.cmd` if PowerShell blocks npm scripts. The first build takes several minutes. For later starts run `npm start`. Each new demo setup changes the verifier and proving key, so restart the server and redeploy any contract after rebuilding. The old Python static server cannot run the API.

## Try the whole flow

1. Choose **Log in → Try the demo**, or connect MetaMask and sign the login message. A temporary wallet lives in this tab until reload. It cannot deploy contracts or recover earlier credentials.
2. Open **Issuer**, unlock with the terminal code, choose **Use my address** and issue the sample. The registry supports revoking and renewing for 30 days. Renewal reuses the claims and replaces the serial. Issue a fresh credential for changed facts.
3. Open **Verify**, choose **Scholarship** and create a request. In one tab, the holder form receives the code automatically. With separate wallets, share the QR image or copy its digits to the holder using the same server.
4. Under **My wallet**, refresh the credentials, select the active one, enter the request code or scan a QR photo, and review the requesting wallet and rule. Generate and share the proof.
5. Return to **Verify** with the requesting wallet. Use the same code or scan the holder's response and select **Verify proof**. The API verifies the proof when submitted, checks the credential again at collection and consumes the request. The QR encodes the request ID, so scanning requires a running service. A valid proof can report an ineligible result.
6. For a negative example, request employment status for the default unemployed student. To try revocation, revoke a credential between presentation and collection.

A challenge lasts ten minutes, a login nonce lasts two minutes and a session lasts an hour. Sessions, challenges and uncollected proofs persist until expiration. Expired rows are removed on the next login challenge. Recent verification counts and the last ten results refresh every 20 seconds while the page is visible.

## Rules

| Policy | Requirement |
| --- | --- |
| 0 | Age at least 18 |
| 1 | Annual income below ₹250,000 |
| 2 | State code equals 12 |
| 3 | Student |
| 4 | Employed |
| 5 | Age 18 through 25 inclusive, income below ₹250,000, state 12 and student status |

These illustrative rules are fixed in `circuits/credential.circom`. State 12 has no official mapping in the demo. Age and employment reflect the time of issuance. Changing a rule requires rebuilding and redeploying. The interface supports English and Hindi for the main controls. Technical errors and some wallet messages remain in English.

## Trust and storage

- The local issuer signs age, income, state, student and employment flags, wallet address, serial, expiry and a random salt. The circuit checks their signature, constrains the input ranges and binds the rule and challenge to the signed message.
- The verifier sees the result, binding, issuer public key, wallet address, credential serial, expiry, challenge and policy. Exact claims, signature and salt stay out of the public signals. Wallet addresses and serials link presentations. Repeated requests can reveal facts through their results.
- The server checks signed wallet login, issuer authorization, ownership, expiry, revocation, policy and challenge. The contract alone verifies the proof equation. It does not enforce those server policies. Application history stores the verifier wallet, policy, outcome and time.
- The SQLite database and keys live in `.verity/` by default. Credential payloads use AES-256-GCM. Metadata and history remain readable. Keys on the same disk do not protect against machine compromise. Set `VERITY_DATA` to a private directory outside synced folders for persistent use. Keep the database and matching keys together in protected backups. Never commit them.
- The issuer service handles claims in plaintext during issuance and delivery. A holder downloads their credential after authentication. This is a custodial demonstration with a single trusted issuer. It has no government integration, independent security audit or decentralized revocation registry.

## Wallet and EVM

For a local chain run `npm run chain` in another terminal. Add the local network at `http://127.0.0.1:8545` with chain ID 31337 to a test wallet. Use only local test funds. You can also run `npm run deploy:verifier` and paste its address into the dashboard.

To deploy from the browser, connect MetaMask on Hardhat or Sepolia (11155111), open **Verify** and choose **Deploy verifier**. Inspect the wallet prompt before approving. The page displays the deployment transaction hash and address. Sepolia needs test ETH. No private key belongs in this project.

After collecting a result, use **Check last proof on chain**. This read-only call compares deployed bytecode to the current artifact and sends the proof and its public signals to your RPC provider. It creates no transaction. Switching chains may require reloading and signing in again.

## Setup and testing

`npm run full-demo` compiles the circuit, prepares local power-13 parameters, contributes to the Groth16 setup, generates an independent sample and verifies it, then renders and compiles Solidity. This single-machine setup is unsuitable for production.

For an externally coordinated setup, run `npm run build:circuit`, set `VERITY_PTAU` and `VERITY_ZKEY` to the prepared parameters and final key for this circuit and run `npm run import:setup`. It checks key consistency, exports the verification key and compiles the matching contract. Independently verify ceremony provenance and contributions before trusting external artifacts. Run `npm run generate:input`, `npm run prove` and `npm run verify` before the tests. Running the demo setup again replaces the imported key.

- `npm test` checks the Solidity verifier, 16 policy examples and an isolated three-wallet API flow including authorization, renewal, replay and revocation.
- `npm run test:browser` uses installed Chrome through Playwright Core. It exercises issuance, QR image scanning, proof presentation, verification, theme and mobile layout.
- GitHub Actions builds from source and runs both suites on pushes and pull requests.

### Public site checks

Run `npm run test:ui` to check the guided demo and mobile layouts. Run `npm run test:live` to check the QR workflow. Both commands use Chrome and create fictional records on the public demo. For isolated testing use `npm run test:browser` and `npm run test:postgres`.

## Hosting boundary

The server listens on loopback. For a supervised private demo behind a TLS reverse proxy, set `PUBLIC_ORIGIN` to the exact HTTPS origin without a trailing slash, `ISSUER_WALLET` to the authorized public wallet address, `PORT` to the local upstream port and `VERITY_DATA` to private persistent storage. Forward requests to that port with the original Origin header. Run a single local process with its SQLite database. A static host alone cannot run this service.

Before public operation, arrange independent reviews of the circuit, application and setup, migrate to managed key custody, add abuse controls and rate limits, define credential retention and recovery policies, and establish an issuer verification process. The repository contains no live deployment or production credentials.
