import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./tauri-core-loader.mjs', import.meta.url);

const { calls, resetCalls } = await import('./tauri-core-stub.mjs');

describe('AI Provider IPC Regression Tests', () => {
  describe('NVIDIA model list command name', () => {
    it('calls ai_nvidia_get_available_models (not ai_nvidia_get_models)', async () => {
      resetCalls();
      const { nvidiaProvider } = await import('./aiProviderNVIDIA.ts');
      try {
        await nvidiaProvider.getAvailableModels();
      } catch {
        // invoke stub returns undefined; provider may throw accessing result
      }
      const callsList = calls.filter(
        (c) => c.command === 'ai_nvidia_get_available_models'
      );
      assert.strictEqual(
        callsList.length,
        1,
        'should call ai_nvidia_get_available_models exactly once'
      );
      assert.strictEqual(
        callsList[0].args.args.providerId,
        'nvidia',
        'should pass providerId (camelCase, auto-converted to provider_id by Tauri v2)'
      );
    });
  });

  describe('OpenAI chat completion argument structure', () => {
    it('sends params wrapper with model, messages, temperature, maxOutputTokens', async () => {
      resetCalls();
      const { openAIProvider } = await import('./aiProviderOpenAI.ts');
      try {
        await openAIProvider.generateText({
          model: 'gpt-4o',
          messages: [{ role: 'user', content: 'Hello' }],
          temperature: 0.7,
          maxTokens: 100,
        });
      } catch {
        // invoke stub returns undefined; provider may throw accessing result
      }
      const chatCalls = calls.filter(
        (c) => c.command === 'ai_openai_chat_completion'
      );
      assert.strictEqual(
        chatCalls.length,
        1,
        'should call ai_openai_chat_completion exactly once'
      );
      assert.strictEqual(
        chatCalls[0].args.args.providerId,
        'openai',
        'should pass providerId (camelCase, auto-converted to provider_id by Tauri v2)'
      );
      assert.ok(
        chatCalls[0].args.args.params,
        'should include params wrapper (nested structure expected by Rust)'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.model,
        'gpt-4o',
        'params.model should be gpt-4o'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.messages.length,
        1,
        'params.messages should contain 1 message'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.temperature,
        0.7,
        'params.temperature should be 0.7'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.maxOutputTokens,
        100,
        'params.maxOutputTokens should be 100'
      );

      // Verify the old flat structure is NOT used
      assert.strictEqual(
        chatCalls[0].args.args.model,
        undefined,
        'should NOT send flat model (Rust expects nested params.model)'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.messages.length,
        1,
        'params.messages should contain 1 message'
      );
    });
  });

  describe('NVIDIA chat completion argument structure', () => {
    it('sends params wrapper with model, messages, temperature, maxOutputTokens', async () => {
      resetCalls();
      const { nvidiaProvider } = await import('./aiProviderNVIDIA.ts');
      try {
        await nvidiaProvider.generateText({
          model: 'nvidia/llama-3.1-nemotron-70b-instruct',
          messages: [{ role: 'user', content: 'Hello' }],
          temperature: 0.5,
          maxTokens: 50,
        });
      } catch {
        // invoke stub returns undefined; provider may throw accessing result
      }
      const chatCalls = calls.filter(
        (c) => c.command === 'ai_nvidia_chat_completion'
      );
      assert.strictEqual(
        chatCalls.length,
        1,
        'should call ai_nvidia_chat_completion exactly once'
      );
      assert.strictEqual(
        chatCalls[0].args.args.providerId,
        'nvidia',
        'should pass providerId (camelCase, auto-converted to provider_id by Tauri v2)'
      );
      assert.ok(
        chatCalls[0].args.args.params,
        'should include params wrapper'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.model,
        'nvidia/llama-3.1-nemotron-70b-instruct',
        'params.model should match'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.messages.length,
        1,
        'params.messages should contain 1 message'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.temperature,
        0.5,
        'params.temperature should be 0.5'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.maxOutputTokens,
        50,
        'params.maxOutputTokens should be 50'
      );
    });
  });

  describe('OpenRouter chat completion argument structure', () => {
    it('sends params wrapper with model, messages, temperature, maxOutputTokens', async () => {
      resetCalls();
      const { openRouterProvider } = await import('./aiProviderOpenRouter.ts');
      try {
        await openRouterProvider.generateText({
          model: 'anthropic/claude-3.5-sonnet',
          messages: [{ role: 'user', content: 'Hello' }],
          temperature: 0.9,
          maxTokens: 200,
        });
      } catch {
        // invoke stub returns undefined; provider may throw accessing result
      }
      const chatCalls = calls.filter(
        (c) => c.command === 'ai_openrouter_chat_completion'
      );
      assert.strictEqual(
        chatCalls.length,
        1,
        'should call ai_openrouter_chat_completion exactly once'
      );
      assert.strictEqual(
        chatCalls[0].args.args.providerId,
        'openrouter',
        'should pass providerId=openrouter'
      );
      assert.ok(
        chatCalls[0].args.args.params,
        'should include params wrapper'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.model,
        'anthropic/claude-3.5-sonnet',
        'params.model should match'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.messages.length,
        1,
        'params.messages should contain 1 message'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.temperature,
        0.9,
        'params.temperature should be 0.9'
      );
      assert.strictEqual(
        chatCalls[0].args.args.params.maxOutputTokens,
        200,
        'params.maxOutputTokens should be 200'
      );
    });
  });
});