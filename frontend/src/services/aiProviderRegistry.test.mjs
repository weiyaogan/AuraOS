import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./tauri-core-loader.mjs', import.meta.url);

const {
  providerRegistry,
  getProvider,
  getAllProviders,
} = await import('./aiProviders.ts');

describe('AI Provider Registry', () => {
  it('imports without throwing (no TDZ ReferenceError on providerRegistry)', () => {
    assert.ok(providerRegistry, 'providerRegistry should be defined');
    assert.ok(
      typeof providerRegistry.register === 'function',
      'providerRegistry should have register method'
    );
  });

  it('registers all four providers', () => {
    const providers = getAllProviders();
    const ids = providers.map((p) => p.id);
    assert.ok(ids.includes('openai'), 'openai provider should be registered');
    assert.ok(ids.includes('nvidia'), 'nvidia provider should be registered');
    assert.ok(
      ids.includes('openrouter'),
      'openrouter provider should be registered'
    );
    assert.ok(ids.includes('auralm'), 'auralm provider should be registered');
  });

  it('has unique provider IDs', () => {
    const providers = getAllProviders();
    const ids = providers.map((p) => p.id);
    assert.strictEqual(
      new Set(ids).size,
      ids.length,
      'provider IDs should be unique'
    );
  });

  it('registers each provider exactly once', () => {
    const providers = getAllProviders();
    const ids = providers.map((p) => p.id);
    assert.strictEqual(
      ids.filter((id) => id === 'openai').length,
      1,
      'openai should be registered exactly once'
    );
    assert.strictEqual(
      ids.filter((id) => id === 'nvidia').length,
      1,
      'nvidia should be registered exactly once'
    );
    assert.strictEqual(
      ids.filter((id) => id === 'openrouter').length,
      1,
      'openrouter should be registered exactly once'
    );
    assert.strictEqual(
      ids.filter((id) => id === 'auralm').length,
      1,
      'auralm should be registered exactly once'
    );
  });

  it('can look up providers by ID', () => {
    assert.ok(getProvider('openai'), 'should find openai provider');
    assert.ok(getProvider('nvidia'), 'should find nvidia provider');
    assert.ok(getProvider('openrouter'), 'should find openrouter provider');
    assert.ok(getProvider('auralm'), 'should find auralm provider');
    assert.strictEqual(
      getProvider('nonexistent'),
      undefined,
      'should return undefined for unknown ID'
    );
  });
});
