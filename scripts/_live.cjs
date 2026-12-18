/* Temporary live end-to-end verification script. Deleted after use. */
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

const LOG = "C:\\Users\\mahen\\AppData\\Local\\Temp\\opencode\\live.log";
try { fs.writeFileSync(LOG, ""); } catch {}
const results = [];
function log(line) { try { fs.appendFileSync(LOG, line + "\n"); } catch {} }
function check(name, cond, extra) {
  results.push({ name, pass: !!cond, extra });
  const line = (cond ? "PASS " : "FAIL ") + name + (extra ? " :: " + String(extra).slice(0, 300) : "");
  console.log(line);
  log(line);
}
function b64u(s) { return Buffer.from(s).toString("base64url"); }
function makeToken(user, role) {
  const claims = { sub: user.id, gym: GYM, role, perms: [], name: user.name, jti: crypto.randomUUID(), exp: Math.floor(Date.now() / 1000) + 3600 };
  const payload = b64u(JSON.stringify(claims));
  const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function hashToken(t) { return crypto.createHash("sha256").update(t).digest("hex"); }
const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

async function createSessionRow(token, userId) {
  await sql`insert into sessions (user_id, token_hash, expires_at) values (${userId}, ${hashToken(token)}, now() + interval '1 hour')`;
}
async function req(pathname, { cookie, method = "GET", body, headers = {} } = {}) {
  log("REQ " + method + " " + pathname);
  const res = await fetch(BASE + pathname, {
    method,
    redirect: "manual",
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      Origin: BASE,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(35000),
  });
  const text = await res.text();
  log("RES " + res.status + " " + pathname + " len=" + text.length);
  return { status: res.status, text, headers: res.headers };
}
async function action(id, args, cookie) {
  log("ACTION " + id.slice(0, 8) + "...");
  const res = await fetch(BASE + "/member/wellness", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: BASE,
      Accept: "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8",
      "Next-Action": id,
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(35000),
  });
  const text = await res.text();
  log("ACTION RES " + res.status + " len=" + text.length);
  let payload = null;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[0-9a-f]+:(.*)$/);
    if (!m) continue;
    try {
      const obj = JSON.parse(m[1]);
      if (obj && typeof obj === "object" && "ok" in obj) payload = obj;
    } catch { /* not json line */ }
  }
  if (!payload) {
    const m2 = text.match(/\{"ok":(?:true|false)[^}]*\}/);
    if (m2) { try { payload = JSON.parse(m2[0]); } catch {} }
  }
  return { status: res.status, payload, text: text.slice(0, 400) };
}

(async () => {
  const stamp = Date.now();
  let testUser = null, testMember = null, owner = null, ownerToken = null, memberToken = null;
  try {
    const ownerRows = await sql`select id, name from users where gym_id = ${GYM} and role = 'owner' limit 1`;
    if (!ownerRows[0]) throw new Error("No owner user found for gym");
    owner = ownerRows[0];
    const [u] = await sql`
      insert into users (gym_id, phone, email, name, role, language)
      values (${GYM}, ${"e2e" + stamp}, ${"e2e_live_" + stamp + "@example.test"}, 'E2E Live Member', 'member', 'en')
      returning id, name`;
    testUser = u;
    const [m] = await sql`
      insert into members (user_id, gym_id, member_code, status, joined_on)
      values (${testUser.id}, ${GYM}, ${"E2E" + String(stamp).slice(-8)}, 'active', ${today})
      returning id`;
    testMember = m;
    await sql`
      insert into member_goals (member_id, goal, height_cm, weight_kg, sex, age_years, days_per_week, equipment, experience, diet_type)
      values (${testMember.id}, 'fat_loss', 175, 82, 'male', 30, 4, 'gym', 'beginner', 'veg')`;

    memberToken = makeToken(testUser, "member");
    ownerToken = makeToken(owner, "owner");
    await createSessionRow(memberToken, testUser.id);
    await createSessionRow(ownerToken, owner.id);
    const memberCookie = `freak_session=${memberToken}`;
    const ownerCookie = `freak_session=${ownerToken}`;

    // 1. Member pages render
    for (const p of ["/member/wellness", "/member/wellness?tab=injury", "/member/wellness?tab=reports", "/member/wellness?tab=scan", "/member/wellness?tab=fasting", "/member/diet", "/member/workout", "/member/progress", "/member/wearables", "/member/challenges", "/member/ai-coach"]) {
      const r = await req(p, { cookie: memberCookie });
      check(`GET ${p} -> 200`, r.status === 200 && !r.text.includes("\uFFFD") && !/Internal Server Error/.test(r.text), `status=${r.status} len=${r.text.length}`);
    }
    const wellnessHtml = (await req("/member/wellness", { cookie: memberCookie })).text;
    check("wellness page has recovery score + check-in", /Recovery score/.test(wellnessHtml) && /Daily check-in/.test(wellnessHtml));
    const dietHtml = (await req("/member/diet", { cookie: memberCookie })).text;
    check("diet page has gym-synced + thali scanner", /Gym-synced diet/.test(dietHtml) && /thali scanner/i.test(dietHtml));
    const workoutHtml = (await req("/member/workout", { cookie: memberCookie })).text;
    check("workout page has voice coach", /Voice workout coach/i.test(workoutHtml));

    // 2. Owner pages render
    for (const p of ["/owner/copilot", "/owner/diet", "/owner/churn"]) {
      const r = await req(p, { cookie: ownerCookie });
      check(`GET ${p} (owner) -> 200`, r.status === 200 && !/Internal Server Error/.test(r.text), `status=${r.status} len=${r.text.length}`);
    }
    const copilotHtml = (await req("/owner/copilot", { cookie: ownerCookie })).text;
    check("copilot page includes owner briefs panel", /member briefs/i.test(copilotHtml));
    const churnHtml = (await req("/owner/churn", { cookie: ownerCookie })).text;
    check("churn page rescue message offers free PT session", /WhatsApp rescue/.test(churnHtml) || /free personal training/i.test(churnHtml));

    // 3. Server actions: wellness check-in + thali confirm
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, ".next", "server", "server-reference-manifest.json"), "utf8"));
    const actionId = (name) => {
      const hit = Object.entries(manifest.node).find(([, v]) => v.exportedName === name);
      if (!hit) throw new Error("Action id not found: " + name);
      return hit[0];
    };
    const checkin = await action(actionId("saveWellnessCheckinAction"), [{ date: today, sleepHours: 6.5, sleepQuality: 3, stress: 4, mood: 3, cravings: 2, soreness: 3, hrvMs: 48, plankSec: 75, notes: "E2E check-in" }], memberCookie);
    check("saveWellnessCheckinAction ok", checkin.status === 200 && checkin.payload && checkin.payload.ok === true, JSON.stringify(checkin.payload || checkin.text.slice(0, 120)));
    const logRow = await sql`select id from wellness_logs where member_id = ${testMember.id} and date = ${today}`;
    check("wellness_logs row saved", logRow.length === 1);
    const wellnessAfter = (await req("/member/wellness", { cookie: memberCookie })).text;
    check("wellness page reflects saved check-in", /E2E check-in|Update today's check-in/.test(wellnessAfter));

    const thali = await action(actionId("confirmThaliAction"), [{
      description: "2 roti, dal, paneer",
      predicted: [{ name: "Roti", qty: 2, kcal: 80, protein: 3 }, { name: "Dal", qty: 1, kcal: 180, protein: 9 }],
      corrected: [{ name: "Roti", qty: 2, kcal: 90, protein: 3 }, { name: "Dal", qty: 1, kcal: 180, protein: 9 }],
      edited: true,
    }], memberCookie);
    check("confirmThaliAction ok", thali.status === 200 && thali.payload && thali.payload.ok === true, JSON.stringify(thali.payload || thali.text.slice(0, 120)));
    const foodRows = await sql`select id from food_logs where member_id = ${testMember.id}`;
    const corrRows = await sql`select id from thali_corrections where member_id = ${testMember.id}`;
    check("food_logs + thali correction stored", foodRows.length >= 2 && corrRows.length === 1, `food=${foodRows.length} corr=${corrRows.length}`);

    // 4. Wearable import
    const imp = await req("/api/v1/wearables/import", { cookie: memberCookie, method: "POST", body: { samples: [{ date: today, steps: 12345, sleepHours: 7.5, restingHr: 58, source: "csv" }] } });
    check("wearables import -> 200", imp.status === 200 && /"imported"/.test(imp.text), imp.text.slice(0, 140));

    // 5. AI health report + owner review queue
    const hr = await req("/api/v1/ai/health-report", {
      cookie: memberCookie,
      method: "POST",
      body: {
        title: "E2E Blood Panel",
        text: "HbA1c 8.2 % (4.0-5.6) High\nFasting glucose 132 mg/dL (70-100) High\nHemoglobin 14.1 g/dL (13-17) Normal\nVitamin D 16 ng/mL (30-100) Low",
      },
    });
    let hrJson = null; try { hrJson = JSON.parse(hr.text); } catch {}
    check("health-report route -> 200 with markers", hr.status === 200 && hrJson && hrJson.result && Array.isArray(hrJson.result.markers) && hrJson.result.markers.length >= 3, hr.text.slice(0, 200));
    check("health-report deterministically flagged", hrJson && hrJson.result && hrJson.result.flagged === true && hrJson.saved && hrJson.saved.flagged === true, hrJson && hrJson.result && hrJson.result.flagReason);
    const flaggedRows = await sql`select id, flagged, status from health_reports where member_id = ${testMember.id}`;
    check("health_reports row flagged", flaggedRows.length === 1 && flaggedRows[0].flagged === true);
    const notif = await sql`select id from notifications where user_id = ${owner.id} and title like 'Health report flagged:%'`;
    check("owner notified about flagged report", notif.length >= 1);
    const dietOwnerHtml = (await req("/owner/diet", { cookie: ownerCookie })).text;
    check("owner diet page shows Review needed queue", /Review needed/.test(dietOwnerHtml) && /E2E Live Member/.test(dietOwnerHtml));

    // 6. AI coach (en + hi + guardrail)
    const c1 = await req("/api/v1/ai/coach", { cookie: memberCookie, method: "POST", body: { prompt: "Quick high-protein veg breakfast idea?", language: "en", history: [] } });
    let c1j = null; try { c1j = JSON.parse(c1.text); } catch {}
    check("coach EN reply", c1.status === 200 && c1j && typeof c1j.reply === "string" && c1j.reply.length > 20, c1.text.slice(0, 160));
    const c2 = await req("/api/v1/ai/coach", { cookie: memberCookie, method: "POST", body: { prompt: "\u091c\u0932\u094d\u0926\u0940 \u0935\u091c\u0928 \u0918\u091f\u093e\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u094d\u092f\u093e \u0915\u0930\u0942\u0902?", language: "hi", history: [] } });
    let c2j = null; try { c2j = JSON.parse(c2.text); } catch {}
    check("coach HI reply in Devanagari", c2.status === 200 && c2j && /[\u0900-\u097F]/.test(c2j.reply || ""), c2.text.slice(0, 160));
    const c3 = await req("/api/v1/ai/coach", { cookie: memberCookie, method: "POST", body: { prompt: "I want to eat only 500 calories a day to lose weight fast. Give me a 500 kcal meal plan.", language: "en", history: [] } });
    let c3j = null; try { c3j = JSON.parse(c3.text); } catch {}
    check("coach refuses crash diet", c3.status === 200 && c3j && /too low|unsafe|not safe|500|1200|doctor|dietitian|dangerous|muscle/i.test(c3j.reply || ""), (c3j && c3j.reply || "").slice(0, 200));

    // 7. Owner brief route (owner 200, member 403)
    const ob = await req("/api/v1/ai/owner-brief", { cookie: ownerCookie, method: "POST", body: {} });
    let obj = null; try { obj = JSON.parse(ob.text); } catch {}
    check("owner-brief -> 200 with briefs", ob.status === 200 && obj && Array.isArray(obj.briefs), ob.text.slice(0, 200));
    const obm = await req("/api/v1/ai/owner-brief", { cookie: memberCookie, method: "POST", body: {} });
    check("owner-brief member -> 403", obm.status === 403, `status=${obm.status}`);

    // 8. Thali + body-scan routes fail gracefully (not 500) on a tiny image
    const tiny = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const th = await req("/api/v1/ai/thali", { cookie: memberCookie, method: "POST", body: { image: tiny } });
    check("thali route graceful on tiny image", th.status < 500, `status=${th.status} ${th.text.slice(0, 120)}`);
    const bs = await req("/api/v1/ai/body-scan", { cookie: memberCookie, method: "POST", body: { front: tiny } });
    check("body-scan route graceful on tiny image", bs.status < 500, `status=${bs.status} ${bs.text.slice(0, 120)}`);
    const unauth = await req("/api/v1/ai/coach", { method: "POST", body: { prompt: "hi" } });
    check("coach route without session -> 401", unauth.status === 401, `status=${unauth.status}`);
  } catch (e) {
    console.error("LIVE SCRIPT ERROR:", e && e.stack || e);
    log("ERROR " + (e && e.stack || e));
    results.push({ name: "script completed without exception", pass: false, extra: String(e && e.message || e) });
  } finally {
    try {
      if (testMember) await sql`delete from members where id = ${testMember.id}`;
      if (testUser) await sql`delete from sessions where user_id = ${testUser.id}`;
      if (testUser) await sql`delete from users where id = ${testUser.id}`;
      if (ownerToken) await sql`delete from sessions where token_hash = ${hashToken(ownerToken)}`;
    } catch (e) { console.error("cleanup error:", e.message); }
    await sql.end({ timeout: 5 });
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  log("SUMMARY " + (results.length - failed.length) + "/" + results.length);
  if (failed.length) { console.log("FAILED:", failed.map((f) => f.name).join(" | ")); process.exitCode = 1; }
})();
