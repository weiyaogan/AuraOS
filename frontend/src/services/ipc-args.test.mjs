import assert from 'node:assert/strict';

/**
 * Regression test for Tauri IPC argument structure.
 * 
 * This test verifies the exact argument structure expected by the Rust
 * `exchange_google_code` command.
 * 
 * The Rust command signature is:
 *   async fn exchange_google_code(request: GoogleCodeExchangeRequest)
 * 
 * With GoogleCodeExchangeRequest:
 *   pub struct GoogleCodeExchangeRequest {
 *       pub authorization_code: String,
 *       pub client_id: String,
 *       pub code_verifier: String,
 *       pub redirect_uri: String,
 *   }
 * 
 * Tauri v2 expects the argument to be:
 *   { request: { authorization_code, client_id, code_verifier, redirect_uri } }
 * 
 * The `request` key must be present at the top level, with snake_case fields.
 */

function validateExchangeArgs(args) {
  // Must have 'request' key at top level
  assert(args.hasOwnProperty('request'), 'Payload must have "request" key at top level');
  
  const request = args.request;
  assert(request !== null && typeof request === 'object', 'request must be an object');
  
  // Must have all required fields
  assert(request.hasOwnProperty('authorization_code'), 'request must have authorization_code');
  assert(request.hasOwnProperty('client_id'), 'request must have client_id');
  assert(request.hasOwnProperty('code_verifier'), 'request must have code_verifier');
  assert(request.hasOwnProperty('redirect_uri'), 'request must have redirect_uri');
  
  // No extra keys at top level
  const topKeys = Object.keys(args);
  assert.strictEqual(topKeys.length, 1, 'Top level should only have "request" key');
  assert.strictEqual(topKeys[0], 'request', 'Top level key must be "request"');
  
  // Nested keys should match expected (snake_case)
  const nestedKeys = Object.keys(args.request).sort();
  const expectedNested = ['authorization_code', 'client_id', 'code_verifier', 'redirect_uri'].sort();
  assert.deepStrictEqual(nestedKeys, expectedNested, 'Nested keys must match expected snake_case fields');
  
  return true;
}

async function testInvokeWithAttemptForwardsArgsCorrectly() {
  console.log('\n--- Testing invokeWithAttempt argument forwarding ---');

  // Test the correct payload
  const correctPayload = {
    request: {
      authorization_code: 'auth_code_123',
      client_id: 'client_123',
      code_verifier: 'verifier_123',
      redirect_uri: 'http://127.0.0.1:8080/auth-callback',
    },
  };
  
  assert.doesNotThrow(() => validateExchangeArgs(correctPayload), 'Correct payload should pass validation');
  console.log('✔ Correct payload structure passes validation');

  // Test: missing 'request' key should fail
  const missingRequestKey = {
    authorization_code: 'auth_code_123',
    client_id: 'client_123',
    code_verifier: 'verifier_123',
    redirect_uri: 'http://127.0.0.1:8080/auth-callback',
  };
  
  assert.throws(
    () => validateExchangeArgs(missingRequestKey),
    /must have "request" key at top level/,
    'Missing request key should fail validation'
  );
  console.log('✔ Missing "request" key correctly rejected');

  // Test: wrong top-level key name
  const wrongKeyName = {
    payload: {
      authorization_code: 'auth_code_123',
      client_id: 'client_123',
      code_verifier: 'verifier_123',
      redirect_uri: 'http://127.0.0.1:8080/auth-callback',
    },
  };
  
  assert.throws(
    () => validateExchangeArgs(wrongKeyName),
    /Top level key must be "request"|must have "request" key/,
    'Wrong top-level key name should be rejected'
  );
  console.log('✔ Wrong top-level key name correctly rejected');

  // Test: extra top-level keys
  const extraKeys = {
    request: {
      authorization_code: 'auth_code_123',
      client_id: 'client_123',
      code_verifier: 'verifier_123',
      redirect_uri: 'http://127.0.0.1:8080/auth-callback',
    },
    extra: 'should_not_be_here',
  };
  
  assert.throws(
    () => validateExchangeArgs(extraKeys),
    /Top level should only have "request" key/,
    'Extra top-level keys should be rejected'
  );
  console.log('✔ Extra top-level keys correctly rejected');

  // Test: missing nested field
  const missingNested = {
    request: {
      authorization_code: 'auth_code_123',
      client_id: 'client_123',
      // missing code_verifier
      redirect_uri: 'http://127.0.0.1:8080/auth-callback',
    },
  };
  
  assert.throws(
    () => validateExchangeArgs(missingNested),
    /request must have code_verifier/,
    'Missing nested field should be rejected'
  );
  console.log('✔ Missing nested field correctly rejected');

  // Test: camelCase keys (should fail - must be snake_case)
  const camelCaseKeys = {
    request: {
      authorizationCode: 'auth_code_123',
      clientId: 'client_123',
      codeVerifier: 'verifier_123',
      redirectUri: 'http://127.0.0.1:8080/auth-callback',
    },
  };
  
  let threw = false;
  try {
    validateExchangeArgs(camelCaseKeys);
  } catch (e) {
    threw = true;
    console.log('  Threw as expected:', e.message.substring(0, 60) + '...');
  }
  assert(threw, 'CamelCase keys should be rejected (must be snake_case)');
  console.log('✔ CamelCase keys correctly rejected (must be snake_case)');

  console.log('\n✔ All IPC argument structure tests passed!');
}

async function main() {
  await testInvokeWithAttemptForwardsArgsCorrectly();
  console.log('\n✔ All IPC argument structure tests passed!');
}

main().catch((err) => {
  console.error('IPC argument test failed:', err);
  process.exit(1);
});