import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { IdeRealtimeEvent } from './ide-realtime-bus';
import { getFirebaseAuth, getFirebaseDb } from './firebase';
import { handleFirestoreError, OperationType } from './firestore-errors';
import {
  inferLanguageFromPath,
  isSafeFlutterFilePath,
  pathToFileDocId,
  type WorkspaceFileNode,
} from './workspace-files';

export interface CloudWorkspace {
  id: string;
  ownerId: string;
  name: string;
  presetId: string;
  targetStateManagement: 'riverpod' | 'bloc';
  activeFilePath: string;
  pubspecYaml: string;
  fileCount: number;
  lastAuditScore: number;
  updatedAtMs: number;
}

export interface CloudOAuthConnection {
  id: string;
  ownerId: string;
  connectorName: string;
  clientId: string;
  endpointUrl: string;
  scopes: string;
  status: 'healthy' | 'needs_reauth' | 'revoked';
  lastProbeSummary: string;
  updatedAtMs: number;
}

export interface CloudQualityReport {
  id: string;
  ownerId: string;
  workspaceId: string;
  workspaceName: string;
  overallScore: number;
  dartErrors: number;
  dartWarnings: number;
  pubspecHealth: number;
  complianceScore: number;
  summaryMarkdown: string;
  createdAtMs: number;
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function sanitizeClientDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_');
  return (cleaned || `id_${Date.now()}`).slice(0, 120);
}

export function subscribeUserWorkspaces(
  uid: string,
  onData: (workspaces: CloudWorkspace[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, 'workspaces'), where('ownerId', '==', uid), limit(30));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudWorkspace[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? 'Flutter Workspace'),
          presetId: String(data.presetId ?? 'custom'),
          targetStateManagement: data.targetStateManagement === 'bloc' ? 'bloc' : 'riverpod',
          activeFilePath: String(data.activeFilePath ?? 'lib/main.dart'),
          pubspecYaml: String(data.pubspecYaml ?? ''),
          fileCount: Number(data.fileCount ?? 0),
          lastAuditScore: Number(data.lastAuditScore ?? 0),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'workspaces', getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeWorkspaceFiles(
  workspaceId: string,
  onData: (files: WorkspaceFileNode[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const path = `workspaces/${workspaceId}/files`;
  const q = query(collection(db, 'workspaces', workspaceId, 'files'), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const files: WorkspaceFileNode[] = snapshot.docs.map((d) => {
        const data = d.data();
        const filePath = String(data.path ?? 'lib/main.dart');
        return {
          id: d.id,
          path: filePath,
          content: String(data.content ?? ''),
          language:
            data.language === 'yaml' || data.language === 'md'
              ? data.language
              : inferLanguageFromPath(filePath),
        };
      });
      files.sort((a, b) => a.path.localeCompare(b.path));
      onData(files);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path, getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCloudWorkspaceBatch(input: {
  uid: string;
  name: string;
  presetId: string;
  targetStateManagement: 'riverpod' | 'bloc';
  activeFilePath: string;
  pubspecYaml: string;
  files: WorkspaceFileNode[];
  lastAuditScore: number;
}): Promise<string> {
  const db = getFirebaseDb();
  const workspaceId = sanitizeClientDocId(`ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
  const validFiles = input.files.filter((f) => isSafeFlutterFilePath(f.path)).slice(0, 100);
  const activePath =
    validFiles.find((f) => f.path === input.activeFilePath)?.path ??
    validFiles[0]?.path ??
    'lib/main.dart';

  const batch = writeBatch(db);
  const wsRef = doc(db, 'workspaces', workspaceId);
  batch.set(wsRef, {
    ownerId: input.uid,
    name: input.name.trim().slice(0, 120) || 'MOMKEN Workspace',
    presetId: input.presetId.slice(0, 64) || 'custom',
    targetStateManagement: input.targetStateManagement,
    activeFilePath: activePath.slice(0, 200),
    pubspecYaml: input.pubspecYaml.slice(0, 65536),
    fileCount: validFiles.length,
    lastAuditScore: Math.max(0, Math.min(100, Math.round(input.lastAuditScore))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const f of validFiles) {
    const fileId = sanitizeClientDocId(f.id || pathToFileDocId(f.path));
    const fileRef = doc(db, 'workspaces', workspaceId, 'files', fileId);
    batch.set(fileRef, {
      ownerId: input.uid,
      workspaceId,
      path: f.path.slice(0, 200),
      content: f.content.slice(0, 131072),
      language: inferLanguageFromPath(f.path),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return workspaceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`, getFirebaseAuth().currentUser);
  }
}

export async function saveCloudWorkspaceSnapshot(input: {
  uid: string;
  workspaceId: string;
  name: string;
  presetId: string;
  targetStateManagement: 'riverpod' | 'bloc';
  activeFilePath: string;
  pubspecYaml: string;
  files: WorkspaceFileNode[];
  knownCloudFileIds: string[];
  lastAuditScore: number;
}): Promise<void> {
  const db = getFirebaseDb();
  const validFiles = input.files.filter((f) => isSafeFlutterFilePath(f.path)).slice(0, 100);
  const activePath =
    validFiles.find((f) => f.path === input.activeFilePath)?.path ??
    validFiles[0]?.path ??
    'lib/main.dart';

  const batch = writeBatch(db);
  const wsRef = doc(db, 'workspaces', input.workspaceId);
  batch.update(wsRef, {
    name: input.name.trim().slice(0, 120) || 'MOMKEN Workspace',
    presetId: input.presetId.slice(0, 64) || 'custom',
    targetStateManagement: input.targetStateManagement,
    activeFilePath: activePath.slice(0, 200),
    pubspecYaml: input.pubspecYaml.slice(0, 65536),
    fileCount: validFiles.length,
    lastAuditScore: Math.max(0, Math.min(100, Math.round(input.lastAuditScore))),
    updatedAt: serverTimestamp(),
  });

  const existingSet = new Set(input.knownCloudFileIds);
  const nextIds = new Set<string>();

  for (const f of validFiles) {
    const fileId = sanitizeClientDocId(f.id || pathToFileDocId(f.path));
    nextIds.add(fileId);
    const fileRef = doc(db, 'workspaces', input.workspaceId, 'files', fileId);

    if (existingSet.has(fileId)) {
      batch.update(fileRef, {
        path: f.path.slice(0, 200),
        content: f.content.slice(0, 131072),
        language: inferLanguageFromPath(f.path),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(fileRef, {
        ownerId: input.uid,
        workspaceId: input.workspaceId,
        path: f.path.slice(0, 200),
        content: f.content.slice(0, 131072),
        language: inferLanguageFromPath(f.path),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const oldId of existingSet) {
    if (!nextIds.has(oldId)) {
      batch.delete(doc(db, 'workspaces', input.workspaceId, 'files', oldId));
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${input.workspaceId}`, getFirebaseAuth().currentUser);
  }
}

export async function deleteCloudWorkspace(workspaceId: string, knownFileIds: string[]): Promise<void> {
  const db = getFirebaseDb();
  try {
    const batch = writeBatch(db);
    for (const fid of knownFileIds.slice(0, 100)) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'files', fid));
    }
    batch.delete(doc(db, 'workspaces', workspaceId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}`, getFirebaseAuth().currentUser);
  }
}

export async function saveCloudOAuthConnection(
  uid: string,
  payload: {
    connectionId: string;
    connectorName: string;
    clientId: string;
    endpointUrl: string;
    scopes: string;
    status: 'healthy' | 'needs_reauth' | 'revoked';
    lastProbeSummary: string;
    isUpdate?: boolean;
  }
): Promise<void> {
  const db = getFirebaseDb();
  const safeConnId = sanitizeClientDocId(payload.connectionId);
  const path = `users/${uid}/oauthConnections/${safeConnId}`;
  const ref = doc(db, 'users', uid, 'oauthConnections', safeConnId);

  try {
    if (payload.isUpdate) {
      await updateDoc(ref, {
        connectorName: payload.connectorName.slice(0, 100) || 'ChatGPT Mobile',
        clientId: sanitizeClientDocId(payload.clientId),
        endpointUrl: payload.endpointUrl.slice(0, 300),
        scopes: payload.scopes.slice(0, 160) || 'mcp:tools',
        status: payload.status,
        lastProbeSummary: payload.lastProbeSummary.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        connectorName: payload.connectorName.slice(0, 100) || 'ChatGPT Mobile',
        clientId: sanitizeClientDocId(payload.clientId),
        endpointUrl: payload.endpointUrl.slice(0, 300),
        scopes: payload.scopes.slice(0, 160) || 'mcp:tools',
        status: payload.status,
        lastProbeSummary: payload.lastProbeSummary.slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      payload.isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      path,
      getFirebaseAuth().currentUser
    );
  }
}

export function subscribeOAuthConnections(
  uid: string,
  onData: (items: CloudOAuthConnection[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const path = `users/${uid}/oauthConnections`;
  const q = query(collection(db, 'users', uid, 'oauthConnections'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list: CloudOAuthConnection[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          connectorName: String(data.connectorName ?? 'ChatGPT Mobile'),
          clientId: String(data.clientId ?? ''),
          endpointUrl: String(data.endpointUrl ?? ''),
          scopes: String(data.scopes ?? ''),
          status:
            data.status === 'needs_reauth' || data.status === 'revoked' ? data.status : 'healthy',
          lastProbeSummary: String(data.lastProbeSummary ?? ''),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path, getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCloudQualityReport(
  uid: string,
  payload: {
    workspaceId: string;
    workspaceName: string;
    overallScore: number;
    dartErrors: number;
    dartWarnings: number;
    pubspecHealth: number;
    complianceScore: number;
    summaryMarkdown: string;
  }
): Promise<string> {
  const db = getFirebaseDb();
  const reportId = sanitizeClientDocId(`rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${uid}/qualityReports/${reportId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'qualityReports', reportId), {
      ownerId: uid,
      workspaceId: sanitizeClientDocId(payload.workspaceId || 'local_workspace'),
      workspaceName: payload.workspaceName.trim().slice(0, 120) || 'MOMKEN Workspace',
      overallScore: Math.max(0, Math.min(100, Math.round(payload.overallScore))),
      dartErrors: Math.max(0, Math.min(10000, Math.round(payload.dartErrors))),
      dartWarnings: Math.max(0, Math.min(10000, Math.round(payload.dartWarnings))),
      pubspecHealth: Math.max(0, Math.min(100, Math.round(payload.pubspecHealth))),
      complianceScore: Math.max(0, Math.min(100, Math.round(payload.complianceScore))),
      summaryMarkdown: payload.summaryMarkdown.slice(0, 32768) || '# Empty Report',
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, getFirebaseAuth().currentUser);
  }
}

export function subscribeQualityReports(
  uid: string,
  onData: (reports: CloudQualityReport[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const path = `users/${uid}/qualityReports`;
  const q = query(collection(db, 'users', uid, 'qualityReports'), limit(20));

  return onSnapshot(
    q,
    (snap) => {
      const items: CloudQualityReport[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          workspaceId: String(data.workspaceId ?? ''),
          workspaceName: String(data.workspaceName ?? 'Flutter Workspace'),
          overallScore: Number(data.overallScore ?? 0),
          dartErrors: Number(data.dartErrors ?? 0),
          dartWarnings: Number(data.dartWarnings ?? 0),
          pubspecHealth: Number(data.pubspecHealth ?? 0),
          complianceScore: Number(data.complianceScore ?? 0),
          summaryMarkdown: String(data.summaryMarkdown ?? ''),
          createdAtMs: timestampToMs(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path, getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteCloudQualityReport(uid: string, reportId: string): Promise<void> {
  const db = getFirebaseDb();
  const safeId = sanitizeClientDocId(reportId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'qualityReports', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/qualityReports/${safeId}`, getFirebaseAuth().currentUser);
  }
}

export async function saveCloudIdeEvent(
  uid: string,
  workspaceId: string,
  event: IdeRealtimeEvent
): Promise<void> {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const safeEvtId = sanitizeClientDocId(event.eventId);
  const path = `workspaces/${safeWsId}/ideEvents/${safeEvtId}`;
  const payloadJson = JSON.stringify(event.payload).slice(0, 32768);

  try {
    await setDoc(doc(db, 'workspaces', safeWsId, 'ideEvents', safeEvtId), {
      ownerId: uid,
      workspaceId: safeWsId,
      eventId: safeEvtId,
      seq: Math.max(0, Math.min(1000000, Math.round(event.seq))),
      channel: String(event.channel || 'default').slice(0, 80),
      type: event.type,
      status: event.status,
      payloadJson,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, getFirebaseAuth().currentUser);
  }
}

export async function updateCloudIdeEventStatus(
  workspaceId: string,
  eventId: string,
  status: 'applied' | 'dismissed'
): Promise<void> {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const safeEvtId = sanitizeClientDocId(eventId);
  const path = `workspaces/${safeWsId}/ideEvents/${safeEvtId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeWsId, 'ideEvents', safeEvtId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, getFirebaseAuth().currentUser);
  }
}

export function subscribeCloudIdeEvents(
  workspaceId: string,
  onData: (events: IdeRealtimeEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const path = `workspaces/${safeWsId}/ideEvents`;
  const q = query(collection(db, 'workspaces', safeWsId, 'ideEvents'), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const items: IdeRealtimeEvent[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        try {
          const parsedPayload = JSON.parse(String(data.payloadJson ?? '{}'));
          items.push({
            eventId: String(data.eventId ?? d.id),
            seq: Number(data.seq ?? 0),
            channel: String(data.channel ?? 'default'),
            type:
              data.type === 'code_suggestion' ||
              data.type === 'null_safety_highlight' ||
              data.type === 'performance_tip' ||
              data.type === 'ide_ack'
                ? data.type
                : 'code_suggestion',
            status:
              data.status === 'applied' || data.status === 'dismissed' ? data.status : 'pending',
            timestamp: new Date(timestampToMs(data.updatedAt)).toISOString(),
            payload: parsedPayload,
          });
        } catch {
          // Skip malformed legacy event record
        }
      }
      items.sort((a, b) => b.seq - a.seq);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path, getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface SharedProjectSnapshot {
  id: string;
  ownerId: string;
  workspaceName: string;
  targetStateManagement: 'riverpod' | 'bloc';
  overallScore: number;
  dartErrors: number;
  dartWarnings: number;
  pubspecYaml: string;
  summaryMarkdown: string;
  files: WorkspaceFileNode[];
  fileCount: number;
  createdAtMs: number;
}

function generateOpaqueSnapshotId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `snap_${hex}`;
}

export async function createSharedProjectSnapshot(
  uid: string,
  payload: {
    workspaceName: string;
    targetStateManagement: 'riverpod' | 'bloc';
    overallScore: number;
    dartErrors: number;
    dartWarnings: number;
    pubspecYaml: string;
    summaryMarkdown: string;
    files: WorkspaceFileNode[];
  }
): Promise<string> {
  const db = getFirebaseDb();
  const snapshotId = generateOpaqueSnapshotId();
  const path = `sharedSnapshots/${snapshotId}`;

  const safeFiles = payload.files
    .filter((f) => isSafeFlutterFilePath(f.path))
    .slice(0, 40)
    .map((f) => ({
      id: pathToFileDocId(f.path),
      path: f.path,
      language: inferLanguageFromPath(f.path),
      content: f.content.slice(0, 64000),
    }));

  const filesJson = JSON.stringify(safeFiles);
  if (filesJson.length > 262144) {
    throw new Error('Snapshot archive exceeds 256KB share limit. Remove large files and retry.');
  }

  try {
    await setDoc(doc(db, 'sharedSnapshots', snapshotId), {
      ownerId: uid,
      workspaceName: payload.workspaceName.trim().slice(0, 120) || 'MOMKEN Shared Snapshot',
      targetStateManagement: payload.targetStateManagement === 'bloc' ? 'bloc' : 'riverpod',
      overallScore: Math.max(0, Math.min(100, Math.round(payload.overallScore))),
      dartErrors: Math.max(0, Math.min(10000, Math.round(payload.dartErrors))),
      dartWarnings: Math.max(0, Math.min(10000, Math.round(payload.dartWarnings))),
      pubspecYaml: payload.pubspecYaml.slice(0, 65536),
      summaryMarkdown: payload.summaryMarkdown.slice(0, 32768) || '# MOMKEN Snapshot',
      filesJson,
      fileCount: safeFiles.length,
      createdAt: serverTimestamp(),
    });
    return snapshotId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, getFirebaseAuth().currentUser);
  }
}

export async function getSharedProjectSnapshot(
  snapshotId: string
): Promise<SharedProjectSnapshot | null> {
  const db = getFirebaseDb();
  const safeId = snapshotId.trim();
  if (!/^[a-zA-Z0-9_\-]{16,128}$/.test(safeId)) return null;

  try {
    const snap = await getDoc(doc(db, 'sharedSnapshots', safeId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawFiles = JSON.parse(String(data.filesJson ?? '[]')) as WorkspaceFileNode[];
    const files = Array.isArray(rawFiles)
      ? rawFiles.filter((f) => f && typeof f.path === 'string' && isSafeFlutterFilePath(f.path))
      : [];

    return {
      id: snap.id,
      ownerId: String(data.ownerId ?? ''),
      workspaceName: String(data.workspaceName ?? 'Shared Flutter Project'),
      targetStateManagement: data.targetStateManagement === 'bloc' ? 'bloc' : 'riverpod',
      overallScore: Number(data.overallScore ?? 0),
      dartErrors: Number(data.dartErrors ?? 0),
      dartWarnings: Number(data.dartWarnings ?? 0),
      pubspecYaml: String(data.pubspecYaml ?? ''),
      summaryMarkdown: String(data.summaryMarkdown ?? ''),
      files,
      fileCount: Number(data.fileCount ?? files.length),
      createdAtMs: timestampToMs(data.createdAt),
    };
  } catch {
    return null;
  }
}

export interface CloudWorkspaceRevision {
  id: string;
  ownerId: string;
  workspaceId: string;
  label: string;
  source: 'manual' | 'auto_sync' | 'mcp_patch' | 'rollback';
  activeFilePath: string;
  pubspecYaml: string;
  files: WorkspaceFileNode[];
  fileCount: number;
  overallScore: number;
  createdAtMs: number;
}

export async function saveCloudWorkspaceRevision(
  uid: string,
  workspaceId: string,
  payload: {
    label: string;
    source: 'manual' | 'auto_sync' | 'mcp_patch' | 'rollback';
    activeFilePath: string;
    pubspecYaml: string;
    files: WorkspaceFileNode[];
    overallScore: number;
  }
): Promise<string> {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const revId = sanitizeClientDocId(`rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `workspaces/${safeWsId}/revisions/${revId}`;

  const safeFiles = payload.files
    .filter((f) => isSafeFlutterFilePath(f.path))
    .slice(0, 60)
    .map((f) => ({
      id: pathToFileDocId(f.path),
      path: f.path,
      language: inferLanguageFromPath(f.path),
      content: f.content.slice(0, 64000),
    }));

  const filesJson = JSON.stringify(safeFiles);
  if (filesJson.length > 262144) {
    throw new Error('Revision exceeds 256KB Firestore checkpoint cap.');
  }

  const activePath =
    safeFiles.find((f) => f.path === payload.activeFilePath)?.path ??
    safeFiles[0]?.path ??
    'lib/main.dart';

  try {
    await setDoc(doc(db, 'workspaces', safeWsId, 'revisions', revId), {
      ownerId: uid,
      workspaceId: safeWsId,
      label: payload.label.trim().slice(0, 120) || 'Workspace Checkpoint',
      source: payload.source,
      activeFilePath: activePath.slice(0, 200),
      pubspecYaml: payload.pubspecYaml.slice(0, 65536),
      filesJson,
      fileCount: safeFiles.length,
      overallScore: Math.max(0, Math.min(100, Math.round(payload.overallScore))),
      createdAt: serverTimestamp(),
    });
    return revId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, getFirebaseAuth().currentUser);
  }
}

export function subscribeWorkspaceRevisions(
  workspaceId: string,
  onData: (revisions: CloudWorkspaceRevision[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const path = `workspaces/${safeWsId}/revisions`;
  const q = query(collection(db, 'workspaces', safeWsId, 'revisions'), limit(15));

  return onSnapshot(
    q,
    (snap) => {
      const items: CloudWorkspaceRevision[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        try {
          const rawFiles = JSON.parse(String(data.filesJson ?? '[]')) as WorkspaceFileNode[];
          const files = Array.isArray(rawFiles)
            ? rawFiles.filter((f) => f && typeof f.path === 'string' && isSafeFlutterFilePath(f.path))
            : [];
          const src = data.source;
          items.push({
            id: d.id,
            ownerId: String(data.ownerId ?? ''),
            workspaceId: String(data.workspaceId ?? safeWsId),
            label: String(data.label ?? 'Checkpoint'),
            source:
              src === 'auto_sync' || src === 'mcp_patch' || src === 'rollback' ? src : 'manual',
            activeFilePath: String(data.activeFilePath ?? files[0]?.path ?? 'lib/main.dart'),
            pubspecYaml: String(data.pubspecYaml ?? ''),
            files,
            fileCount: Number(data.fileCount ?? files.length),
            overallScore: Number(data.overallScore ?? 0),
            createdAtMs: timestampToMs(data.createdAt),
          });
        } catch {
          // Skip malformed revision
        }
      }
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path, getFirebaseAuth().currentUser);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteCloudWorkspaceRevision(
  workspaceId: string,
  revisionId: string
): Promise<void> {
  const db = getFirebaseDb();
  const safeWsId = sanitizeClientDocId(workspaceId);
  const safeRevId = sanitizeClientDocId(revisionId);
  try {
    await deleteDoc(doc(db, 'workspaces', safeWsId, 'revisions', safeRevId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${safeWsId}/revisions/${safeRevId}`,
      getFirebaseAuth().currentUser
    );
  }
}


