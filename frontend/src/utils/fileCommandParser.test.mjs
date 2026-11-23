import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFileCommand } from './fileCommandParser.ts';

describe('parseFileCommand backend contract', () => {
  it('emits unmatched_policy for the Rust FileOperationPlanRequest', () => {
    const result = parseFileCommand('organize downloads: PDFs to Documents');
    assert.equal(result.success, true);
    assert.deepStrictEqual(result.command, {
      type: 'organize_files',
      source: 'downloads',
      rules: [{ category: 'pdf', destination: 'documents' }],
      unmatched_policy: 'leave_untouched',
    });
  });
});
