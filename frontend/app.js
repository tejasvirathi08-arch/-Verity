const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const proveBtn = document.getElementById('proveBtn');
const walletBtn = document.getElementById('walletBtn');
const walletAddrEl = document.getElementById('walletAddr');
const eligibilityValueEl = document.getElementById('eligibilityValue');
const walletSelector = document.getElementById('walletSelector');
const proofHistoryEl = document.getElementById('proofHistory');
let signedCredential;

const setStatus = (state, message) => {
  statusEl.className = `status ${state}`;
  statusEl.textContent = message;
};

const printResult = (value) => {
  resultEl.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
};

const appendHistory = (entry) => {
  const item = document.createElement('li');
  item.textContent = entry;
  proofHistoryEl.prepend(item);
  while (proofHistoryEl.children.length > 5) {
    proofHistoryEl.removeChild(proofHistoryEl.lastChild);
  }
};

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }
  return response.json();
}

async function loadBinary(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function populateDefaults() {
  signedCredential = await loadJson('../out/input.json');
  document.getElementById('age').value = signedCredential.age;
  document.getElementById('stateCode').value = signedCredential.stateCode;
  document.getElementById('income').value = signedCredential.income;
  document.getElementById('nonce').value = signedCredential.nonce;
}

async function generateProof() {
  proveBtn.disabled = true;
  eligibilityValueEl.textContent = "Not verified";
  try {
    if (!signedCredential) {
      throw new Error('The sample signed credential has not loaded. Check that the proof files are available.');
    }

    const claims = {
      age: document.getElementById('age').valueAsNumber,
      stateCode: document.getElementById('stateCode').valueAsNumber,
      income: document.getElementById('income').valueAsNumber,
      nonce: document.getElementById('nonce').valueAsNumber,
    };

    for (const [name, value] of Object.entries(claims)) {
      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(`${name} must be a non-negative safe integer.`);
      }
    }
    if (claims.age > 255) {
      throw new Error('Age must be between 0 and 255 for this circuit.');
    }

    if (Object.entries(claims).some(([key, value]) => value !== Number(signedCredential[key]))) {
      throw new Error('These values differ from the signed sample. Reload to restore the original values.');
    }
    setStatus('loading', 'Generating proof...');
    printResult('Loading circuit and proving key...');
    const input = {
      issuerPubKeyX: signedCredential.issuerPubKeyX,
      issuerPubKeyY: signedCredential.issuerPubKeyY,
      R8x: signedCredential.R8x,
      R8y: signedCredential.R8y,
      S: signedCredential.S,
      ...claims,
    };

    const [vKey, wasm, zkey] = await Promise.all([
      loadJson('../out/verification_key.json'),
      loadBinary('../out/credential_js/credential.wasm'),
      loadBinary('../out/credential.zkey'),
    ]);

    const { proof, publicSignals } = await window.snarkjs.groth16.fullProve(input, wasm, zkey);
    const isValid = await window.snarkjs.groth16.verify(vKey, publicSignals, proof);

    const eligibility = !isValid
      ? 'Invalid credential'
      : Number(publicSignals[0]) === 1
        ? 'Eligible'
        : 'Not eligible';
    eligibilityValueEl.textContent = eligibility;

    appendHistory(`Proof at ${new Date().toLocaleTimeString()} — ${eligibility}`);

    printResult({
      message: isValid ? 'Proof verified' : 'Proof verification failed',
      isValid,
      eligibility,
      publicSignals,
      proof,
    });

    setStatus(isValid ? 'success' : 'error', isValid ? 'Verified' : 'Invalid proof');
  } catch (error) {
    console.error(error);
    eligibilityValueEl.textContent = 'Not verified';
    printResult({
      error: error.message,
      note: 'Use the original signed sample and run npm run full-demo before serving the page.',
    });
    setStatus('error', 'Failed');
  } finally {
    proveBtn.disabled = false;
  }
}

walletBtn.addEventListener('click', () => {
  const next = walletSelector.value;
  walletAddrEl.textContent = next;
  setStatus('idle', 'Demo wallet selected');
  printResult({ demoWalletSelected: next });
  appendHistory(`Demo wallet selected: ${next}`);
});

walletSelector.addEventListener('change', (event) => {
  walletAddrEl.textContent = event.target.value;
});

proveBtn.addEventListener('click', generateProof);
window.addEventListener('DOMContentLoaded', () => {
  populateDefaults().catch((error) => {
    printResult({ error: error.message });
    setStatus('error', 'Input missing');
  });
});
