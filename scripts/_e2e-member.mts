import fs from "node:fs";
import crypto from "node:crypto";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const u = new URL(process.env.DATABASE_URL!);
u.searchParams.delete("channel_binding");
const sql = postgres(u.toString(), { max: 1, prepare: false, onnotice: () => {} });

const base = "http://127.0.0.1:3001";
const gymId = "60ca0ccb-f8ad-4adf-b876-a747f0b80af4";
const manifest = JSON.parse(fs.readFileSync(".next/server/server-reference-manifest.json", "utf8"));
const actionIds: Record<string, string> = {};
for (const [id, v] of Object.entries(manifest.node as Record<string, { filename?: string; exportedName?: string }>)) {
  if (v.filename && v.exportedName) actionIds[v.exportedName] = id;
}
function actionId(name: string): string {
  const id = actionIds[name];
  if (!id) throw new Error(`No action id for ${name}`);
  return id;
}

await sql`delete from members where user_id in (select id from users where email like 'e2e%@example.test')`;
await sql`delete from users where email like 'e2e%@example.test'`;
// Remove stale e2e challenges/cardio rows (best effort; safe patterns only).
await sql`delete from challenges where title like 'E2E Challenge e2e%'`;
await sql`delete from cardio_sessions where member_id in (select id from members where member_code like 'E_-e2e%')`;
await sql`delete from member_friends where requester_id in (select id from members where member_code like 'E_-e2e%') or addressee_id in (select id from members where member_code like 'E_-e2e%')`;

function withTimeout(): AbortSignal {
  return AbortSignal.timeout(60000);
}

const tag = `e2e${Date.now().toString(36)}`;
const created: { userIds: string[]; memberIds: string[]; challengeId?: string } = { userIds: [], memberIds: [] };

function makeToken(userId: string, name: string) {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, gym: gymId, role: "member", perms: [], name, exp: Math.floor(Date.now() / 1000) + 1800 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET!).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

async function seedMember(label: string, name: string, code: string, weightKg: number) {
  const email = `${tag}-${label}@example.test`;
  const [usr] = await sql`
    insert into users (gym_id, email, name, role, language)
    values (${gymId}, ${email}, ${name}, 'member', 'en')
    returning id`;
  created.userIds.push(usr.id);
  const [mem] = await sql`
    insert into members (user_id, gym_id, member_code, status, joined_on)
    values (${usr.id}, ${gymId}, ${code}, 'active', current_date)
    returning id`;
  created.memberIds.push(mem.id);
  await sql`
    insert into member_goals (member_id, goal, weight_kg)
    values (${mem.id}, 'maintain', ${weightKg})`;
  const token = makeToken(usr.id, name);
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  await sql`
    insert into sessions (user_id, token_hash, expires_at)
    values (${usr.id}, ${hash}, now() + interval '40 minutes')`;
  return { email, name, code, userId: usr.id, memberId: mem.id, cookie: `freak_session=${token}` };
}

let ok = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    ok++;
    console.log(`PASS ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${name}`, extra === undefined ? "" : JSON.stringify(extra).slice(0, 500));
  }
}

async function get(path: string, cookie?: string) {
  const res = await fetch(base + path, {
    headers: cookie ? { Cookie: cookie } : {},
    redirect: "manual",
    signal: withTimeout(),
  });
  const body = await res.text();
  return { status: res.status, body, location: res.headers.get("location") ?? "" };
}

async function act<T = { ok: boolean; error?: string; message?: string }>(
  path: string,
  cookie: string,
  name: string,
  args: unknown[]
): Promise<{ status: number; raw: string; data: T | null }> {
  const res = await fetch(base + path, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "Next-Action": actionId(name),
      "Content-Type": "text/plain;charset=UTF-8",
      Accept: "text/x-component",
      Origin: base,
    },
    body: JSON.stringify(args),
    signal: withTimeout(),
  });
  const raw = await res.text();
  let data: T | null = null;
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*1:(.*)$/s);
    if (m) {
      try {
        data = JSON.parse(m[1]) as T;
      } catch {
        // ignore non-JSON chunk
      }
    }
  }
  return { status: res.status, raw, data };
}

const A = await seedMember("a", "E2E Alpha", `EA-${tag}-A`, 70);
const B = await seedMember("b", "E2E Beta", `EB-${tag}-B`, 80);
const C = await seedMember("c", "E2E Gamma", `EC-${tag}-C`, 90);

try {
  // ---------- Unauthenticated redirects ----------
  for (const p of ["/member/community", "/member/inbox", "/member/challenges", "/member/workout"]) {
    const r = await get(p);
    check(`unauth ${p} redirects to login`, [301, 302, 303, 307, 308].includes(r.status) && /auth|login/.test(r.location), {
      status: r.status,
      location: r.location,
    });
  }

  // ---------- Pages render ----------
  const communityA0 = await get("/member/community", A.cookie);
  check("community page 200", communityA0.status === 200, communityA0.status);
  check("community page shows friends UI", communityA0.body.includes("Find friends") && communityA0.body.includes("Friends feed"));
  check("community page shows opt-in toggle", communityA0.body.includes("Show me on the gym leaderboard"));

  const inboxChat = await get("/member/inbox", A.cookie);
  check("inbox chat tab 200", inboxChat.status === 200, inboxChat.status);
  check("inbox chat shows tabs", inboxChat.body.includes("Gym chat") && inboxChat.body.includes("AI Coach"));
  const inboxAi = await get("/member/inbox?tab=ai", A.cookie);
  check("inbox ai tab 200", inboxAi.status === 200, inboxAi.status);
  check("inbox ai shows AI panel", inboxAi.body.includes("AI Coach") && inboxAi.body.includes("Thinking") === false && inboxAi.body.includes("Clear chat"));
  const aiPage = await get("/member/ai-coach", A.cookie);
  check("ai-coach page still 200 with unified link", aiPage.status === 200 && aiPage.body.includes("Open unified inbox"));
  const chatPage = await get("/member/chat", A.cookie);
  check("chat page still 200 with unified link", chatPage.status === 200 && chatPage.body.includes("Open unified inbox"));
  const dash = await get("/member/dashboard", A.cookie);
  check("dashboard 200 and has inbox/community nav", dash.status === 200 && dash.body.includes("/member/inbox") && dash.body.includes("/member/community"));

  const workoutA = await get("/member/workout", A.cookie);
  check("workout page 200", workoutA.status === 200, workoutA.status);
  check("workout page shows cardio GPS + manual", workoutA.body.includes("GPS tracker") && workoutA.body.includes("Manual log"));
  check("workout page has set types", workoutA.body.includes("Warm-up") && workoutA.body.includes("Drop set") && workoutA.body.includes("Superset"));
  check("workout page no replacement char", !workoutA.body.includes("\uFFFD"));

  const library = await get("/member/workout/library?q=bench", A.cookie);
  check("library page 200", library.status === 200, library.status);
  check("library shows stored instructions", library.body.includes("Setup:") && library.body.includes("Execution:"));
  check("library shows alternatives", library.body.includes("Alternatives"));
  check("library no replacement char", !library.body.includes("\uFFFD"));

  // ---------- Friends ----------
  const search = await act<Array<{ memberId: string; relation: string; name: string }>>(
    "/member/community", A.cookie, "searchMembersAction", [`EB-${tag}`]
  );
  check("search finds Beta by member code", Array.isArray(search.data) && search.data.some((c) => c.memberId === B.memberId && c.relation === "none"), search);
  const searchName = await act<Array<{ memberId: string; relation: string }>>(
    "/member/community", A.cookie, "searchMembersAction", ["E2E Beta"]
  );
  check("search finds Beta by name", Array.isArray(searchName.data) && searchName.data.some((c) => c.memberId === B.memberId));
  const searchShort = await act<unknown[]>("/member/community", A.cookie, "searchMembersAction", ["E"]);
  check("search ignores 1-char query", Array.isArray(searchShort.data) && searchShort.data.length === 0, searchShort.data);
  const searchOtherGym = await act<Array<{ memberId: string }>>("/member/community", A.cookie, "searchMembersAction", ["E2E"]);
  check("search result does not include self", Array.isArray(searchOtherGym.data) && !searchOtherGym.data.some((c) => c.memberId === A.memberId));

  const selfAdd = await act("/member/community", A.cookie, "sendFriendRequestAction", [A.memberId]);
  check("cannot friend self", selfAdd.data?.ok === false, selfAdd);

  const req = await act("/member/community", A.cookie, "sendFriendRequestAction", [B.memberId]);
  check("A sends friend request", req.data?.ok === true, req);
  const reqDup = await act("/member/community", A.cookie, "sendFriendRequestAction", [B.memberId]);
  check("duplicate request rejected", reqDup.data?.ok === false, reqDup);

  const searchB = await act<Array<{ memberId: string; relation: string }>>(
    "/member/community", B.cookie, "searchMembersAction", ["E2E Alpha"]
  );
  check("B sees incoming relation", Array.isArray(searchB.data) && searchB.data.some((c) => c.memberId === A.memberId && c.relation === "incoming"), searchB.data);

  const pendingRow = (await sql`select id from member_friends where requester_id = ${A.memberId} and addressee_id = ${B.memberId}`)[0];
  const communityB1 = await get("/member/community", B.cookie);
  check("B community page shows incoming request name", communityB1.body.includes("E2E Alpha") && communityB1.body.includes("Accept"));
  const wrongResponder = await act("/member/community", C.cookie, "respondFriendRequestAction", [pendingRow.id, true]);
  check("stranger cannot accept request", wrongResponder.data?.ok === false, wrongResponder);
  const badReq = await act("/member/community", B.cookie, "respondFriendRequestAction", ["not-a-uuid", true]);
  check("invalid request id rejected", badReq.data?.ok === false, badReq);
  const accept = await act("/member/community", B.cookie, "respondFriendRequestAction", [pendingRow.id, true]);
  check("B accepts friend request", accept.data?.ok === true, accept);
  const friendsRow = (await sql`select status from member_friends where requester_id = ${A.memberId} and addressee_id = ${B.memberId}`)[0];
  check("friendship accepted in DB", friendsRow?.status === "accepted", friendsRow);

  const already = await act("/member/community", A.cookie, "sendFriendRequestAction", [B.memberId]);
  check("cannot re-request accepted friend", already.data?.ok === false, already);

  const searchAfter = await act<Array<{ memberId: string; relation: string }>>(
    "/member/community", A.cookie, "searchMembersAction", ["E2E Beta"]
  );
  check("search shows friends relation after accept", Array.isArray(searchAfter.data) && searchAfter.data.some((c) => c.memberId === B.memberId && c.relation === "friends"), searchAfter.data);

  // C sends request to A, A declines
  const cReq = await act("/member/community", C.cookie, "sendFriendRequestAction", [A.memberId]);
  check("C sends request to A", cReq.data?.ok === true, cReq);
  const cRow = (await sql`select id from member_friends where requester_id = ${C.memberId} and addressee_id = ${A.memberId}`)[0];
  const decline = await act("/member/community", A.cookie, "respondFriendRequestAction", [cRow.id, false]);
  check("A declines C request", decline.data?.ok === true, decline);
  const declinedRow = (await sql`select status from member_friends where id = ${cRow.id}`)[0];
  check("declined status stored", declinedRow?.status === "declined", declinedRow);

  // ---------- Feed (friends only) ----------
  const postA = await act<{ ok: boolean; id?: string }>("/member/community", A.cookie, "createPostAction", ["Alpha hit a new squat PR today!"]);
  check("A creates post", postA.data?.ok === true, postA);
  const postB = await act<{ ok: boolean; id?: string }>("/member/community", B.cookie, "createPostAction", ["Beta update: 5k run done"]);
  check("B creates post", postB.data?.ok === true, postB);
  const shortPost = await act("/member/community", A.cookie, "createPostAction", ["x"]);
  check("too-short post rejected", shortPost.data?.ok === false, shortPost);
  const longPost = await act("/member/community", A.cookie, "createPostAction", ["x".repeat(501)]);
  check("too-long post rejected", longPost.data?.ok === false, longPost);
  const postC = await act("/member/community", C.cookie, "createPostAction", ["Gamma private update"]);
  check("C creates post", postC.data?.ok === true, postC);

  const feedA = await get("/member/community", A.cookie);
  check("A feed shows own post", feedA.body.includes("Alpha hit a new squat PR today!"));
  check("A feed shows friend B post", feedA.body.includes("Beta update: 5k run done"));
  check("A feed hides non-friend C post", !feedA.body.includes("Gamma private update"));
  const feedB = await get("/member/community", B.cookie);
  check("B feed shows friend A post", feedB.body.includes("Alpha hit a new squat PR today!"));
  const feedC = await get("/member/community", C.cookie);
  check("C feed hides non-friend posts", !feedC.body.includes("Alpha hit a new squat PR today!") && !feedC.body.includes("Beta update: 5k run done"));
  check("C feed shows own post", feedC.body.includes("Gamma private update"));
  const aPostRow = (await sql`select id from community_posts where member_id = ${A.memberId}`)[0];
  const delByOther = await act("/member/community", B.cookie, "deletePostAction", [aPostRow.id]);
  check("friend cannot delete A post", delByOther.data?.ok === false, delByOther);
  const delBySelf = await act("/member/community", A.cookie, "deletePostAction", [aPostRow.id]);
  check("A deletes own post", delBySelf.data?.ok === true, delBySelf);
  const feedA2 = await get("/member/community", A.cookie);
  check("deleted post disappears", !feedA2.body.includes("Alpha hit a new squat PR today!"));

  // ---------- Friend activity + remove ----------
  await sql`insert into attendance (member_id, check_in) values (${B.memberId}, now() - interval '1 day'), (${B.memberId}, now() - interval '2 days')`;
  const commActivity = await get("/member/community", A.cookie);
  check("friend activity shows visits count", commActivity.body.includes("E2E Beta") && commActivity.body.includes("2 visits"));

  // ---------- Leaderboard opt-in ----------
  await sql`insert into attendance (member_id, check_in) values (${A.memberId}, now() - interval '1 day'), (${A.memberId}, now() - interval '3 days'), (${A.memberId}, now() - interval '4 days'), (${C.memberId}, now() - interval '1 day')`;
  const optA = await act("/member/community", A.cookie, "setCommunityOptInAction", [true]);
  check("A opts in to leaderboard", optA.data?.ok === true, optA);
  const optBFalse = await act("/member/community", B.cookie, "setCommunityOptInAction", [false]);
  check("B keeps leaderboard hidden", optBFalse.data?.ok === true, optBFalse);
  const chA = await get("/member/challenges", A.cookie);
  check("challenges page 200 for A", chA.status === 200, chA.status);
  check("A sees self on leaderboard", chA.body.includes("E2E Alpha"));
  check("A does not see hidden B or C", !chA.body.includes("E2E Beta") && !chA.body.includes("E2E Gamma"));
  check("A challenges page shows toggle and visibility text", chA.body.includes("Show me on the gym leaderboard") && chA.body.includes("Visible"));
  const chB = await get("/member/challenges", B.cookie);
  check("B sees own row plus opted-in A, not hidden C", chB.body.includes("E2E Beta") && chB.body.includes("E2E Alpha") && !chB.body.includes("E2E Gamma"));
  check("B toggle shows hidden", chB.body.includes("Hidden"));
  const optInvalid = await act("/member/community", A.cookie, "setCommunityOptInAction", ["yes"]);
  check("invalid opt-in rejected", optInvalid.data?.ok === false, optInvalid);

  // ---------- Challenge join / leave ----------
  const [ch] = await sql`
    insert into challenges (gym_id, title, description, metric, starts_on, ends_on, created_by)
    values (${gymId}, ${`E2E Challenge ${tag}`}, 'Most visits wins', 'visits', current_date - 1, current_date + 5, ${A.userId})
    returning id`;
  created.challengeId = ch.id;
  const chABefore = await get("/member/challenges", A.cookie);
  check("challenge visible before join with Join button", chABefore.body.includes(`E2E Challenge ${tag}`) && chABefore.body.includes("Join challenge"));
  const joinA = await act("/member/community", A.cookie, "joinChallengeAction", [ch.id]);
  check("A joins challenge", joinA.data?.ok === true, joinA);
  const joinA2 = await act("/member/community", A.cookie, "joinChallengeAction", [ch.id]);
  check("joining twice is idempotent", joinA2.data?.ok === true, joinA2);
  const parts = await sql`select member_id from challenge_participants where challenge_id = ${ch.id}`;
  check("one participant row for A", parts.length === 1 && parts[0].member_id === A.memberId, parts);
  const chAAfter = await get("/member/challenges", A.cookie);
  check("A sees joined state with leave button and rank", chAAfter.body.includes("Leave challenge") && chAAfter.body.includes("You are on the leaderboard"), { leave: chAAfter.body.includes("Leave challenge"), joined: chAAfter.body.includes("You are on the leaderboard") });
  const chBAfter = await get("/member/challenges", B.cookie);
  check("B sees challenge with Join button (not joined)", chBAfter.body.includes("Join challenge") && !chBAfter.body.includes("Leave challenge"));
  const badJoin = await act("/member/community", A.cookie, "joinChallengeAction", ["nope"]);
  check("invalid challenge id rejected", badJoin.data?.ok === false, badJoin);
  const missingJoin = await act("/member/community", A.cookie, "joinChallengeAction", ["00000000-0000-4000-8000-000000000000"]);
  check("unknown challenge rejected", missingJoin.data?.ok === false, missingJoin);
  const leaveA = await act("/member/community", A.cookie, "leaveChallengeAction", [ch.id]);
  check("A leaves challenge", leaveA.data?.ok === true, leaveA);
  const afterLeave = await sql`select count(*)::int n from challenge_participants where challenge_id = ${ch.id} and member_id = ${A.memberId}`;
  check("participant row removed", afterLeave[0].n === 0, afterLeave);
  const chAAfterLeave = await get("/member/challenges", A.cookie);
  check("challenge shows Join again after leaving", chAAfterLeave.body.includes("Join challenge") && !chAAfterLeave.body.includes("Leave challenge"));
  const ownerCh = await get("/owner/challenges", "");
  check("owner challenges route still responds (protected)", [200, 301, 302, 303, 307, 308].includes(ownerCh.status), ownerCh.status);

  // ---------- Cardio ----------
  const cardioRun = await act<{ ok: boolean; distanceKm?: number; durationSec?: number; calories?: number }>(
    "/member/community", A.cookie, "logCardioAction", [{ activity: "run", distanceKm: 5, durationSec: 1500 }]
  );
  check("manual run saved", cardioRun.data?.ok === true && cardioRun.data.distanceKm === 5 && cardioRun.data.calories === 363, cardioRun);
  const cardioRoute = await act<{ ok: boolean; distanceKm?: number; calories?: number }>(
    "/member/community", A.cookie, "logCardioAction", [{
      activity: "cycle",
      durationSec: 3600,
      date: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
      route: [
        { lat: 12.97, lng: 77.59, t: 1000 },
        { lat: 12.98, lng: 77.59, t: 2000 },
        { lat: 12.99, lng: 77.59, t: 3000 },
      ],
    }]
  );
  check("GPS cycle saved with derived distance", cardioRoute.data?.ok === true && (cardioRoute.data.distanceKm ?? 0) > 2.2 && (cardioRoute.data.distanceKm ?? 0) < 3.0, cardioRoute);
  check("GPS cycle calories computed", (cardioRoute.data?.calories ?? 0) > 0);
  const cardioNoDist = await act("/member/community", A.cookie, "logCardioAction", [{ activity: "run", durationSec: 600 }]);
  check("manual cardio without distance rejected", cardioNoDist.data?.ok === false, cardioNoDist);
  const cardioFuture = await act("/member/community", A.cookie, "logCardioAction", [{ activity: "walk", distanceKm: 1, durationSec: 600, date: "2999-01-01" }]);
  check("future cardio date rejected", cardioFuture.data?.ok === false, cardioFuture);
  const cardioShort = await act("/member/community", A.cookie, "logCardioAction", [{ activity: "walk", distanceKm: 1, durationSec: 3 }]);
  check("too-short cardio rejected", cardioShort.data?.ok === false, cardioShort);
  const cardioHuge = await act("/member/community", A.cookie, "logCardioAction", [{ activity: "run", distanceKm: 900, durationSec: 600 }]);
  check("huge distance rejected", cardioHuge.data?.ok === false, cardioHuge);
  const cardioRows = await sql`select id, activity, distance_km, calories, route_json, date::text as date from cardio_sessions where member_id = ${A.memberId} order by created_at`;
  check("cardio rows stored in DB", cardioRows.length === 2 && cardioRows[0].distance_km === "5.00" && Array.isArray(cardioRows[1].route_json));
  const workoutAfter = await get("/member/workout", A.cookie);
  check("workout page lists recent cardio", workoutAfter.body.includes("5.00 km") && workoutAfter.body.includes("03:00 /km") && workoutAfter.body.includes("~363 kcal") && workoutAfter.body.includes("GPS"));
  const delCardioByB = await act("/member/community", B.cookie, "deleteCardioAction", [cardioRows[0].id]);
  check("B cannot delete A cardio", delCardioByB.data?.ok === false, delCardioByB);
  const delCardio = await act("/member/community", A.cookie, "deleteCardioAction", [cardioRows[0].id]);
  check("A deletes own cardio", delCardio.data?.ok === true, delCardio);
  const cardioLeft = await sql`select count(*)::int n from cardio_sessions where member_id = ${A.memberId}`;
  check("one cardio row left", cardioLeft[0].n === 1, cardioLeft);

  // ---------- Set types via logSetAction ----------
  const exName = "Barbell Bench Press";
  const warm = await act<{ ok: boolean; isPr?: boolean; suggestion?: string }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 100, reps: 5, rpe: 6, setType: "warmup" }]
  );
  check("warm-up set logged and not PR", warm.data?.ok === true && warm.data.isPr === false && /Warm-up/.test(warm.data.suggestion ?? ""), warm);
  const work1 = await act<{ ok: boolean; isPr?: boolean; suggestion?: string }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 60, reps: 8, rpe: 7, setType: "normal" }]
  );
  check("working set logged as PR (warm-up ignored)", work1.data?.ok === true && work1.data.isPr === true, work1);
  const work2 = await act<{ ok: boolean; isPr?: boolean }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 60, reps: 9, rpe: 8, setType: "normal" }]
  );
  check("equal weight not a new PR", work2.data?.ok === true && work2.data.isPr === false, work2);
  const drop = await act<{ ok: boolean }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 62.5, reps: 6, setType: "drop" }]
  );
  check("drop set logged", drop.data?.ok === true, drop);
  const superSet = await act<{ ok: boolean }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 65, reps: 5, setType: "superset" }]
  );
  check("superset set logged", superSet.data?.ok === true, superSet);
  const badType = await act<{ ok: boolean }>(
    "/member/workout", A.cookie, "logSetAction", [{ exerciseName: exName, weightKg: 65, reps: 5, setType: "bogus" }]
  );
  check("invalid set type rejected", badType.data?.ok === false, badType);
  const setRows = await sql`select set_type, is_pr, weight_kg from workout_sets where exercise_name = ${exName} and session_id in (select id from workout_sessions where member_id = ${A.memberId}) order by set_no`;
  check("set types stored with expected PR flags", setRows.length === 5 && setRows[0].set_type === "warmup" && setRows[0].is_pr === false && setRows[1].is_pr === true && setRows[2].is_pr === false && setRows[3].set_type === "drop" && setRows[4].set_type === "superset", setRows);
  const workoutSets = await get("/member/workout", A.cookie);
  check("history shows set type badges", workoutSets.body.includes("Warm-up") && workoutSets.body.includes("Drop") && workoutSets.body.includes("Superset"));

  // ---------- Offline queue code shipped to client ----------
  const staticDir = ".next/static/chunks";
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
  const jsFiles = walk(staticDir).filter((f) => f.endsWith(".js"));
  const queuePresent = jsFiles.some((f) => fs.readFileSync(f, "utf8").includes("freak-offline-sets-v1"));
  check("offline queue key shipped in client bundle", queuePresent);

  // ---------- Remove friend ----------
  const rm = await act("/member/community", A.cookie, "removeFriendAction", [B.memberId]);
  check("A removes friend B", rm.data?.ok === true, rm);
  const feedAAfterRm = await get("/member/community", A.cookie);
  check("B post hidden after unfriend", !feedAAfterRm.body.includes("Beta update: 5k run done"));
  const rmAgain = await act("/member/community", A.cookie, "removeFriendAction", [B.memberId]);
  check("removing non-friend rejected", rmAgain.data?.ok === false, rmAgain);
} finally {
  try {
    if (created.challengeId) await sql`delete from challenges where id = ${created.challengeId}`;
    for (const mid of created.memberIds) {
      await sql`delete from cardio_sessions where member_id = ${mid}`;
      await sql`delete from challenge_participants where member_id = ${mid}`;
      await sql`delete from community_posts where member_id = ${mid}`;
      await sql`delete from member_friends where requester_id = ${mid} or addressee_id = ${mid}`;
      await sql`delete from attendance where member_id = ${mid}`;
      await sql`delete from workout_sets where session_id in (select id from workout_sessions where member_id = ${mid})`;
      await sql`delete from workout_sessions where member_id = ${mid}`;
      await sql`delete from member_goals where member_id = ${mid}`;
    }
    for (const uid of created.userIds) {
      await sql`delete from sessions where user_id = ${uid}`;
      await sql`delete from members where user_id = ${uid}`;
      await sql`delete from users where id = ${uid}`;
    }
    console.log("cleanup done");
  } catch (e) {
    console.log("CLEANUP ERROR", e);
  }
  console.log(`RESULT ${ok} passed, ${fail} failed`);
  await sql.end();
  if (fail > 0) process.exitCode = 1;
}
