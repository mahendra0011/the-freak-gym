import fs from "node:fs";
import crypto from "node:crypto";
import postgres from "postgres";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).map(l => l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map(m => [m[1], m[2].trim().replace(/^["']|["']$/g, "")]));
const u = new URL(env.DATABASE_URL); u.searchParams.delete("channel_binding");
const sql = postgres(u.toString(), { max: 2, prepare: false, connect_timeout: 30, idle_timeout: 10 });
const base = "http://localhost:3005";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (p) => crypto.createHmac("sha256", env.SESSION_SECRET).update(p).digest("base64url");
const hash = (t) => crypto.createHash("sha256").update(t).digest("hex");
const issued = [];
async function mint(user) {
  const payload = b64({ sub: user.id, gym: user.gym_id, role: user.role, perms: [], name: user.name, jti: crypto.randomUUID(), exp: Math.floor(Date.now()/1000) + 3600 });
  const token = payload + "." + sign(payload);
  await sql`insert into sessions (user_id, token_hash, expires_at) values (${user.id}, ${hash(token)}, now() + interval '1 hour')`;
  issued.push(hash(token));
  return "freak_session=" + token;
}
async function timed(path, cookie) {
  const s = performance.now();
  const res = await fetch(base + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  const text = await res.text();
  console.log(`${String(res.status).padEnd(4)} ${String(Math.round(performance.now() - s)).padStart(6)}ms  ${String((text.length/1024).toFixed(0)).padStart(5)}KB  ${path}`);
}
try {
  for (let i=0;i<60;i++) { try { const r = await fetch(base + "/auth"); if (r.status < 500) break; } catch {} await new Promise(r=>setTimeout(r,300)); }
  console.log("--- public");
  await timed("/"); await timed("/"); await timed("/");
  const [owner] = await sql`select id, gym_id, role, name from users where role = 'owner' and is_active = true and gym_id is not null limit 1`;
  const oc = await mint(owner);
  console.log("--- owner");
  for (const p of ["/owner","/owner","/owner/reports","/owner/store","/owner/members","/owner/attendance","/owner/billing","/owner/leads","/owner/dues"]) await timed(p, oc);
  const [member] = await sql`select u.id, u.gym_id, u.role, u.name from users u join members m on m.user_id = u.id where u.role = 'member' and u.is_active = true and u.gym_id is not null limit 1`;
  const mc = await mint(member);
  console.log("--- member");
  for (const p of ["/member/dashboard","/member/dashboard","/member/workout","/member/membership","/member/attendance"]) await timed(p, mc);
} finally {
  for (const h of issued) await sql`delete from sessions where token_hash = ${h}`.catch(()=>{});
  console.log("cleaned temp sessions:", issued.length);
  await sql.end({ timeout: 5 });
}
