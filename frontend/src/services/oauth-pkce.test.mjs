import { assert } from 'node:assert/strict';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  storePendingOAuth,
  consumePendingOAuth,
  clearPendingOAuth,
  PENDING_OAUTH_TTL_MS,
} from './oauth-pkce.ts';

// Helper to run async test
async function main() {
  // ---- generateCodeVerifier ----
  {
    const verifier = generateCodeVerifier();
    assert(typeof verifier === 'string', 'verifier should be a string');
    assert(
      verifier.length >= 43 && verifier.length <= 128,
      `verifier length should be 43-128, got ${verifier.length}`
    );
    // Valid RFC 7636 characters: [A-Z] / [a-z] / [0-9] / "-" / "." / "_" / "~"
    const validChars = /^[A-Za-z0-9\-._~]+$/;
    assert(validChars.test(verifier), 'verifier contains invalid characters');
    // Two calls should produce different verifiers
    assert.notStrictEqual(generateCodeVerifier(), generateCodeVerifier());
    console.log('✔ generateCodeVerifier produces valid PKCE verifier');
  }

  // ---- generateCodeChallenge ----
  {
    const verifier = 'test_verifier_string_for_pkce_challenge_generation';
    const challenge = await generateCodeChallenge(verifier);
    assert(typeof challenge === 'string', 'challenge should be a string');
    // Base64url: no padding, uses - and _ instead of + and /
    assert(!challenge.includes('='), 'challenge should not have padding');
    assert(!challenge.includes('+'), 'challenge should not use +');
    assert(!challenge.includes('/'), 'challenge should not use /');
    // Same verifier should always produce same challenge (deterministic SHA-256)
    const challenge2 = await generateCodeChallenge(verifier);
    assert.strictEqual(challenge, challenge2, 'challenge should be deterministic');
    // Different verifiers should produce different challenges
    const challenge3 = await generateCodeChallenge('different_verifier');
    assert.notStrictEqual(challenge, challenge3, 'different verifiers should produce different challenges');
    console.log('✔ generateCodeChallenge produces valid S256 code challenge');
  }

  // ---- generateState ----
  {
    const state = generateState();
    assert(typeof state === 'string', 'state should be a string');
    assert(state.length > 0, 'state should not be empty');
    assert.notStrictEqual(generateState(), generateState());
    console.log('✔ generateState produces unique CSRF state');
  }

  // ---- storePendingOAuth / consumePendingOAuth round-trip ----
  {
    const pending = {
      codeVerifier: 'test_verifier_123',
      state: 'test_state_456',
      redirectUri: 'auraos://auth-callback',
      clientId: '123456789.apps.googleusercontent.com',
      timestamp: Date.now(),
    };
    storePendingOAuth(pending);
    const consumed = consumePendingOAuth('test_state_456');
    assert(consumed !== null, 'should consume matching state');
    assert.strictEqual(consumed.codeVerifier, 'test_verifier_123');
    assert.strictEqual(consumed.state, 'test_state_456');
    assert.strictEqual(consumed.clientId, '123456789.apps.googleusercontent.com');
    console.log('✔ storePendingOAuth / consumePendingOAuth round-trip works');
  }

  // ---- consumePendingOAuth removes after consuming (single-use) ----
  {
    storePendingOAuth({
      codeVerifier: 'verifier_single_use',
      state: 'state_single_use',
      redirectUri: 'auraos://auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    });
    const first = consumePendingOAuth('state_single_use');
    assert(first !== null, 'first consume should succeed');
    const second = consumePendingOAuth('state_single_use');
    assert(second === null, 'second consume should return null (single-use)');
    console.log('✔ consumePendingOAuth is single-use (state consumed once)');
  }

  // ---- consumePendingOAuth rejects wrong state ----
  {
    storePendingOAuth({
      codeVerifier: 'verifier_wrong_state',
      state: 'correct_state',
      redirectUri: 'auraos://auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    });
    const consumed = consumePendingOAuth('wrong_state');
    assert(consumed === null, 'wrong state should return null');
    // The correct state should still be consumable since wrong attempt didn't consume
    const correct = consumePendingOAuth('correct_state');
    assert(correct !== null, 'correct state should still work after wrong attempt');
    console.log('✔ consumePendingOAuth rejects mismatched state');
  }

  // ---- consumePendingOAuth rejects expired state ----
  {
    const expiredPending = {
      codeVerifier: 'verifier_expired',
      state: 'state_expired',
      redirectUri: 'auraos://auth-callback',
      clientId: 'client_id',
      timestamp: Date.now() - PENDING_OAUTH_TTL_MS - 1000, // 1 second past TTL
    };
    storePendingOAuth(expiredPending);
    const consumed = consumePendingOAuth('state_expired');
    assert(consumed === null, 'expired state should return null');
    console.log('✔ consumePendingOAuth rejects expired state');
  }

  // ---- consumePendingOAuth with no stored state ----
  {
    clearPendingOAuth();
    const consumed = consumePendingOAuth('any_state');
    assert(consumed === null, 'no stored state should return null');
    console.log('✔ consumePendingOAuth returns null when no state stored');
  }

  // ---- clearPendingOAuth ----
  {
    storePendingOAuth({
      codeVerifier: 'verifier_clear',
      state: 'state_clear',
      redirectUri: 'auraos://auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    });
    clearPendingOAuth();
    const consumed = consumePendingOAuth('state_clear');
    assert(consumed === null, 'cleared state should not be consumable');
    console.log('✔ clearPendingOAuth removes stored state');
  }

  console.log('\nAll PKCE tests passed!');
}

main().catch((err) => {
  console.error('PKCE test failed:', err);
  process.exit(1);
});
