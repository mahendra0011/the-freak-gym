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
// Demo accounts (known published password) are created ONLY when explicitly
// requested (SEED_DEMO=true) — production seeds must never create them.
const seedDemo = process.env.SEED_DEMO === "true";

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
    if (seedDemo && !demoExisting) {
      await tx`insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
                values (${gym.id}, ${demoEmail}, ${"9876543210"}, ${"Demo Member"}, 'member',
                        ${hashPassword("Demo@1234")}, now())`;
    }

    // Demo owner account (demo-owner@thefreakgym.in / Demo@1234) — owner panel demo.
    const demoOwnerEmail = "demo-owner@thefreakgym.in";
    const [demoOwnerExisting] = await tx`select id from users where email = ${demoOwnerEmail} limit 1`;
    if (seedDemo && !demoOwnerExisting) {
      await tx`insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
                values (${gym.id}, ${demoOwnerEmail}, ${"9999999999"}, ${"Demo Owner"}, 'owner',
                        ${hashPassword("Demo@1234")}, now())
                on conflict do nothing`;
    }

    // ── Demo operational data (idempotent) ───────────────────
    const [planCount] = await tx`select count(*)::int as n from membership_plans where gym_id = ${gym.id}`;
    let planIds = [];
    if (Number(planCount.n) === 0) {
      const inserted = await tx`
        insert into membership_plans (gym_id, name, type, duration_days, price, joining_fee, gst_percent, freeze_days_allowed, bonus_days, sort_order)
        values
          (${gym.id}, ${"Monthly"}, ${"monthly"}, 30, 1500, 500, 18, 3, 0, 1),
          (${gym.id}, ${"Quarterly"}, ${"quarterly"}, 90, 4000, 500, 18, 7, 5, 2),
          (${gym.id}, ${"Yearly"}, ${"yearly"}, 365, 14000, 0, 18, 15, 30, 3)
        returning id`;
      planIds = inserted.map((r) => r.id);
    } else {
      planIds = (await tx`select id from membership_plans where gym_id = ${gym.id} order by sort_order limit 3`).map((r) => r.id);
    }

    const [batchCount] = await tx`select count(*)::int as n from batches where gym_id = ${gym.id}`;
    let batchIds = [];
    if (Number(batchCount.n) === 0) {
      const inserted = await tx`
        insert into batches (gym_id, name, timing)
        values (${gym.id}, ${"Morning Strength"}, ${"6:00 AM – 8:00 AM"}),
               (${gym.id}, ${"Evening Fat Loss"}, ${"6:00 PM – 8:00 PM"})
        returning id`;
      batchIds = inserted.map((r) => r.id);
    } else {
      batchIds = (await tx`select id from batches where gym_id = ${gym.id} limit 2`).map((r) => r.id);
    }

    const demoMembers = [
      { name: "Rahul Verma", phone: "9425100001", plan: 0, start: -20, days: 30 },
      { name: "Priya Sharma", phone: "9425100002", plan: 1, start: -60, days: 90 },
      { name: "Amit Patel", phone: "9425100003", plan: 0, start: -35, days: 30 },
      { name: "Sneha Jain", phone: "9425100004", plan: 2, start: -120, days: 365 },
      { name: "Vikram Singh", phone: "9425100005", plan: 0, start: -5, days: 30 },
      { name: "Neha Gupta", phone: "9425100006", plan: 1, start: -80, days: 90 },
      { name: "Arjun Yadav", phone: "9425100007", plan: 0, start: -40, days: 30 },
      { name: "Kavita Mishra", phone: "9425100008", plan: 0, start: -3, days: 30 },
    ];

    let seq = 1;
    const ensureMember = async (userId, name, phone, joinedOn, planIdx, endOffset, status) => {
      const code = `FRK-${String(seq).padStart(4, "0")}`;
      seq += 1;
      const [existing] = await tx`select id from members where gym_id = ${gym.id} and member_code = ${code} limit 1`;
      if (existing) return existing.id;
      const [m] = await tx`
        insert into members (user_id, gym_id, branch_id, member_code, status, joined_on, batch_id, source)
        values (${userId}, ${gym.id}, ${branch.id}, ${code}, ${status}, ${joinedOn}::date,
                ${batchIds[seq % Math.max(1, batchIds.length)] ?? null}, ${"walk-in"})
        on conflict (gym_id, member_code) do nothing
        returning id`;
      if (!m) return null;
      if (planIdx != null && planIds[planIdx]) {
        const [p] = await tx`select price, duration_days from membership_plans where id = ${planIds[planIdx]}`;
        await tx`
          insert into subscriptions (member_id, plan_id, "start", "end", status, auto_renew)
          values (${m.id}, ${planIds[planIdx]}, ${joinedOn}::date,
                  (${joinedOn}::date + ${Number(p.duration_days)}::int), ${status}, true)`;
        const total = Number(p.price);
        const gst = Math.round(total * 0.18);
        const [inv] = await tx`
          insert into invoices (gym_id, member_id, invoice_no, items_json, subtotal, discount, gst, total, status)
          values (${gym.id}, ${m.id}, ${`INV-${code}-1`},
                  ${JSON.stringify([{ label: "Membership", amount: total }])}::jsonb,
                  ${total}, 0, ${gst}, ${total + gst}, ${"paid"})
          returning id`;
        await tx`
          insert into payments (invoice_id, member_id, amount, mode, txn_id, status, received_by)
          values (${inv.id}, ${m.id}, ${total + gst}, ${"upi"}, ${`demo-${m.id}`}, ${"paid"}, ${ownerId})`;
      }
      return m.id;
    };

    // Demo member account gets a real member record + active plan.
    const [demoUser] = await tx`select id from users where email = ${demoEmail} limit 1`;
    if (seedDemo && demoUser) {
      const [existingDemo] = await tx`select id from members where user_id = ${demoUser.id} limit 1`;
      if (!existingDemo) {
        const demoMemberId = await ensureMember(
          demoUser.id, "Demo Member", "9876543210", new Date().toISOString().slice(0, 10), 0, 30, "active"
        );
        if (demoMemberId) {
          await tx`
            insert into member_goals (member_id, goal, activity_level, diet_type, allergies, conditions, height_cm, weight_kg, days_per_week, equipment, experience)
            values (${demoMemberId}, ${"fat_loss"}, ${"moderate"}, ${"veg"}, ${"peanut"}, ${null}, 175, 78, 4, ${"gym"}, ${"beginner"})
            on conflict (member_id) do nothing`;
          const [ntDemo] = await tx`select id from nutrition_targets where member_id = ${demoMemberId} limit 1`;
          if (!ntDemo) {
            await tx`
              insert into nutrition_targets (member_id, bmr, tdee, calories, protein_g, carbs_g, fat_g, fibre_g, water_l, valid_from)
              values (${demoMemberId}, 1680, 2520, 2100, 150, 210, 60, 30, 3.2, current_date)`;
          }
          await tx`
            insert into body_metrics (member_id, date, weight_kg, waist_cm)
            values (${demoMemberId}, current_date - 20, 80.5, 92),
                   (${demoMemberId}, current_date - 10, 79.2, 90),
                   (${demoMemberId}, current_date, 78.0, 88)`;
        }
      }
    }

    for (let i = 0; seedDemo && i < demoMembers.length; i++) {
      const d = demoMembers[i];
      const email = `member${i + 1}@thefreakgym.in`;
      const [u] = await tx`select id from users where email = ${email} limit 1`;
      let userId = u?.id;
      if (!userId) {
        const [created] = await tx`
          insert into users (gym_id, email, phone, name, role, password_hash, phone_verified_at)
          values (${gym.id}, ${email}, ${d.phone}, ${d.name}, ${"member"}, ${hashPassword("Demo@1234")}, now())
          returning id`;
        userId = created.id;
      }
      const joined = new Date(Date.now() + d.start * 86400000).toISOString().slice(0, 10);
      const status = d.start + d.days < 0 ? "expired" : "active";
      const memberId = await ensureMember(userId, d.name, d.phone, joined, d.plan, d.days, status);
      if (!memberId) continue;
      const goal = i % 3 === 0 ? "lean_gain" : i % 3 === 1 ? "fat_loss" : "maintain";
      const diet = i % 4 === 0 ? "nonveg" : i % 4 === 1 ? "veg" : i % 4 === 2 ? "egg" : "vegan";
      await tx`
        insert into member_goals (member_id, goal, activity_level, diet_type, allergies, height_cm, weight_kg, target_weight, days_per_week, equipment, experience)
        values (${memberId}, ${goal}, ${"moderate"}, ${diet}, ${i === 0 ? "peanut" : null}, ${170 + i}, ${70 + i}, ${65 + i}, 4, ${"gym"}, ${"beginner"})
        on conflict (member_id) do nothing`;
      const [ntRow] = await tx`select id from nutrition_targets where member_id = ${memberId} limit 1`;
      if (!ntRow) {
        await tx`
          insert into nutrition_targets (member_id, bmr, tdee, calories, protein_g, carbs_g, fat_g, fibre_g, water_l, valid_from)
          values (${memberId}, 1650, 2450, 2000, 140, 200, 60, 30, 3.0, current_date)`;
      }
      // Attendance for the last few weeks (skip a few members to create churn signals).
      const [attCount] = await tx`select count(*)::int as n from attendance where member_id = ${memberId}`;
      const visitDays = i === 2 ? [] : i === 6 ? [25, 22] : [1, 3, 5, 8, 11, 15, 18];
      if (Number(attCount.n) === 0) {
        for (const offset of visitDays) {
          await tx`
            insert into attendance (member_id, branch_id, check_in, check_out, method)
            values (${memberId}, ${branch.id}, now() - ${`${offset} days`}::interval,
                    now() - ${`${offset} days`}::interval + interval '70 minutes', ${"qr"})`;
        }
      }
      // One pending due for every 3rd member.
      if (i % 3 === 2) {
        const dueNo = `INV-${memberId.slice(0, 8)}-DUE`;
        const [dueExisting] = await tx`select id from invoices where gym_id = ${gym.id} and invoice_no = ${dueNo} limit 1`;
        if (dueExisting) continue;
        const [inv] = await tx`
          insert into invoices (gym_id, member_id, invoice_no, items_json, subtotal, discount, gst, total, status)
          values (${gym.id}, ${memberId}, ${dueNo},
                  ${JSON.stringify([{ label: "Monthly renewal", amount: 1500 }])}::jsonb,
                  1500, 0, 270, 1770, ${"issued"})
          returning id`;
        await tx`
          insert into dues (invoice_id, due_date, amount, status)
          values (${inv.id}, current_date - ${i}::int, 1770, ${"pending"})`;
      }
    }

    const [leadCount] = await tx`select count(*)::int as n from leads where gym_id = ${gym.id}`;
    if (Number(leadCount.n) === 0) {
      await tx`
        insert into leads (gym_id, name, phone, source, interest, temperature, stage, follow_up_date, notes)
        values
          (${gym.id}, ${"Rohit Kumar"}, ${"9425200001"}, ${"instagram"}, ${"weight loss"}, ${"hot"}, ${"contacted"}, current_date + 1, ${"Wants evening batch"}),
          (${gym.id}, ${"Anjali Soni"}, ${"9425200002"}, ${"walk-in"}, ${"general fitness"}, ${"warm"}, ${"new"}, current_date + 2, ${"Trial booked"}),
          (${gym.id}, ${"Deepak Rai"}, ${"9425200003"}, ${"referral"}, ${"muscle gain"}, ${"hot"}, ${"trial_booked"}, current_date, ${"Friend of Rahul"})`;
    }

    const [eqCount] = await tx`select count(*)::int as n from equipment where gym_id = ${gym.id}`;
    if (Number(eqCount.n) === 0) {
      await tx`
        insert into equipment (gym_id, name, brand, purchase_date, cost, warranty_end, service_due, status)
        values
          (${gym.id}, ${"Treadmill #1"}, ${"EVAST"}, current_date - 300, 85000, current_date + 400, current_date + 6, ${"ok"}),
          (${gym.id}, ${"Smith Machine"}, ${"EVAST"}, current_date - 500, 120000, current_date + 200, current_date + 20, ${"ok"}),
          (${gym.id}, ${"Stair Climber"}, ${"Liftow"}, current_date - 700, 95000, current_date - 30, current_date - 5, ${"repair"})`;
    }

    const [lockerCount] = await tx`select count(*)::int as n from lockers where gym_id = ${gym.id}`;
    if (Number(lockerCount.n) === 0) {
      await tx`
        insert into lockers (gym_id, branch_id, number, rent, status)
        select ${gym.id}, ${branch.id}, 'L-' || lpad(g::text, 2, '0'), 300, 'free'
        from generate_series(1, 12) g`;
    }

    const [productCount] = await tx`select count(*)::int as n from products where gym_id = ${gym.id}`;
    if (Number(productCount.n) === 0) {
      await tx`
        insert into products (gym_id, name, sku, mrp, cost, gst_percent, stock, low_stock_at)
        values
          (${gym.id}, ${"Whey Protein 1kg"}, ${"WP-001"}, 3499, 2600, 18, 14, 5),
          (${gym.id}, ${"Shaker 700ml"}, ${"SH-001"}, 399, 220, 18, 3, 5),
          (${gym.id}, ${"Creatine 300g"}, ${"CR-001"}, 1199, 850, 18, 22, 5)`;
    }

    const [expenseCount] = await tx`select count(*)::int as n from expenses where gym_id = ${gym.id}`;
    if (Number(expenseCount.n) === 0) {
      await tx`
        insert into expenses (gym_id, branch_id, category, amount, date, mode, vendor, recurring_rule, created_by)
        values
          (${gym.id}, ${branch.id}, ${"Rent"}, 45000, current_date - 10, ${"upi"}, ${"Malhotra Compound"}, ${"monthly"}, ${ownerId}),
          (${gym.id}, ${branch.id}, ${"Electricity"}, 8200, current_date - 8, ${"upi"}, ${"MPEB"}, ${"monthly"}, ${ownerId}),
          (${gym.id}, ${branch.id}, ${"Salary"}, 28000, current_date - 6, ${"cash"}, ${"Staff"}, ${"monthly"}, ${ownerId}),
          (${gym.id}, ${branch.id}, ${"Maintenance"}, 4500, current_date - 3, ${"cash"}, ${"AC service"}, null, ${ownerId})`;
    }
  });
  console.log("✓ seed complete (gym, branch, owner, demo member)");
} finally {
  await sql.end();
}
