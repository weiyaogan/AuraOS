/**
 * AuraOS Cloud Functions - emulator-only Group Workspace backend.
 *
 * These callables exist for local development against the Firebase Emulator
 * Suite only. Every function fails closed outside an emulator, so a production
 * deploy cannot accidentally expose privileged group mutations.
 *
 * Trust boundaries:
 * - The actor UID always comes from request.auth.uid (verified by Firebase).
 * - Caller-supplied actorUid/ownerUid fields are never read.
 * - Client Firestore/Storage writes are denied by the security rules; all
 *   mutations below run through the Admin SDK.
 */

'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const crypto = require('node:crypto');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { getAuth } = require('firebase-admin/auth');

const STORAGE_BYTES_LIMIT = 1073741824; // 1 GiB
const MAX_FILE_BYTES = 52428800; // 50 MiB
const RESERVATION_TTL_MS = 10 * 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CHECKSUM_RE = /^[0-9a-f]{64}$/i;

function parsedFirebaseConfig() {
  try {
    const raw = process.env.FIREBASE_CONFIG;
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function projectId() {
  const config = parsedFirebaseConfig();
  return config.projectId || process.env.GCLOUD_PROJECT || 'auraos-51095';
}

function createAdminApp() {
  const existing = getApps();
  if (existing.length > 0) return existing[0];
  const config = parsedFirebaseConfig();
  const options = { projectId: projectId() };
  if (typeof config.storageBucket === 'string' && config.storageBucket) {
    options.storageBucket = config.storageBucket;
  }
  return initializeApp(options);
}

const adminApp = createAdminApp();
const db = getFirestore(adminApp);
const storage = getStorage(adminApp);
const adminAuth = getAuth(adminApp);

/**
 * Emulator gate. The Functions emulator sets FUNCTIONS_EMULATOR=true; the
 * Firebase CLI also injects emulator configuration in FIREBASE_CONFIG.
 * Anything else rejects with failed-precondition before touching user input.
 */
function isEmulator() {
  if (process.env.FUNCTIONS_EMULATOR === 'true') return true;
  return String(process.env.FIREBASE_CONFIG || '').toLowerCase().includes('emulator');
}

function emulatorOnly(name, handler) {
  return onCall({ region: 'us-central1' }, (request) => {
    if (!isEmulator()) {
      throw new HttpsError(
        'failed-precondition',
        `${name} is available only in the Firebase emulator`
      );
    }
    return handler(request);
  });
}

function fail(code, message) {
  throw new HttpsError(code, message);
}

function inputOf(request) {
  const value = request && request.data;
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function requireActor(request) {
  if (!request.auth || !request.auth.uid) {
    fail('unauthenticated', 'Authentication required');
  }
  const token = request.auth.token || {};
  const firebase = token.firebase || {};
  const provider = firebase.sign_in_provider;
  if (provider === 'anonymous') {
    fail('permission-denied', 'Guest accounts cannot use group collaboration');
  }
  // A callable request with auth always carries a token. Fail closed if it
  // does not, because we cannot prove the caller is not a guest.
  if (!provider) {
    fail('unauthenticated', 'Unable to verify sign-in provider');
  }
  const name =
    (typeof token.name === 'string' && token.name) ||
    (typeof token.displayName === 'string' && token.displayName) ||
    (typeof token.email === 'string' && token.email.split('@')[0]) ||
    request.auth.uid;
  return { uid: request.auth.uid, name };
}

function requireString(value, field, options = {}) {
  if (typeof value !== 'string') {
    fail('invalid-argument', `${field} must be a string`);
  }
  const trimmed = options.allowEmpty ? value : value.trim();
  if (!options.allowEmpty && trimmed.length === 0) {
    fail('invalid-argument', `${field} must not be empty`);
  }
  if (options.max && trimmed.length > options.max) {
    fail('invalid-argument', `${field} is too long`);
  }
  return trimmed;
}

function requireGroupName(value) {
  return requireString(value, 'name', { max: 80 });
}

function requireGroupId(input) {
  return requireString(input.groupId, 'groupId');
}

/** Accept relative, forward-slash paths; reject absolute paths and traversal. */
function requirePath(value, field) {
  const raw = requireString(value, field, { allowEmpty: true });
  if (raw.includes('\\')) {
    fail('invalid-argument', `${field} must use forward slashes`);
  }
  const normalized = raw.replace(/^\/+|\/+$/g, '');
  if (!normalized) return '';
  const segments = normalized.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    fail('invalid-argument', `Invalid ${field}`);
  }
  return segments.join('/');
}

function requireFileName(value, field = 'name') {
  const name = requireString(value, field, { max: 255 });
  if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
    fail('invalid-argument', `Invalid ${field}`);
  }
  return name;
}

function parentOf(path) {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

function baseOf(path) {
  const index = path.lastIndexOf('/');
  return index === -1 ? path : path.slice(index + 1);
}

function joinPath(parent, name) {
  return parent ? `${parent}/${name}` : name;
}

function uniquePath(desiredPath, existingPaths) {
  if (!existingPaths.has(desiredPath)) return desiredPath;
  const parent = parentOf(desiredPath);
  const name = baseOf(desiredPath);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let attempt = 2; ; attempt += 1) {
    const candidate = joinPath(parent, `${stem} (${attempt})${extension}`);
    if (!existingPaths.has(candidate)) return candidate;
  }
}

function groupDocRef(groupId) {
  return db.collection('groups').doc(groupId);
}

async function getGroup(groupId) {
  const snapshot = await groupDocRef(groupId).get();
  if (!snapshot.exists) fail('not-found', 'Group not found');
  return { id: snapshot.id, ...snapshot.data() };
}

async function getMember(groupId, uid) {
  const snapshot = await groupDocRef(groupId).collection('members').doc(uid).get();
  return snapshot.exists ? snapshot.data() : null;
}

function assertRole(member, roles, message) {
  if (!member || !roles.includes(member.role)) {
    fail('permission-denied', message || 'Insufficient group role');
  }
  return member;
}

async function requireRole(groupId, uid, roles, message) {
  const member = await getMember(groupId, uid);
  return assertRole(member, roles, message);
}

async function isMemberUid(groupId, uid, group) {
  const member = await getMember(groupId, uid);
  return Boolean(member) || Boolean(group && Array.isArray(group.memberUids) && group.memberUids.includes(uid));
}

function addActivity(batch, groupId, fields) {
  const id = crypto.randomUUID();
  batch.set(groupDocRef(groupId).collection('activity').doc(id), {
    id,
    actorUid: fields.actorUid,
    actorName: fields.actorName,
    kind: fields.kind,
    summary: fields.summary,
    createdAt: fields.createdAt || Date.now(),
  });
}

async function commitActivity(groupId, fields) {
  const batch = db.batch();
  addActivity(batch, groupId, fields);
  await batch.commit();
}

function addGroupMember(batch, group, groupId, uid, displayName, role, invitedBy, now) {
  const memberRef = groupDocRef(groupId).collection('members').doc(uid);
  batch.set(memberRef, {
    uid,
    displayName,
    role,
    joinedAt: now,
    invitedBy: invitedBy || null,
  });
  const uids = Array.isArray(group.memberUids) ? group.memberUids : [];
  if (!uids.includes(uid)) {
    batch.update(groupDocRef(groupId), {
      memberUids: FieldValue.arrayUnion(uid),
      memberCount: FieldValue.increment(1),
      updatedAt: now,
    });
  }
}

function revokePendingInvitations(batch, groupId, uid) {
  let query = db.collection('invitations').where('groupId', '==', groupId).where('status', '==', 'pending');
  if (uid) query = query.where('inviteeUid', '==', uid);
  return query.get().then((snapshot) => {
    snapshot.docs.forEach((doc) => {
      batch.update(doc.ref, { status: 'revoked', updatedAt: Date.now() });
    });
  });
}

function deleteReservations(batch, query) {
  return query.get().then((snapshot) => {
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    return snapshot;
  });
}

async function deleteMatchingDocs(query, batchSize = 400) {
  while (true) {
    const snapshot = await query.limit(batchSize).get();
    if (snapshot.empty) return;
    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

function reservationQuery(groupId, uid) {
  let query = db.collection('uploadReservations').where('groupId', '==', groupId);
  if (uid) query = query.where('uid', '==', uid);
  return query;
}

function bucket() {
  return storage.bucket();
}

function reservationObjectPath(groupId, reservationId) {
  return `groups/${groupId}/files/${reservationId}`;
}

function newObjectPath(groupId) {
  return reservationObjectPath(groupId, crypto.randomUUID());
}

async function deleteStorageObject(objectPath) {
  try {
    await bucket().file(objectPath).delete();
  } catch (error) {
    if (error && error.code !== 404) throw error;
  }
}

async function moveStorageObject(sourcePath, destinationPath) {
  const source = bucket().file(sourcePath);
  const [exists] = await source.exists();
  if (!exists) fail('failed-precondition', 'Stored file object is missing');
  await source.copy(bucket().file(destinationPath));
  await deleteStorageObject(sourcePath);
}

async function findFileByPath(groupId, path) {
  const snapshot = await groupDocRef(groupId)
    .collection('files')
    .where('path', '==', path)
    .limit(1)
    .get();
  return snapshot.empty ? null : snapshot.docs[0];
}

async function filePathsInGroup(groupId) {
  const snapshot = await groupDocRef(groupId).collection('files').get();
  return new Set(snapshot.docs.map((doc) => doc.data().path).filter((path) => typeof path === 'string'));
}

function descendantQuery(groupId, path) {
  const prefix = `${path}/`;
  return groupDocRef(groupId)
    .collection('files')
    .where('path', '>=', prefix)
    .where('path', '<', `${prefix}\uffff`);
}

function normalizeSettings(current, provided) {
  const settings = { ...current };
  for (const key of Object.keys(provided)) {
    if (key === 'defaultRole') {
      if (provided[key] !== 'member' && provided[key] !== 'admin') {
        fail('invalid-argument', 'defaultRole must be member or admin');
      }
    } else if (typeof provided[key] !== 'boolean') {
      fail('invalid-argument', `${key} must be a boolean`);
    }
    settings[key] = provided[key];
  }
  // Keep requireApproval meaningful: it only applies to member requests.
  if (settings.requireApproval) settings.allowMemberRequests = true;
  if (!settings.allowMemberRequests) settings.requireApproval = false;
  return {
    allowMemberInvites: Boolean(settings.allowMemberInvites),
    requireApproval: Boolean(settings.requireApproval),
    defaultRole: settings.defaultRole === 'admin' ? 'admin' : 'member',
    allowMemberRequests: Boolean(settings.allowMemberRequests),
  };
}

async function assertInviteeExists(uid) {
  try {
    await adminAuth.getUser(uid);
  } catch (error) {
    if (error && error.code === 'auth/user-not-found') {
      fail('not-found', 'Invitee does not exist');
    }
    throw error;
  }
}

function createInvitation(batch, fields) {
  const id = crypto.randomUUID();
  const now = fields.createdAt || Date.now();
  batch.set(db.collection('invitations').doc(id), {
    id,
    groupId: fields.groupId,
    groupName: fields.groupName,
    inviterUid: fields.inviterUid,
    inviterName: fields.inviterName,
    inviteeUid: fields.inviteeUid,
    role: fields.role,
    status: 'pending',
    createdAt: now,
    expiresAt: now + INVITATION_TTL_MS,
    updatedAt: now,
  });
  return id;
}

async function pendingInvitationExists(groupId, inviteeUid) {
  const snapshot = await db
    .collection('invitations')
    .where('groupId', '==', groupId)
    .where('inviteeUid', '==', inviteeUid)
    .where('status', '==', 'pending')
    .limit(1)
    .get();
  return !snapshot.empty;
}

async function pendingJoinRequestExists(groupId, requesterUid) {
  const snapshot = await db
    .collection('joinRequests')
    .where('groupId', '==', groupId)
    .where('requesterUid', '==', requesterUid)
    .where('status', '==', 'pending')
    .limit(1)
    .get();
  return !snapshot.empty;
}

async function getInvitation(invitationId) {
  const snapshot = await db.collection('invitations').doc(invitationId).get();
  if (!snapshot.exists) fail('not-found', 'Invitation not found');
  return snapshot.data();
}

async function getJoinRequest(requestId) {
  const snapshot = await db.collection('joinRequests').doc(requestId).get();
  if (!snapshot.exists) fail('not-found', 'Join request not found');
  return snapshot.data();
}

/**
 * Stage 0 identity probe. Kept intentionally unchanged inside the emulator:
 * it returns the UID from the verified callable context and ignores payload
 * fields, without any database, Storage, or external side effects.
 */
exports.emulatorIdentityProbe = emulatorOnly('emulatorIdentityProbe', (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Authentication required');
  }
  return { uid: request.auth.uid, emulator: true };
});

exports.groupCreate = emulatorOnly('groupCreate', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const name = requireGroupName(input.name);
  const description = input.description == null
    ? ''
    : requireString(input.description, 'description', { allowEmpty: true });
  const groupId = crypto.randomUUID();
  const now = Date.now();
  const groupRef = groupDocRef(groupId);
  const batch = db.batch();

  batch.set(groupRef, {
    id: groupId,
    name,
    description,
    ownerUid: actor.uid,
    ownerName: actor.name,
    createdAt: now,
    updatedAt: now,
    memberUids: [actor.uid],
    memberCount: 1,
    settings: {
      allowMemberInvites: false,
      requireApproval: false,
      defaultRole: 'member',
      allowMemberRequests: false,
    },
    usedBytes: 0,
    totalFiles: 0,
    storageBytesLimit: STORAGE_BYTES_LIMIT,
    maxFileBytes: MAX_FILE_BYTES,
    version: 1,
  });
  batch.set(groupRef.collection('members').doc(actor.uid), {
    uid: actor.uid,
    displayName: actor.name,
    role: 'owner',
    joinedAt: now,
    invitedBy: null,
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'group_created',
    summary: `${actor.name} created the group ${name}`,
    createdAt: now,
  });
  await batch.commit();
  return { groupId };
});

exports.groupRename = emulatorOnly('groupRename', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const name = requireGroupName(input.name);
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin']);
  await groupDocRef(groupId).update({ name, updatedAt: Date.now() });
  return { groupId, name };
});

exports.groupDelete = emulatorOnly('groupDelete', async (request) => {
  const actor = requireActor(request);
  const groupId = requireGroupId(inputOf(request));
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner']);

  const groupRef = groupDocRef(groupId);
  await bucket().deleteFiles({ prefix: `groups/${groupId}/`, force: true });
  await deleteMatchingDocs(groupRef.collection('members'));
  await deleteMatchingDocs(groupRef.collection('files'));
  await deleteMatchingDocs(groupRef.collection('activity'));
  await deleteMatchingDocs(db.collection('invitations').where('groupId', '==', groupId));
  await deleteMatchingDocs(db.collection('joinRequests').where('groupId', '==', groupId));
  await deleteMatchingDocs(db.collection('uploadReservations').where('groupId', '==', groupId));
  await groupRef.delete();
  return { deleted: true };
});

exports.groupUpdateSettings = emulatorOnly('groupUpdateSettings', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  if (!input.settings || typeof input.settings !== 'object' || Array.isArray(input.settings)) {
    fail('invalid-argument', 'settings must be an object');
  }
  const allowedKeys = ['allowMemberInvites', 'requireApproval', 'defaultRole', 'allowMemberRequests'];
  const provided = {};
  for (const key of Object.keys(input.settings)) {
    if (!allowedKeys.includes(key)) fail('invalid-argument', `Unknown setting: ${key}`);
    provided[key] = input.settings[key];
  }
  const group = await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner']);
  const settings = normalizeSettings(group.settings || {}, provided);
  await groupDocRef(groupId).update({ settings, updatedAt: Date.now() });
  return { settings };
});

exports.groupInvite = emulatorOnly('groupInvite', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const inviteeUid = requireString(input.inviteeUid, 'inviteeUid');
  const role = requireString(input.role, 'role');
  if (role !== 'member' && role !== 'admin') {
    fail('invalid-argument', 'role must be member or admin');
  }
  if (inviteeUid === actor.uid) {
    fail('invalid-argument', 'You cannot invite yourself');
  }

  const group = await getGroup(groupId);
  const member = await getMember(groupId, actor.uid);
  if (!member) fail('permission-denied', 'Group membership required');
  if (member.role === 'member') {
    fail('permission-denied', 'Members must request to join instead of inviting');
  }
  if (member.role !== 'owner' && member.role !== 'admin') {
    fail('permission-denied', 'Insufficient group role');
  }
  await assertInviteeExists(inviteeUid);
  if (await isMemberUid(groupId, inviteeUid, group)) {
    fail('failed-precondition', 'That user is already a member');
  }
  if (await pendingInvitationExists(groupId, inviteeUid)) {
    fail('already-exists', 'A pending invitation already exists for that user');
  }

  const now = Date.now();
  const batch = db.batch();
  const invitationId = createInvitation(batch, {
    groupId,
    groupName: group.name,
    inviterUid: actor.uid,
    inviterName: actor.name,
    inviteeUid,
    role,
    createdAt: now,
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'invitation_created',
    summary: `${actor.name} invited ${inviteeUid} to ${group.name}`,
    createdAt: now,
  });
  await batch.commit();
  return { invitationId };
});

function serializeInvitation(snapshot) {
  return { id: snapshot.id, ...snapshot.data() };
}

exports.groupListInvitations = emulatorOnly('groupListInvitations', async (request) => {
  const actor = requireActor(request);
  const groupId = requireGroupId(inputOf(request));
  await getGroup(groupId);
  if (!await getMember(groupId, actor.uid)) {
    fail('permission-denied', 'Group membership required');
  }
  const snapshot = await db.collection('invitations').where('groupId', '==', groupId).get();
  const invitations = snapshot.docs
    .map(serializeInvitation)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { invitations };
});

exports.invitationListMine = emulatorOnly('invitationListMine', async (request) => {
  const actor = requireActor(request);
  const [inviteeSnapshot, inviterSnapshot] = await Promise.all([
    db.collection('invitations').where('inviteeUid', '==', actor.uid).get(),
    db.collection('invitations').where('inviterUid', '==', actor.uid).get(),
  ]);
  const byId = new Map();
  for (const snapshot of [...inviteeSnapshot.docs, ...inviterSnapshot.docs]) {
    if (!byId.has(snapshot.id)) byId.set(snapshot.id, serializeInvitation(snapshot));
  }
  const invitations = [...byId.values()]
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { invitations };
});

exports.invitationAccept = emulatorOnly('invitationAccept', async (request) => {
  const actor = requireActor(request);
  const invitationId = requireString(inputOf(request).invitationId, 'invitationId');
  const invitation = await getInvitation(invitationId);
  if (invitation.inviteeUid !== actor.uid) {
    fail('permission-denied', 'Only the invitee can accept this invitation');
  }
  if (invitation.status !== 'pending') {
    fail('failed-precondition', 'Invitation is no longer pending');
  }
  const now = Date.now();
  if (typeof invitation.expiresAt === 'number' && now > invitation.expiresAt) {
    fail('failed-precondition', 'Invitation has expired');
  }
  const group = await getGroup(invitation.groupId);
  const memberSnapshot = await groupDocRef(invitation.groupId).collection('members').doc(actor.uid).get();
  const inMemberUids = Array.isArray(group.memberUids) && group.memberUids.includes(actor.uid);
  const batch = db.batch();
  if (!memberSnapshot.exists) {
    addGroupMember(
      batch,
      group,
      invitation.groupId,
      actor.uid,
      actor.name,
      invitation.role,
      invitation.inviterUid,
      now
    );
  } else if (!inMemberUids) {
    batch.update(groupDocRef(invitation.groupId), {
      memberUids: FieldValue.arrayUnion(actor.uid),
      memberCount: FieldValue.increment(1),
      updatedAt: now,
    });
  }
  batch.update(db.collection('invitations').doc(invitationId), {
    status: 'accepted',
    updatedAt: now,
  });
  if (!memberSnapshot.exists) {
    addActivity(batch, invitation.groupId, {
      actorUid: actor.uid,
      actorName: actor.name,
      kind: 'member_joined',
      summary: `${actor.name} joined ${group.name}`,
      createdAt: now,
    });
  }
  await batch.commit();
  return { groupId: invitation.groupId };
});

exports.invitationRespond = emulatorOnly('invitationRespond', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const invitationId = requireString(input.invitationId, 'invitationId');
  if (input.accept !== false) {
    fail('invalid-argument', 'Use invitationAccept to accept an invitation');
  }
  const invitation = await getInvitation(invitationId);
  if (invitation.inviteeUid !== actor.uid) {
    fail('permission-denied', 'Only the invitee can respond to this invitation');
  }
  if (invitation.status !== 'pending') {
    fail('failed-precondition', 'Invitation is no longer pending');
  }
  const now = Date.now();
  const batch = db.batch();
  batch.update(db.collection('invitations').doc(invitationId), {
    status: 'rejected',
    updatedAt: now,
  });
  addActivity(batch, invitation.groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'invitation_rejected',
    summary: `${actor.name} rejected an invitation to ${invitation.groupName}`,
    createdAt: now,
  });
  await batch.commit();
  return { status: 'rejected' };
});

exports.invitationRevoke = emulatorOnly('invitationRevoke', async (request) => {
  const actor = requireActor(request);
  const invitationId = requireString(inputOf(request).invitationId, 'invitationId');
  const invitation = await getInvitation(invitationId);
  let allowed = invitation.inviterUid === actor.uid;
  if (!allowed) {
    const member = await getMember(invitation.groupId, actor.uid);
    allowed = Boolean(member && (member.role === 'owner' || member.role === 'admin'));
  }
  if (!allowed) fail('permission-denied', 'Not allowed to revoke this invitation');
  if (invitation.status !== 'pending') {
    fail('failed-precondition', 'Invitation is no longer pending');
  }
  const now = Date.now();
  const batch = db.batch();
  batch.update(db.collection('invitations').doc(invitationId), {
    status: 'revoked',
    updatedAt: now,
  });
  addActivity(batch, invitation.groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'invitation_revoked',
    summary: `${actor.name} revoked an invitation to ${invitation.groupName}`,
    createdAt: now,
  });
  await batch.commit();
  return { status: 'revoked' };
});

exports.groupRequestJoin = emulatorOnly('groupRequestJoin', async (request) => {
  const actor = requireActor(request);
  const groupId = requireGroupId(inputOf(request));
  const group = await getGroup(groupId);
  if (await isMemberUid(groupId, actor.uid, group)) {
    fail('failed-precondition', 'You are already a member of this group');
  }
  if (!group.settings || group.settings.allowMemberRequests !== true) {
    fail('permission-denied', 'This group is not accepting member requests');
  }
  if (await pendingJoinRequestExists(groupId, actor.uid)) {
    fail('already-exists', 'A pending join request already exists');
  }

  const now = Date.now();
  const requestId = crypto.randomUUID();
  const batch = db.batch();
  batch.set(db.collection('joinRequests').doc(requestId), {
    id: requestId,
    groupId,
    groupName: group.name,
    requesterUid: actor.uid,
    requesterName: actor.name,
    status: 'pending',
    createdAt: now,
    resolvedAt: null,
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'join_requested',
    summary: `${actor.name} requested to join ${group.name}`,
    createdAt: now,
  });
  await batch.commit();
  return { requestId };
});

exports.groupResolveJoin = emulatorOnly('groupResolveJoin', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const requestId = requireString(input.requestId, 'requestId');
  if (typeof input.approve !== 'boolean') {
    fail('invalid-argument', 'approve must be a boolean');
  }
  const joinRequest = await getJoinRequest(requestId);
  const group = await getGroup(joinRequest.groupId);
  await requireRole(joinRequest.groupId, actor.uid, ['owner', 'admin']);
  if (joinRequest.status !== 'pending') {
    fail('failed-precondition', 'Join request is no longer pending');
  }

  const now = Date.now();
  const batch = db.batch();
  const joinRef = db.collection('joinRequests').doc(requestId);
  if (input.approve) {
    if (await isMemberUid(joinRequest.groupId, joinRequest.requesterUid, group)) {
      fail('failed-precondition', 'Requester is already a member');
    }
    if (await pendingInvitationExists(joinRequest.groupId, joinRequest.requesterUid)) {
      fail('already-exists', 'A pending invitation already exists for the requester');
    }
    const role = group.settings && group.settings.defaultRole === 'admin' ? 'admin' : 'member';
    const invitationId = createInvitation(batch, {
      groupId: joinRequest.groupId,
      groupName: group.name,
      inviterUid: actor.uid,
      inviterName: actor.name,
      inviteeUid: joinRequest.requesterUid,
      role,
      createdAt: now,
    });
    batch.update(joinRef, { status: 'approved', resolvedAt: now });
    addActivity(batch, joinRequest.groupId, {
      actorUid: actor.uid,
      actorName: actor.name,
      kind: 'join_request_approved',
      summary: `${actor.name} approved ${joinRequest.requesterName}'s join request`,
      createdAt: now,
    });
    await batch.commit();
    return { status: 'approved', invitationId };
  }

  batch.update(joinRef, { status: 'denied', resolvedAt: now });
  addActivity(batch, joinRequest.groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'join_request_denied',
    summary: `${actor.name} denied ${joinRequest.requesterName}'s join request`,
    createdAt: now,
  });
  await batch.commit();
  return { status: 'denied' };
});

async function cleanupMemberAccess(batch, group, groupId, uid, now) {
  const groupRef = groupDocRef(groupId);
  const uids = Array.isArray(group.memberUids) ? group.memberUids : [];
  if (uids.includes(uid)) {
    batch.update(groupRef, {
      memberUids: FieldValue.arrayRemove(uid),
      memberCount: FieldValue.increment(-1),
      updatedAt: now,
    });
  }
  batch.delete(groupRef.collection('members').doc(uid));
  await revokePendingInvitations(batch, groupId, uid);
  await deleteReservations(batch, reservationQuery(groupId, uid));
}

exports.groupRemoveMember = emulatorOnly('groupRemoveMember', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const targetUid = requireString(input.targetUid, 'targetUid');
  const group = await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin']);
  if (targetUid === group.ownerUid) {
    fail('permission-denied', 'The group owner cannot be removed');
  }
  const target = await getMember(groupId, targetUid);
  if (actor.uid !== group.ownerUid && target && target.role === 'admin') {
    fail('permission-denied', 'Only the owner can remove an admin');
  }
  if (!target && !(group.memberUids || []).includes(targetUid)) {
    fail('not-found', 'Member not found');
  }

  const now = Date.now();
  const batch = db.batch();
  await cleanupMemberAccess(batch, group, groupId, targetUid, now);
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'member_removed',
    summary: `${actor.name} removed ${targetUid} from ${group.name}`,
    createdAt: now,
  });
  await batch.commit();
  return { removed: true };
});

exports.groupChangeRole = emulatorOnly('groupChangeRole', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const targetUid = requireString(input.targetUid, 'targetUid');
  const role = requireString(input.role, 'role');
  if (role !== 'member' && role !== 'admin') {
    fail('invalid-argument', 'role must be member or admin');
  }
  const group = await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner']);
  if (targetUid === group.ownerUid) {
    fail('permission-denied', 'The owner role cannot be changed');
  }
  const target = await getMember(groupId, targetUid);
  if (!target) fail('not-found', 'Member not found');

  const now = Date.now();
  const batch = db.batch();
  batch.update(groupDocRef(groupId).collection('members').doc(targetUid), { role });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'role_changed',
    summary: `${actor.name} changed ${targetUid}'s role to ${role}`,
    createdAt: now,
  });
  await batch.commit();
  return { role };
});

exports.groupLeave = emulatorOnly('groupLeave', async (request) => {
  const actor = requireActor(request);
  const groupId = requireGroupId(inputOf(request));
  const group = await getGroup(groupId);
  const member = await getMember(groupId, actor.uid);
  if (!member) fail('permission-denied', 'You are not a member of this group');
  if (group.ownerUid === actor.uid) {
    fail('failed-precondition', 'The owner must transfer ownership before leaving');
  }

  const now = Date.now();
  const batch = db.batch();
  await cleanupMemberAccess(batch, group, groupId, actor.uid, now);
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'member_left',
    summary: `${actor.name} left ${group.name}`,
    createdAt: now,
  });
  await batch.commit();
  return { left: true };
});

exports.groupTransferOwner = emulatorOnly('groupTransferOwner', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const newOwnerUid = requireString(input.newOwnerUid, 'newOwnerUid');
  const group = await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner']);
  if (newOwnerUid === group.ownerUid) {
    fail('invalid-argument', 'That user is already the owner');
  }
  const target = await getMember(groupId, newOwnerUid);
  if (!target) fail('failed-precondition', 'The new owner must be a group member');

  const now = Date.now();
  const groupRef = groupDocRef(groupId);
  const batch = db.batch();
  batch.update(groupRef.collection('members').doc(actor.uid), { role: 'admin' });
  batch.update(groupRef.collection('members').doc(newOwnerUid), { role: 'owner' });
  batch.update(groupRef, {
    ownerUid: newOwnerUid,
    ownerName: target.displayName || newOwnerUid,
    updatedAt: now,
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'ownership_transferred',
    summary: `${actor.name} transferred ownership of ${group.name} to ${newOwnerUid}`,
    createdAt: now,
  });
  await batch.commit();
  return { ownerUid: newOwnerUid };
});

exports.groupCreateFolder = emulatorOnly('groupCreateFolder', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const parentPath = requirePath(input.parentPath, 'parentPath');
  const name = requireFileName(input.name);
  const path = joinPath(parentPath, name);
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin', 'member']);
  if (parentPath) {
    const parentDoc = await findFileByPath(groupId, parentPath);
    if (!parentDoc || parentDoc.data().isDir !== true) {
      fail('failed-precondition', 'Parent folder does not exist');
    }
  }
  if (await findFileByPath(groupId, path)) {
    fail('already-exists', 'An item already exists at that path');
  }

  const now = Date.now();
  const fileId = crypto.randomUUID();
  const batch = db.batch();
  batch.set(groupDocRef(groupId).collection('files').doc(fileId), {
    id: fileId,
    path,
    name,
    parentPath,
    isDir: true,
    size: 0,
    checksum: null,
    storagePath: null,
    uploadedBy: actor.uid,
    createdAt: now,
    updatedAt: now,
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'folder_created',
    summary: `${actor.name} created folder ${path}`,
    createdAt: now,
  });
  await batch.commit();
  return { fileId, path };
});

exports.groupRenameFile = emulatorOnly('groupRenameFile', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const path = requirePath(input.path, 'path');
  const newName = requireFileName(input.newName, 'newName');
  if (!path) fail('invalid-argument', 'path is required');
  const newPath = joinPath(parentOf(path), newName);
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin', 'member']);
  const doc = await findFileByPath(groupId, path);
  if (!doc) fail('not-found', 'Item not found');
  if (newPath !== path && (await findFileByPath(groupId, newPath))) {
    fail('already-exists', 'An item already exists at that path');
  }

  const now = Date.now();
  const data = doc.data();
  let storagePath = data.storagePath || null;
  if (!data.isDir && data.storagePath) {
    storagePath = newObjectPath(groupId);
    await moveStorageObject(data.storagePath, storagePath);
  }
  await doc.ref.update({
    path: newPath,
    name: newName,
    parentPath: parentOf(newPath),
    storagePath,
    updatedAt: now,
  });
  await commitActivity(groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'file_renamed',
    summary: `${actor.name} renamed ${path} to ${newPath}`,
    createdAt: now,
  });
  return { path: newPath };
});

exports.groupDeleteFile = emulatorOnly('groupDeleteFile', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const path = requirePath(input.path, 'path');
  if (!path) fail('invalid-argument', 'path is required');
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin', 'member']);
  const doc = await findFileByPath(groupId, path);
  if (!doc) fail('not-found', 'Item not found');

  const descendants = await descendantQuery(groupId, path).get();
  const docs = [doc, ...descendants.docs];
  const removedPaths = docs.map((entry) => entry.data().path);
  const objectPaths = docs
    .map((entry) => entry.data().storagePath)
    .filter((value) => typeof value === 'string' && value);
  let reclaimedBytes = 0;
  let deletedFiles = 0;
  docs.forEach((entry) => {
    const data = entry.data();
    if (!data.isDir) {
      reclaimedBytes += typeof data.size === 'number' ? data.size : 0;
      deletedFiles += 1;
    }
  });

  const now = Date.now();
  const batch = db.batch();
  docs.forEach((entry) => batch.delete(entry.ref));
  const groupRef = groupDocRef(groupId);
  batch.update(groupRef, {
    usedBytes: FieldValue.increment(-reclaimedBytes),
    totalFiles: FieldValue.increment(-deletedFiles),
    updatedAt: now,
  });
  const reservations = await reservationQuery(groupId).get();
  reservations.docs.forEach((entry) => {
    if (removedPaths.includes(entry.data().path)) batch.delete(entry.ref);
  });
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'file_deleted',
    summary: `${actor.name} deleted ${path}`,
    createdAt: now,
  });
  await batch.commit();
  for (const objectPath of objectPaths) {
    await deleteStorageObject(objectPath);
  }
  return { deleted: true };
});

exports.groupMoveFile = emulatorOnly('groupMoveFile', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const source = requirePath(input.source, 'source');
  const destination = requirePath(input.destination, 'destination');
  if (!source || !destination || source === destination) {
    fail('invalid-argument', 'source and destination must be different non-empty paths');
  }
  await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin', 'member']);
  const doc = await findFileByPath(groupId, source);
  if (!doc) fail('not-found', 'Item not found');
  if (await findFileByPath(groupId, destination)) {
    fail('already-exists', 'An item already exists at the destination');
  }
  const destinationParent = parentOf(destination);
  if (destinationParent) {
    const parentDoc = await findFileByPath(groupId, destinationParent);
    if (!parentDoc || parentDoc.data().isDir !== true) {
      fail('failed-precondition', 'Destination parent folder does not exist');
    }
  }

  const now = Date.now();
  const data = doc.data();
  let storagePath = data.storagePath || null;
  if (!data.isDir && data.storagePath) {
    storagePath = newObjectPath(groupId);
    await moveStorageObject(data.storagePath, storagePath);
  }

  const batch = db.batch();
  batch.update(doc.ref, {
    path: destination,
    name: baseOf(destination),
    parentPath: destinationParent,
    storagePath,
    updatedAt: now,
  });
  if (data.isDir) {
    const descendants = await descendantQuery(groupId, source).get();
    descendants.docs.forEach((entry) => {
      const descendantPath = destination + entry.data().path.slice(source.length);
      batch.update(entry.ref, {
        path: descendantPath,
        parentPath: parentOf(descendantPath),
        updatedAt: now,
      });
    });
  }
  addActivity(batch, groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'file_moved',
    summary: `${actor.name} moved ${source} to ${destination}`,
    createdAt: now,
  });
  await batch.commit();
  return { path: destination };
});

exports.groupFilePrepare = emulatorOnly('groupFilePrepare', async (request) => {
  const actor = requireActor(request);
  const input = inputOf(request);
  const groupId = requireGroupId(input);
  const path = requirePath(input.path, 'path');
  const name = requireFileName(input.name);
  if (!path) fail('invalid-argument', 'path is required');
  const size = input.size;
  if (!Number.isInteger(size) || size <= 0 || size > MAX_FILE_BYTES) {
    fail('invalid-argument', `size must be between 1 and ${MAX_FILE_BYTES} bytes`);
  }
  const checksum = requireString(input.checksum, 'checksum');
  if (!CHECKSUM_RE.test(checksum)) {
    fail('invalid-argument', 'checksum must be 64 hexadecimal characters');
  }
  const contentType = input.contentType == null || input.contentType === ''
    ? 'application/octet-stream'
    : requireString(input.contentType, 'contentType', { max: 255 });
  const normalizedChecksum = checksum.toLowerCase();

  const group = await getGroup(groupId);
  await requireRole(groupId, actor.uid, ['owner', 'admin', 'member']);
  const limit = typeof group.storageBytesLimit === 'number' ? group.storageBytesLimit : STORAGE_BYTES_LIMIT;
  if ((group.usedBytes || 0) + size > limit) {
    fail('failed-precondition', 'Group storage quota exceeded');
  }

  const existing = await findFileByPath(groupId, path);
  if (existing && !existing.data().isDir && existing.data().checksum === normalizedChecksum) {
    return {
      reservationId: '',
      objectPath: existing.data().storagePath || '',
      finalPath: path,
      duplicate: true,
    };
  }

  const finalPath = uniquePath(path, await filePathsInGroup(groupId));
  const now = Date.now();
  const reservationId = crypto.randomUUID();
  const objectPath = reservationObjectPath(groupId, reservationId);
  await db.collection('uploadReservations').doc(reservationId).set({
    id: reservationId,
    groupId,
    uid: actor.uid,
    path: finalPath,
    name: baseOf(finalPath),
    size,
    checksum: normalizedChecksum,
    contentType,
    status: 'reserved',
    createdAt: now,
    expiresAt: now + RESERVATION_TTL_MS,
  });
  return { reservationId, objectPath, finalPath };
});

exports.groupFileMarkUploaded = emulatorOnly('groupFileMarkUploaded', async (request) => {
  const actor = requireActor(request);
  const reservationId = requireString(inputOf(request).reservationId, 'reservationId');
  const snapshot = await db.collection('uploadReservations').doc(reservationId).get();
  if (!snapshot.exists) fail('not-found', 'Upload reservation not found');
  const reservation = snapshot.data();
  if (reservation.uid !== actor.uid) {
    fail('permission-denied', 'Only the reservation owner can mark an upload as completed');
  }
  if (reservation.status !== 'reserved') {
    fail('failed-precondition', 'Upload reservation is not in reserved state');
  }
  const now = Date.now();
  if (now > reservation.expiresAt) {
    fail('failed-precondition', 'Upload reservation has expired');
  }
  await snapshot.ref.update({ status: 'uploaded', updatedAt: now });
  return { marked: true };
});

exports.groupFileFinalize = emulatorOnly('groupFileFinalize', async (request) => {
  const actor = requireActor(request);
  const reservationId = requireString(inputOf(request).reservationId, 'reservationId');
  const snapshot = await db.collection('uploadReservations').doc(reservationId).get();
  if (!snapshot.exists) fail('not-found', 'Upload reservation not found');
  const reservation = snapshot.data();
  if (reservation.uid !== actor.uid) {
    fail('permission-denied', 'Only the reservation owner can finalize an upload');
  }
  if (reservation.status !== 'uploaded') {
    fail('failed-precondition', 'Upload reservation must be marked as uploaded before finalizing');
  }
  const now = Date.now();
  if (now > reservation.expiresAt) {
    fail('failed-precondition', 'Upload reservation has expired');
  }

  const objectPath = reservationObjectPath(reservation.groupId, reservationId);
  let bytes;
  try {
    [bytes] = await bucket().file(objectPath).download();
  } catch (error) {
    if (error && (error.code === 404 || /not found/i.test(error.message || ''))) {
      fail('failed-precondition', 'Uploaded object is missing');
    }
    throw error;
  }
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  if (checksum !== String(reservation.checksum || '').toLowerCase()) {
    fail('failed-precondition', 'Uploaded bytes do not match the reserved checksum');
  }

  const groupRef = groupDocRef(reservation.groupId);
  const groupSnapshot = await groupRef.get();
  if (!groupSnapshot.exists) fail('not-found', 'Group not found');
  const finalPath = reservation.path;
  if (await findFileByPath(reservation.groupId, finalPath)) {
    fail('already-exists', 'An item already exists at the reserved path');
  }
  const fileId = crypto.randomUUID();
  const batch = db.batch();
  batch.set(groupRef.collection('files').doc(fileId), {
    id: fileId,
    path: finalPath,
    name: baseOf(finalPath),
    parentPath: parentOf(finalPath),
    isDir: false,
    size: reservation.size,
    checksum,
    storagePath: objectPath,
    uploadedBy: actor.uid,
    createdAt: now,
    updatedAt: now,
  });
  batch.update(groupRef, {
    usedBytes: FieldValue.increment(reservation.size),
    totalFiles: FieldValue.increment(1),
    updatedAt: now,
  });
  batch.update(snapshot.ref, { status: 'finalized' });
  addActivity(batch, reservation.groupId, {
    actorUid: actor.uid,
    actorName: actor.name,
    kind: 'file_uploaded',
    summary: `${actor.name} uploaded ${finalPath}`,
    createdAt: now,
  });
  await batch.commit();
  return { fileId, path: finalPath };
});

exports.groupUploadCancel = emulatorOnly('groupUploadCancel', async (request) => {
  const actor = requireActor(request);
  const reservationId = requireString(inputOf(request).reservationId, 'reservationId');
  const snapshot = await db.collection('uploadReservations').doc(reservationId).get();
  if (!snapshot.exists) fail('not-found', 'Upload reservation not found');
  const reservation = snapshot.data();
  if (reservation.uid !== actor.uid) {
    fail('permission-denied', 'Only the reservation owner can cancel an upload');
  }
  if (reservation.status === 'finalized') {
    fail('failed-precondition', 'A finalized upload cannot be cancelled');
  }
  if (reservation.status === 'reserved' || reservation.status === 'uploaded') {
    await deleteStorageObject(reservationObjectPath(reservation.groupId, reservationId));
  }
  await snapshot.ref.update({ status: 'cancelled' });
  return { cancelled: true };
});
