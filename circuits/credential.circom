include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/eddsaposeidon.circom";
include "../node_modules/circomlib/circuits/comparators.circom";

template CredentialEligibility() {
    signal input issuerPubKeyX;
    signal input issuerPubKeyY;
    signal input R8x;
    signal input R8y;
    signal input S;

    signal private input age;
    signal private input stateCode;
    signal private input income;
    signal private input nonce;

    signal output eligible;

    component msgHash = Poseidon(4);
    msgHash.inputs[0] <== age;
    msgHash.inputs[1] <== stateCode;
    msgHash.inputs[2] <== income;
    msgHash.inputs[3] <== nonce;

    component verifier = EdDSAPoseidonVerifier();
    verifier.enabled <== 1;
    verifier.Ax <== issuerPubKeyX;
    verifier.Ay <== issuerPubKeyY;
    verifier.R8x <== R8x;
    verifier.R8y <== R8y;
    verifier.S <== S;
    verifier.M <== msgHash.out;

    component ageCheck = GreaterEqThan(8);
    ageCheck.in[0] <== age;
    ageCheck.in[1] <== 18;

    eligible <== ageCheck.out;
}

component main = CredentialEligibility();
