import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

const groupCloudSource = await readFile(new URL('./groupCloud.ts', import.meta.url), 'utf8');
const groupCacheSource = await readFile(new URL('./groupCache.ts', import.meta.url), 'utf8');
const filesPageSource = await readFile(new URL('../pages/FilesPage.tsx', import.meta.url), 'utf8');
const groupsPageSource = await readFile(new URL('../pages/GroupsWorkspacePage.tsx', import.meta.url), 'utf8');
const tauriScriptSource = await readFile(new URL('../../scripts/tauri.mjs', import.meta.url), 'utf8');
const firebaseSource = await readFile(new URL('./firebase.ts', import.meta.url), 'utf8');

function extractFunctionSource(source, exportName) {
  const escapedName = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    String.raw`export (?:async )?function ${escapedName}\s*\([\s\S]*?\n}\s*\n`,
    'm'
  );
  const match = source.match(pattern);
  assert.ok(match, `expected ${exportName} in source`);
  return match[0];
}

describe('Group cloud client (source-contract tests)', () => {
  it('imports from firebase services and wires expected callable names', () => {
    assert.match(groupCloudSource, /from '\.\/firebase(\.ts)?'/);
    assert.match(groupCloudSource, /getFirebaseAuth/);
    assert.match(groupCloudSource, /getFirebaseFunctions/);
    assert.match(groupCloudSource, /getFirestoreDb/);
    assert.match(groupCloudSource, /getFirebaseStorage/);
    assert.match(groupCloudSource, /isEmulatorMode/);
    assert.match(groupCloudSource, /getActiveMode/);
    assert.match(groupCloudSource, /isFirebaseReady/);
    assert.match(groupCloudSource, /httpsCallable/);

    for (const callableName of [
      'groupCreate',
      'groupRename',
      'groupDelete',
      'groupUpdateSettings',
      'groupInvite',
      'groupListInvitations',
      'invitationListMine',
      'invitationAccept',
      'invitationRespond',
      'invitationRevoke',
      'groupRequestJoin',
      'groupResolveJoin',
      'groupRemoveMember',
      'groupChangeRole',
      'groupLeave',
      'groupTransferOwner',
      'groupCreateFolder',
      'groupRenameFile',
      'groupDeleteFile',
      'groupMoveFile',
      'groupFilePrepare',
      'groupFileFinalize',
      'groupUploadCancel',
    ]) {
      assert.match(groupCloudSource, new RegExp(`'${callableName}'`), `missing callable ${callableName}`);
    }
  });

  it('asserts fail-closed emulator, UID, and non-anonymous requirements', () => {
    assert.match(groupCloudSource, /Group cloud collaboration is available only with local Firebase emulators\./);
    assert.match(groupCloudSource, /configuredUid !== user\.uid/);
    assert.match(groupCloudSource, /user\.isAnonymous/);
    assert.match(groupCloudSource, /activeMode !== 'emulator'/);
    assert.match(groupCloudSource, /!emulatorMode/);

    // Pure helper is exported for deterministic tests without live Firebase/emulators.
    const helperSource = extractFunctionSource(groupCloudSource, 'evaluateGroupCloudAvailability')
      .replace(/^export /, '')
      .replace(/: GroupCloudAvailabilityInput/g, '')
      .replace(/: string \| null/g, '');
    const evaluate = new Function(
      `const GROUP_CLOUD_UNAVAILABLE_MESSAGE = 'Group cloud collaboration is available only with local Firebase emulators.';\n` +
      `const GROUP_CLOUD_OFFLINE_MESSAGE = 'Group changes require an online connection.';\n` +
      `${helperSource}; return evaluateGroupCloudAvailability;`
    )();
    const unavailable = 'Group cloud collaboration is available only with local Firebase emulators.';

    assert.equal(
      evaluate({
        emulatorMode: false,
        activeMode: 'emulator',
        ready: true,
        user: { uid: 'u1', isAnonymous: false },
        configuredUid: 'u1',
        online: true,
      }),
      unavailable
    );
    assert.equal(
      evaluate({
        emulatorMode: true,
        activeMode: 'production',
        ready: true,
        user: { uid: 'u1', isAnonymous: false },
        configuredUid: 'u1',
        online: true,
      }),
      unavailable
    );
    assert.equal(
      evaluate({
        emulatorMode: true,
        activeMode: 'emulator',
        ready: true,
        user: { uid: 'u1', isAnonymous: false },
        configuredUid: 'stale-uid',
        online: true,
      }),
      unavailable
    );
    assert.equal(
      evaluate({
        emulatorMode: true,
        activeMode: 'emulator',
        ready: true,
        user: { uid: 'u1', isAnonymous: true },
        configuredUid: 'u1',
        online: true,
      }),
      unavailable
    );
    assert.equal(
      evaluate({
        emulatorMode: true,
        activeMode: 'emulator',
        ready: true,
        user: { uid: 'u1', isAnonymous: false },
        configuredUid: 'u1',
        online: true,
      }),
      null
    );
  });

  it('accepts duplicate prepare responses without a reservation', () => {
    const prepare = extractFunctionSource(groupCloudSource, 'prepareCloudUpload');
    assert.match(prepare, /const duplicate = result\.duplicate === true/);
    assert.match(prepare, /reservationId: duplicate \? '' : resultString\(result, 'reservationId'\)/);
    assert.match(prepare, /objectPath: readString\(result\.objectPath\)/);
  });

  it('preserves folder upload paths and wires real upload cancellation', () => {
    const ensureFolders = extractFunctionSource(groupCloudSource, 'ensureCloudFolderPath');
    assert.match(ensureFolders, /listCloudFiles/);
    assert.match(ensureFolders, /createCloudFolder/);

    const upload = extractFunctionSource(groupCloudSource, 'uploadCloudFile');
    assert.match(upload, /logicalName/);
    assert.match(upload, /logicalPath/);
    assert.match(upload, /activeTask\.cancel\(\)/);
    assert.match(upload, /cancelReservation\(reservationId\)/);
    assert.match(groupCloudSource, /'groupUploadCancel'/);

    assert.match(filesPageSource, /ensureCloudFolderPath\(workspaceId, parentPath\)/);
    assert.match(filesPageSource, /handleCancelWorkspaceUpload\(u\.id\)/);
    assert.match(filesPageSource, /const files = e\.target\.files \? Array\.from\(e\.target\.files\) : \[\]/);
    assert.match(filesPageSource, /handleWorkspaceImport\(files, false\)/);
    assert.doesNotMatch(filesPageSource, /instanceof File\b/);
    assert.match(filesPageSource, /must be mounted even when the workspace is empty/);
    assert.ok(filesPageSource.indexOf('ref={cloudFileInputRef}') > filesPageSource.indexOf('isWorkspaceEmpty ? ('));
    assert.match(filesPageSource, /element\.setAttribute\('webkitdirectory', ''\)/);
    assert.match(filesPageSource, /ref=\{setCloudFolderInputRef\}/);
    assert.doesNotMatch(
      filesPageSource,
      /setWorkspaceUploads\(prev => prev\.map\(x => x\.id === u\.id \? \{ \.\.\.x, status: 'cancelled' \} : x\)\)/
    );
  });

  it('cancels a reservation created after the cancel click', () => {
    const upload = extractFunctionSource(groupCloudSource, 'uploadCloudFile');
    assert.match(upload, /let cancelled = false/);
    assert.match(upload, /if \(cancelled \|\| !isCurrent\(\)\) \{/);
    assert.match(upload, /if \(prepared\.reservationId\) cancelReservation\(prepared\.reservationId\)/);
    assert.ok(
      upload.indexOf('if (cancelled || !isCurrent())') < upload.indexOf('reservationId = prepared.reservationId')
    );
    assert.match(upload, /cancel: \(\) => \{\s*cancelled = true/);
    assert.match(upload, /retry: \(\) => \{\s*cancelled = false/);
  });

  it('surfaces synchronous cloud upload failures in the UI', () => {
    const guards = filesPageSource.match(
      /let handle: UploadHandle;[\s\S]*?\} catch \(err\) \{[\s\S]*?status: 'error', error: msg/g
    ) ?? [];
    assert.equal(guards.length, 2);
    assert.ok(guards.every((block) => block.includes('uploadCloudFile(')));
  });

  it('reloads cloud workspaces when the signed-in UID or Files page becomes active', () => {
    assert.match(
      filesPageSource,
      /useEffect\(\(\) => \{\s*if \(isActive\) void loadWorkspaces\(\);\s*\}, \[loadWorkspaces, userId, isActive\]\)/
    );
  });

  it('refreshes the group list after removing a member', () => {
    const match = groupsPageSource.match(/const handleRemoveMember = useCallback\([\s\S]*?\n  \}, \[[^\]]+\]\);/);
    assert.ok(match, 'expected handleRemoveMember callback');
    assert.match(match[0], /await Promise\.all\(\[loadGroupDetails\(groupId\), loadGroups\(\{ selectFirst: false \}\)\]\)/);
  });

  it('does not clear the shared workspace UID when Groups unmounts', () => {
    assert.match(groupsPageSource, /configureWorkspaceUser\(userId\)/);
    assert.doesNotMatch(groupsPageSource, /return \(\) => configureWorkspaceUser\(null\)/);
  });

  it('exposes the global invitation inbox when the user has no groups', () => {
    assert.match(groupsPageSource, /const loadMyInbox = useCallback/);
    assert.match(groupsPageSource, /void loadMyInbox\(\)/);
    assert.match(groupsPageSource, /myInvitations: prev\.myInvitations/);
    assert.match(groupsPageSource, /const pendingInbox = detailState\.myInvitations\.filter/);
    assert.match(groupsPageSource, /pendingInbox\.map\(invitation =>/);
    assert.match(groupsPageSource, /handleAcceptInvitation\(invitation\.id\)/);
    assert.match(groupsPageSource, /handleRejectInvitation\(invitation\.id\)/);
  });

  it('configures Auth emulator before persisted session rehydration', () => {
    const connectIndex = firebaseSource.indexOf('await connectEmulators();');
    const persistenceIndex = firebaseSource.indexOf('await setPersistence(firebaseAuth, browserLocalPersistence);');
    assert.ok(connectIndex >= 0, 'expected connectEmulators call');
    assert.ok(persistenceIndex >= 0, 'expected setPersistence call');
    assert.ok(connectIndex < persistenceIndex, 'emulator wiring must precede setPersistence');
    assert.match(firebaseSource, /connectAuthEmulator\(firebaseAuth/);
  });

  it('adds local emulator origins to the WebView CSP only for emulator builds', () => {
    assert.match(tauriScriptSource, /VITE_USE_FIREBASE_EMULATOR === 'true'/);
    assert.match(tauriScriptSource, /connect-src/);
    assert.match(tauriScriptSource, /http:\/\/\$\{host\}/);
    assert.match(tauriScriptSource, /ws:\/\/\$\{host\}/);
    assert.match(tauriScriptSource, /VITE_FIREBASE_AUTH_EMULATOR_HOST/);
    assert.match(tauriScriptSource, /VITE_FIREBASE_FIRESTORE_EMULATOR_HOST/);
    assert.match(tauriScriptSource, /VITE_FIREBASE_STORAGE_EMULATOR_HOST/);
    assert.match(tauriScriptSource, /VITE_FIREBASE_FUNCTIONS_EMULATOR_HOST/);
    assert.match(tauriScriptSource, /VITE_FIREBASE_STORAGE_BUCKET = emulatorStorageBucket/);
    assert.match(tauriScriptSource, /appspot\.com/);
    assert.match(tauriScriptSource, /--config/);
  });

  it('uses namespaced cache keys and avoids workspace local JSON writes', () => {
    assert.match(groupCacheSource, /auraos\.groupCache\./);
    assert.match(groupCacheSource, /GROUP_CACHE_KEY_PREFIX/);
    assert.match(groupCacheSource, /localStorage/);
    assert.doesNotMatch(groupCacheSource, /workspace\.json|auraos\.workspaces|workspace-local/);
    assert.doesNotMatch(groupCacheSource, /writeFile|fs\./);
  });
});
