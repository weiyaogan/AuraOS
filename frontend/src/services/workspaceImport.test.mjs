import test from 'node:test';
import assert from 'node:assert/strict';

import { formatModified } from './files.ts';
import {
  toWorkspaceItem,
  normalizeImportPaths,
  resolveDragPaths,
  parseWorkspaceDragPayload,
  isDuplicateDrop,
  describeImportResult,
} from './workspaceImport.ts';

test('toWorkspaceItem uses backend size, modified date and destination path', () => {
  const entry = {
    name: 'report.txt',
    path: '/home/user/.auraos/workspace/report.txt',
    is_dir: false,
    is_file: true,
    is_symlink: false,
    size: 2048,
    modified: 1700000000000,
    extension: 'txt',
  };

  const item = toWorkspaceItem(entry);

  assert.equal(item.id, entry.path);
  assert.equal(item.path, entry.path, 'path must be the actual Workspace destination');
  assert.equal(item.name, 'report.txt');
  assert.equal(item.type, 'file');
  assert.equal(item.size, 2048, 'size must come from the backend entry');
  assert.equal(item.sizeFormatted, '2.0 KB');
  assert.equal(item.modified, formatModified(entry.modified));
  assert.notEqual(item.modified, '');
  assert.notEqual(item.modified, '—');
  assert.equal(item.extension, 'txt');
});

test('toWorkspaceItem maps directories without fake sizes', () => {
  const item = toWorkspaceItem({
    name: 'docs',
    path: '/home/user/.auraos/workspace/docs',
    is_dir: true,
    is_file: false,
    is_symlink: false,
    size: 4096,
    modified: null,
    extension: null,
  });

  assert.equal(item.type, 'folder');
  assert.equal(item.sizeFormatted, '—');
  assert.equal(item.modified, '—');
  assert.equal(item.extension, undefined);
  assert.equal(item.path, '/home/user/.auraos/workspace/docs');
});

test('normalizeImportPaths filters invalid values and removes exact duplicates', () => {
  assert.deepEqual(
    normalizeImportPaths(['/a.txt', '', '   ', null, 42, '/b.txt', '/a.txt']),
    ['/a.txt', '/b.txt']
  );
  assert.deepEqual(normalizeImportPaths([]), []);
});

test('resolveDragPaths never imports a stale selection', () => {
  const selected = new Set(['/a.txt', '/b.txt']);

  assert.deepEqual(resolveDragPaths(selected, '/b.txt'), ['/a.txt', '/b.txt']);
  assert.deepEqual(
    resolveDragPaths(selected, '/c.txt'),
    ['/c.txt'],
    'dragging an unselected item must import only that item'
  );
  assert.deepEqual(resolveDragPaths(new Set(), '/c.txt'), ['/c.txt']);
});

test('parseWorkspaceDragPayload accepts string arrays and rejects malformed data', () => {
  assert.deepEqual(parseWorkspaceDragPayload('["/a.txt","/b.txt"]'), [
    '/a.txt',
    '/b.txt',
  ]);
  assert.deepEqual(parseWorkspaceDragPayload('[]'), []);
  assert.equal(parseWorkspaceDragPayload('{}'), null);
  assert.equal(parseWorkspaceDragPayload('["/a.txt", 7]'), null);
  assert.equal(parseWorkspaceDragPayload('not json'), null);
});

test('isDuplicateDrop suppresses only identical batches inside the window', () => {
  const last = { key: '/a.txt\n/b.txt', at: 1000 };

  assert.equal(isDuplicateDrop(last, last.key, 1500), true);
  assert.equal(isDuplicateDrop(last, last.key, 2000), false, 'window is exclusive');
  assert.equal(isDuplicateDrop(last, '/other.txt', 1500), false);
  assert.equal(isDuplicateDrop(null, last.key, 1500), false);
});

test('describeImportResult explains partial and total failures', () => {
  assert.equal(
    describeImportResult({ imported_count: 2, total_size: 10, errors: [] }),
    null
  );

  assert.equal(
    describeImportResult({
      imported_count: 0,
      total_size: 0,
      errors: ['/outside: Access denied'],
    }),
    'Import failed: /outside: Access denied'
  );

  assert.equal(
    describeImportResult({
      imported_count: 2,
      total_size: 10,
      errors: ['/bad: does not exist'],
    }),
    'Imported 2 item(s), but some failed: /bad: does not exist'
  );
});
