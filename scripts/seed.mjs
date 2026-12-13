import postgres from "postgres";
import { randomBytes, scryptSync } from "node:crypto";
import { loadEnv } from "./env.mjs";

loadEnv();

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing (.env.local me daalo)");
  process.exit(1);
}

const ownerEmail = (process.env.OWNER_EMAIL ?? "").toLowerCase();
const ownerPassword = process.env.OWNER_PASSWORD ?? "";
const ownerPhone = (process.env.OWNER_PHONE ?? "").replace(/\D/g, "").slice(-10);
const ownerName = process.env.OWNER_NAME ?? "Gym Owner";
const gymName = process.env.GYM_NAME ?? "THE FREAK GYM";

if (!ownerEmail || !ownerPassword) {
  console.error("OWNER_EMAIL aur OWNER_PASSWORD env me chahiye");
  process.exit(1);
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });

try {
  await sql.begin(async (tx) => {
    let [gym] = await tx`select id from gyms order by created_at limit 1`;
    if (!gym) {
      [gym] = await tx`insert into gyms (name) values (${gymName}) returning id`;
    }

    const [branch] = await tx`select id from branches where gym_id = ${gym.id} limit 1`;
    if (!branch) {
      await tx`insert into branches (gym_id, name, address)
               values (${gym.id}, ${"Main Branch"}, ${"Sadar, Jabalpur"})`;
    }

    const existing = await tx`select id from users where email = ${ownerEmail} limit 1`;
    let ownerId;
    if (existing.length) {
      ownerId = existing[0].id;
      await tx`update users set password_hash = ${hashPassword(ownerPassword)},
               name = ${ownerName}, role = 'owner', gym_id = ${gym.id}, is_active = true
               where id = ${ownerId}`;
    } else {
      const inserted = await tx`insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
        values (${gym.id}, ${ownerEmail}, ${ownerPhone || null}, ${ownerName}, 'owner',
                ${hashPassword(ownerPassword)}, now())
        returning id`;
      ownerId = inserted[0].id;
    }

    await tx`update gyms set owner_id = ${ownerId}, name = ${gymName} where id = ${gym.id}`;

    // Demo member account (demo@thefreakgym.in / Demo@1234) — one-tap demo login.
    const demoEmail = "demo@thefreakgym.in";
    const [demoExisting] = await tx`select id from users where email = ${demoEmail} limit 1`;
    if (!demoExisting.length) {
      await tx`insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
                values (${gym.id}, ${demoEmail}, ${"9876543210"}, ${"Demo Member"}, 'member',
                        ${hashPassword("Demo@1234")}, now())`;
    }

    // Demo owner account (demo-owner@thefreakgym.in / Demo@1234) — owner panel demo.
    const demoOwnerEmail = "demo-owner@thefreakgym.in";
    const [demoOwnerExisting] = await tx`select id from users where email = ${demoOwnerEmail} limit 1`;
    if (!demoOwnerExisting.length) {
      await tx`insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
                values (${gym.id}, ${demoOwnerEmail}, ${"9630947917"}, ${"Demo Owner"}, 'owner',
                        ${hashPassword("Demo@1234")}, now())`;
    }
  });
  console.log("✓ seed complete (gym, branch, owner, demo member)");
} finally {
  await sql.end();
}
