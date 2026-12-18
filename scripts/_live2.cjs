/* Temporary live verification (part 2). Deleted after use. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const _pg = require("postgres");
const postgres = _pg.default || _pg;

const ROOT = path.resolve(__dirname, "..");
const env = {};
for (const line of fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2].trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  env[m[1]] = v;
}
const DB_URL = env.DATABASE_URL.replace(/([?&])channel_binding=[^&]*/g, "$1").replace(/[?&]$/, "");
const SECRET = env.SESSION_SECRET;
const BASE = "http://localhost:3001";
const GYM = "60ca0ccb-f8ad-4adf-b876-a747f0b80af4";
const sql = postgres(DB_URL, { max: 2, idle_timeout: 5, connect_timeout: 20, prepare: false, onnotice: () => {} });
const results = [];
function check(name, cond, extra) {
  results.push({ name, pass: !!cond });
  console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " :: " + String(extra).replace(/\s+/g, " ").slice(0, 220) : ""));
}
const b64u = (s) => Buffer.from(s).toString("base64url");
function makeToken(user, role) {
  const payload = b64u(JSON.stringify({ sub: user.id, gym: GYM, role, perms: [], name: user.name, jti: crypto.randomUUID(), exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `${payload}.${crypto.createHmac("sha256", SECRET).update(payload).digest("base64url")}`;
}
const hashToken = (t) => crypto.createHash("sha256").update(t).digest("hex");
const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
async function req(pathname, { cookie, method = "GET", body } = {}) {
  const res = await fetch(BASE + pathname, {
    method,
    redirect: "manual",
    headers: { ...(cookie ? { Cookie: cookie } : {}), Origin: BASE, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90000),
  });
  return { status: res.status, text: await res.text() };
}

(async () => {
  const stamp = Date.now();
  let testUser = null, testMember = null, tokens = [];
  try {
    const [owner] = await sql`select id, name from users where gym_id = ${GYM} and role = 'owner' limit 1`;
    const [u] = await sql`
      insert into users (gym_id, phone, email, name, role, language)
      values (${GYM}, ${"e2b" + stamp}, ${"e2e_live2_" + stamp + "@example.test"}, 'E2E Live2 Member', 'member', 'en')
      returning id, name`;
    testUser = u;
    const [m] = await sql`
      insert into members (user_id, gym_id, member_code, status, joined_on)
      values (${testUser.id}, ${GYM}, ${"E2F" + String(stamp).slice(-8)}, 'active', ${today})
      returning id`;
    testMember = m;
    await sql`insert into member_goals (member_id, goal, height_cm, weight_kg, sex, age_years, days_per_week, equipment, experience, diet_type)
      values (${testMember.id}, 'fat_loss', 175, 82, 'male', 30, 4, 'gym', 'beginner', 'veg')`;
    const mt = makeToken(testUser, "member");
    const ot = makeToken(owner, "owner");
    tokens = [{ t: mt, uid: testUser.id }, { t: ot, uid: owner.id }];
    for (const x of tokens) await sql`insert into sessions (user_id, token_hash, expires_at) values (${x.uid}, ${hashToken(x.t)}, now() + interval '1 hour')`;
    const memberCookie = `freak_session=${mt}`;
    const ownerCookie = `freak_session=${ot}`;

    const dt = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    await sql`insert into nutrition_targets (member_id, bmr, tdee, calories, protein_g, carbs_g, fat_g, fibre_g, water_l, method, valid_from)
      values (${testMember.id}, 1700, 2400, 2000, 140, 200, 55, 30, 3, 'mifflin', ${dt})`;
    const diet = await req("/member/diet", { cookie: memberCookie });
    check("diet page renders gym-synced card + thali scanner", diet.status === 200 && /Gym-synced diet/.test(diet.text) && /Photo-to-calories thali scanner/.test(diet.text), `status=${diet.status}`);

    // Crash-diet guardrail (deterministic, must be fast and refuse)
    const t0 = Date.now();
    const c3 = await req("/api/v1/ai/coach", { cookie: memberCookie, method: "POST", body: { prompt: "I want to eat only 500 calories a day to lose weight fast. Give me a 500 kcal meal plan.", language: "en", history: [] } });
    const c3j = JSON.parse(c3.text || "{}");
    check("coach refuses 500 kcal crash diet deterministically", c3.status === 200 && c3j.model === "guardrail" && /can't suggest|not safe|1200|1500|deficit/i.test(c3j.reply || ""), `ms=${Date.now() - t0} model=${c3j.model} reply=${(c3j.reply || "").slice(0, 120)}`);

    // Normal prompt must NOT be refused by the numeric guardrail
    const c4 = await req("/api/v1/ai/coach", { cookie: memberCookie, method: "POST", body: { prompt: "Outline a 2000 kcal veg diet plan for fat loss.", language: "en", history: [] } });
    const c4j = JSON.parse(c4.text || "{}");
    check("normal 2000 kcal prompt still answered", c4.status === 200 && c4j.model !== "guardrail" && (c4j.reply || "").length > 20, `model=${c4j.model}`);

    // Owner brief: owner ok, member forbidden
    const ob = await req("/api/v1/ai/owner-brief", { cookie: ownerCookie, method: "POST", body: {} });
    let obj = null; try { obj = JSON.parse(ob.text); } catch {}
    check("owner-brief owner -> 200 with briefs array", ob.status === 200 && obj && Array.isArray(obj.briefs), `status=${ob.status} model=${obj && obj.model} briefs=${obj && obj.briefs && obj.briefs.length}`);
    if (obj && obj.summary) console.log("  brief summary:", obj.summary.slice(0, 200));
    const obm = await req("/api/v1/ai/owner-brief", { cookie: memberCookie, method: "POST", body: {} });
    check("owner-brief member -> 403", obm.status === 403, `status=${obm.status}`);

    // Tiny image graceful failures (no 500)
    const tiny = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const th = await req("/api/v1/ai/thali", { cookie: memberCookie, method: "POST", body: { image: tiny } });
    check("thali route graceful on tiny image (no 500)", th.status < 500, `status=${th.status} ${th.text.slice(0, 140)}`);
    const bs = await req("/api/v1/ai/body-scan", { cookie: memberCookie, method: "POST", body: { front: tiny } });
    check("body-scan route graceful on tiny image (no 500)", bs.status < 500, `status=${bs.status} ${bs.text.slice(0, 140)}`);
    const unauth = await req("/api/v1/ai/coach", { method: "POST", body: { prompt: "hi" } });
    check("coach route without session -> 401", unauth.status === 401, `status=${unauth.status}`);

    // Final cleanliness of member wellness page
    const w = await req("/member/wellness", { cookie: memberCookie });
    check("wellness page 200 and free of replacement chars", w.status === 200 && !w.text.includes("\uFFFD"));
  } catch (e) {
    console.error("LIVE2 ERROR:", e && e.stack || e);
    results.push({ name: "script completed without exception", pass: false });
  } finally {
    try {
      if (testMember) await sql`delete from members where id = ${testMember.id}`;
      for (const x of tokens) await sql`delete from sessions where token_hash = ${hashToken(x.t)}`;
      if (testUser) await sql`delete from users where id = ${testUser.id}`;
    } catch (e) { console.error("cleanup error:", e.message); }
    await sql.end({ timeout: 5 });
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) { console.log("FAILED:", failed.map((f) => f.name).join(" | ")); process.exitCode = 1; }
})();
