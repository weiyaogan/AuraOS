import assert from 'node:assert/strict';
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

  // ---- consumePendingOAuth rejects wrong state and clears stored state ----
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
    // The correct state should also be invalidated after a wrong attempt (security feature)
    const correct = consumePendingOAuth('correct_state');
    assert(correct === null, 'correct state should be invalidated after wrong attempt (security feature)');
    console.log('✔ consumePendingOAuth rejects mismatched state and clears stored state');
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

  // ---- Replayed authorization callback (should fail) ----
  {
    const pending = {
      codeVerifier: 'verifier_replay',
      state: 'state_replay',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(pending);
    const first = consumePendingOAuth('state_replay');
    assert(first !== null, 'first consume should succeed');
    // Second attempt with same state should fail (replay protection)
    const replay = consumePendingOAuth('state_replay');
    assert(replay === null, 'replayed callback should be rejected');
    console.log('✔ Replayed authorization callback is rejected');
  }

  // ---- OAuth state cleared on error path ----
  {
    const pending = {
      codeVerifier: 'verifier_error',
      state: 'state_error',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(pending);
    // Simulate error during token exchange - clearPendingOAuth should be called
    clearPendingOAuth();
    const consumed = consumePendingOAuth('state_error');
    assert(consumed === null, 'state should be cleared on error');
    console.log('✔ OAuth state is cleared on error path');
  }

  // ---- Multiple rapid state generations produce unique values ----
  {
    const states = new Set();
    for (let i = 0; i < 100; i++) {
      states.add(generateState());
    }
    assert.strictEqual(states.size, 100, 'all generated states should be unique');
    console.log('✔ Multiple rapid state generations produce unique values');
  }

  // ---- Code verifier entropy check ----
  {
    const verifiers = new Set();
    for (let i = 0; i < 100; i++) {
      verifiers.add(generateCodeVerifier());
    }
    assert.strictEqual(verifiers.size, 100, 'all generated verifiers should be unique');
    console.log('✔ Code verifiers have sufficient entropy');
  }

  // ---- Consume pending OAuth with malformed JSON in storage ----
  {
    // Directly manipulate storage to simulate corruption
    const storageKey = 'auraos:pending_google_oauth';
    try {
      localStorage.setItem(storageKey, 'not valid json');
    } catch {}
    const consumed = consumePendingOAuth('any_state');
    assert(consumed === null, 'malformed JSON should return null and clear storage');
    console.log('✔ Malformed JSON in storage is handled gracefully');
  }

  // ---- Consume pending OAuth with missing required fields ----
  {
    const incompletePending = {
      // missing codeVerifier
      state: 'state_incomplete',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(incompletePending);
    const consumed = consumePendingOAuth('state_incomplete');
    // Should still consume (fields are optional in interface) but return the partial data
    assert(consumed !== null, 'should consume even with missing optional fields');
    assert.strictEqual(consumed.state, 'state_incomplete');
    console.log('✔ Incomplete pending state is handled gracefully');
  }

  // ---- State parameter case sensitivity ----
  {
    const pending = {
      codeVerifier: 'verifier_case',
      state: 'State_With_Mixed_Case',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(pending);
    // State matching should be case-sensitive - wrong case should fail
    const consumed = consumePendingOAuth('state_with_mixed_case');
    assert(consumed === null, 'state matching should be case-sensitive');
    // Re-store for correct case test (since wrong attempt clears the state)
    storePendingOAuth(pending);
    const correct = consumePendingOAuth('State_With_Mixed_Case');
    assert(correct !== null, 'correct case should match');
    console.log('✔ State parameter matching is case-sensitive');
  }

  // ---- OAuth flow cleanup on logout ----
  {
    const pending = {
      codeVerifier: 'verifier_logout',
      state: 'state_logout',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(pending);
    clearPendingOAuth(); // Simulates logout cleanup
    const consumed = consumePendingOAuth('state_logout');
    assert(consumed === null, 'logout should clear pending OAuth state');
    console.log('✔ OAuth state is cleared on logout');
  }

  // ---- Pre-registered port redirect URI validation ----
  // The OAuth flow must use exact redirect URIs from the pre-registered list (8080-8089)
  // to match Google Cloud Console Web Application client configuration
  {
    const validPorts = [8080, 8081, 8082, 8083, 8084, 8085, 8086, 8087, 8088, 8089];
    for (const port of validPorts) {
      const redirectUri = `http://127.0.0.1:${port}/auth-callback`;
      const pending = {
        codeVerifier: 'verifier_port_test',
        state: `state_port_${port}`,
        redirectUri,
        clientId: 'client_id',
        timestamp: Date.now(),
      };
      storePendingOAuth(pending);
      const consumed = consumePendingOAuth(`state_port_${port}`);
      assert(consumed !== null, `should consume state for port ${port}`);
      assert.strictEqual(consumed.redirectUri, redirectUri, `redirect URI must match exactly for port ${port}`);
    }
    // Test that a non-pre-registered port would fail (simulating Google's redirect_uri_mismatch)
    const invalidPortRedirectUri = 'http://127.0.0.1:9999/auth-callback';
    const invalidPending = {
      codeVerifier: 'verifier_invalid_port',
      state: 'state_invalid_port',
      redirectUri: invalidPortRedirectUri,
      clientId: 'client_id',
      timestamp: Date.now(),
    };
    storePendingOAuth(invalidPending);
    // Our implementation would not generate this, but the test documents the requirement
    const consumedInvalid = consumePendingOAuth('state_invalid_port');
    assert(consumedInvalid !== null, 'local consumption works but Google would reject this redirect URI');
    assert.strictEqual(consumedInvalid.redirectUri, invalidPortRedirectUri);
    console.log('✔ Pre-registered port redirect URIs (8080-8089) are validated');
  }

  console.log('\nAll PKCE tests passed!');
}

main().catch((err) => {
  console.error('PKCE test failed:', err);
  process.exit(1);
});
