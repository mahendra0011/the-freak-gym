/**
 * MongoDB document sidecar (Apache-2.0 driver).
 *
 * Split of responsibility (see THREAT-MODEL.md decision):
 * - PostgreSQL (Neon) stays the system of record for everything
 *   transactional / relational: auth, tenants, members, billing,
 *   attendance, CRM, plans, permissions, settings.
 * - MongoDB holds append-only, schema-flexible document data where
 *   Postgres buys nothing: media-asset metadata (Cloudinary), raw AI
 *   artifacts (food-log / form-check payloads), wearable sample mirrors,
 *   and activity events.
 *
 * Every helper here is BEST-EFFORT: when Mongo is unconfigured or
 * unreachable they return false fast (short connect timeout + failure
 * cooldown) and never throw into the caller's request path.
 */
import { MongoClient, type Db } from "mongodb";

let client: MongoClient | null = null;
let dbPromise: Promise<Db | null> | null = null;
let unavailableUntil = 0;
let indexesEnsured = false;

const CONNECT_TIMEOUT_MS = 5_000;
const FAILURE_COOLDOWN_MS = 60_000;

function mongoUri(): string | null {
  return process.env.MONGODB_URI?.trim() || process.env.MONGO_URI?.trim() || null;
}

export function mongoConfigured(): boolean {
  return Boolean(mongoUri());
}

export async function getMongoDb(): Promise<Db | null> {
  const uri = mongoUri();
  if (!uri) return null;
  if (Date.now() < unavailableUntil) return null;
  if (!dbPromise) {
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
      connectTimeoutMS: CONNECT_TIMEOUT_MS,
    });
    dbPromise = client
      .connect()
      .then(async (c) => {
        const db = c.db();
        if (!indexesEnsured) {
          indexesEnsured = true;
          // Best-effort index creation; failures only slow queries later.
          await Promise.allSettled([
            db.collection("media_assets").createIndex({ gymId: 1, createdAt: -1 }),
            db.collection("ai_artifacts").createIndex({ gymId: 1, memberId: 1, createdAt: -1 }),
            db.collection("health_samples").createIndex({ gymId: 1, memberId: 1, date: -1 }),
            db.collection("activity_events").createIndex({ gymId: 1, createdAt: -1 }),
          ]);
        }
        return db;
      })
      .catch(() => {
        unavailableUntil = Date.now() + FAILURE_COOLDOWN_MS;
        dbPromise = null;
        client = null;
        return null;
      });
  }
  return dbPromise;
}

async function insertDoc(collection: string, doc: Record<string, unknown>): Promise<boolean> {
  try {
    const db = await getMongoDb();
    if (!db) return false;
    await db.collection(collection).insertOne({ ...doc, createdAt: new Date() });
    return true;
  } catch {
    return false;
  }
}

/** Append-only activity/audit event mirror (Postgres audit_logs stays authoritative for UI reads). */
export function logActivityEvent(input: {
  gymId: string;
  actorId?: string | null;
  action: string;
  meta?: Record<string, unknown>;
}): Promise<boolean> {
  return insertDoc("activity_events", {
    gymId: input.gymId,
    actorId: input.actorId ?? null,
    action: input.action,
    meta: input.meta ?? {},
  });
}

/** Cloudinary media metadata (Postgres stores only the URL on the owning row). */
export function saveMediaAsset(input: {
  gymId: string;
  uploadedBy?: string | null;
  kind: string;
  url: string;
  publicId?: string | null;
  bytes?: number | null;
  format?: string | null;
  width?: number | null;
  height?: number | null;
}): Promise<boolean> {
  return insertDoc("media_assets", { ...input, uploadedBy: input.uploadedBy ?? null });
}

/** Raw AI payloads (meal analyses etc.) — flexible JSON that does not belong in relational schema. */
export function saveAiArtifact(input: {
  kind: string;
  gymId: string;
  memberId?: string | null;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  return insertDoc("ai_artifacts", {
    kind: input.kind,
    gymId: input.gymId,
    memberId: input.memberId ?? null,
    payload: input.payload,
  });
}

/** Mirror of a wearable import (Postgres health_samples remains the read source). */
export function saveHealthSampleDoc(input: {
  gymId: string;
  memberId: string;
  date: string;
  source: string;
  values: Record<string, unknown>;
}): Promise<boolean> {
  return insertDoc("health_samples", { ...input });
}
