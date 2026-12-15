import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: string,
  keylen: number
) => Promise<Buffer>;

const KEY_LEN = 64;

/** Format: scrypt$<salt hex>$<hash hex> */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, KEY_LEN);
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

/** Runs a real scrypt verification against a throwaway hash so missing/
 *  malformed stored hashes take the same time as a genuine check. */
export async function verifyPasswordDummy(password: string): Promise<boolean> {
  const salt = "0".repeat(32);
  const hash = await scrypt(password, salt, KEY_LEN);
  return timingSafeEqual(hash, Buffer.alloc(KEY_LEN));
}

export async function verifyPassword(
  password: string,
  stored: string | null | undefined
): Promise<boolean> {
  if (!stored) return verifyPasswordDummy(password);
  const [algo, salt, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hashHex) return verifyPasswordDummy(password);
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, salt, expected.length || KEY_LEN);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
