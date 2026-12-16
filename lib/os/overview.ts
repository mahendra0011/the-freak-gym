import { sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { todayIST } from "./membership";

export type OverviewFinance = {
  collectedToday: number;
  collectionMonth: number;
  admissionMonth: number;
  membershipDueMonth: number;
  ptDueMonth: number;
  servicePaidMonth: number;
  serviceDueMonth: number;
  expenseMonth: number;
  collectionLastMonth: number;
  admissionLastMonth: number;
  membershipDueLastMonth: number;
  ptDueLastMonth: number;
  servicePaidLastMonth: number;
  serviceDueLastMonth: number;
  expenseLastMonth: number;
  totalAdmission: number;
  totalCollected: number;
  totalMembershipDue: number;
  totalPtDue: number;
  totalServicePaid: number;
  totalServiceDue: number;
  totalExpense: number;
};

export type OverviewCalendarDay = {
  date: string;
  count: number;
  members: string[];
};

export type OwnerOverviewData = {
  today: string;
  monthLabel: string;
  monthlyCheckins: number;
  uniqueAttended: number;
  ptActive: number;
  ptExpired: number;
  ptTotal: number;
  finance: OverviewFinance;
  calendarDays: OverviewCalendarDay[];
};

export async function getOwnerOverview(gymId: string): Promise<OwnerOverviewData> {
  const today = todayIST();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [y, m] = today.split("-").map(Number);
  const lastMonthDate = new Date(Date.UTC(y, m - 2, 1));
  const lastMonthStart = lastMonthDate.toISOString().slice(0, 10);
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return withTenant(gymId, async (tx) => {
    const [attMonth, calRows, ptRows, finMonth, finAll, dueRows, expRows] =
      await Promise.all([
        tx.execute(sql`
          select
            count(*)::int as checkins,
            count(distinct a.member_id)::int as uniq
          from attendance a
          join members m on m.id = a.member_id
          where m.gym_id = ${gymId}
            and (a.check_in AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date
            and (a.check_in AT TIME ZONE 'Asia/Kolkata')::date <= ${today}::date
        `),
        tx.execute(sql`
          select
            to_char((a.check_in AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') as d,
            count(*)::int as c,
            array_agg(distinct u.name) as names
          from attendance a
          join members m on m.id = a.member_id
          join users u on u.id = m.user_id
          where m.gym_id = ${gymId}
            and (a.check_in AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date
            and (a.check_in AT TIME ZONE 'Asia/Kolkata')::date <= ${today}::date
          group by 1
          order by 1
        `),
        tx.execute(sql`
          select
            count(*) filter (where (expiry is null or expiry >= current_date) and sessions_used < sessions_total)::int as active_pt,
            count(*) filter (where expiry < current_date or sessions_used >= sessions_total)::int as expired_pt,
            count(*)::int as total_pt
          from pt_packs p
          join members m on m.id = p.member_id
          where m.gym_id = ${gymId}
        `),
        tx.execute(sql`
          select
            coalesce(sum(p.amount) filter (where (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date = ${today}::date), 0)::float8 as today_col,
            coalesce(sum(p.amount) filter (where (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as month_col,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%admission%' and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as adm_m,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%service%' and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as svc_m,
            coalesce(sum(p.amount) filter (where (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as last_col,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%admission%' and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as adm_lm,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%service%' and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (p.paid_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as svc_lm
          from payments p
          join invoices i on i.id = p.invoice_id
          where i.gym_id = ${gymId} and p.status = 'paid'
        `),
        tx.execute(sql`
          select
            coalesce(sum(p.amount), 0)::float8 as total_col,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%admission%'), 0)::float8 as adm_all,
            coalesce(sum(p.amount) filter (where coalesce(i.notes, '') ilike '%service%'), 0)::float8 as svc_all
          from payments p
          join invoices i on i.id = p.invoice_id
          where i.gym_id = ${gymId} and p.status = 'paid'
        `),
        tx.execute(sql`
          select
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') not ilike '%(PT)%' and coalesce(i.notes, '') not ilike '%service%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as mem_due_m,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%(PT)%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as pt_due_m,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%service%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${monthStart}::date), 0)::float8 as svc_due_m,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') not ilike '%(PT)%' and coalesce(i.notes, '') not ilike '%service%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as mem_due_lm,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%(PT)%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as pt_due_lm,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%service%' and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date >= ${lastMonthStart}::date and (i.issued_at AT TIME ZONE 'Asia/Kolkata')::date < ${monthStart}::date), 0)::float8 as svc_due_lm,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') not ilike '%(PT)%' and coalesce(i.notes, '') not ilike '%service%'), 0)::float8 as mem_due_all,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%(PT)%'), 0)::float8 as pt_due_all,
            coalesce(sum(d.amount) filter (where coalesce(i.notes, '') ilike '%service%'), 0)::float8 as svc_due_all
          from dues d
          join invoices i on i.id = d.invoice_id
          where i.gym_id = ${gymId} and d.status = 'pending'
        `),
        tx.execute(sql`
          select
            coalesce(sum(amount) filter (where date >= ${monthStart}::date), 0)::float8 as exp_m,
            coalesce(sum(amount) filter (where date >= ${lastMonthStart}::date and date < ${monthStart}::date), 0)::float8 as exp_lm,
            coalesce(sum(amount), 0)::float8 as exp_all
          from expenses
          where gym_id = ${gymId}
        `),
      ]);

    const aRow = (attMonth[0] ?? {}) as Record<string, unknown>;
    const pRow = (ptRows[0] ?? {}) as Record<string, unknown>;
    const fmRow = (finMonth[0] ?? {}) as Record<string, unknown>;
    const faRow = (finAll[0] ?? {}) as Record<string, unknown>;
    const dRow = (dueRows[0] ?? {}) as Record<string, unknown>;
    const eRow = (expRows[0] ?? {}) as Record<string, unknown>;

    return {
      today,
      monthLabel,
      monthlyCheckins: Number(aRow.checkins ?? 0),
      uniqueAttended: Number(aRow.uniq ?? 0),
      ptActive: Number(pRow.active_pt ?? 0),
      ptExpired: Number(pRow.expired_pt ?? 0),
      ptTotal: Number(pRow.total_pt ?? 0),
      finance: {
        collectedToday: Number(fmRow.today_col ?? 0),
        collectionMonth: Number(fmRow.month_col ?? 0),
        admissionMonth: Number(fmRow.adm_m ?? 0),
        membershipDueMonth: Number(dRow.mem_due_m ?? 0),
        ptDueMonth: Number(dRow.pt_due_m ?? 0),
        servicePaidMonth: Number(fmRow.svc_m ?? 0),
        serviceDueMonth: Number(dRow.svc_due_m ?? 0),
        expenseMonth: Number(eRow.exp_m ?? 0),
        collectionLastMonth: Number(fmRow.last_col ?? 0),
        admissionLastMonth: Number(fmRow.adm_lm ?? 0),
        membershipDueLastMonth: Number(dRow.mem_due_lm ?? 0),
        ptDueLastMonth: Number(dRow.pt_due_lm ?? 0),
        servicePaidLastMonth: Number(fmRow.svc_lm ?? 0),
        serviceDueLastMonth: Number(dRow.svc_due_lm ?? 0),
        expenseLastMonth: Number(eRow.exp_lm ?? 0),
        totalAdmission: Number(faRow.adm_all ?? 0),
        totalCollected: Number(faRow.total_col ?? 0),
        totalMembershipDue: Number(dRow.mem_due_all ?? 0),
        totalPtDue: Number(dRow.pt_due_all ?? 0),
        totalServicePaid: Number(faRow.svc_all ?? 0),
        totalServiceDue: Number(dRow.svc_due_all ?? 0),
        totalExpense: Number(eRow.exp_all ?? 0),
      },
      calendarDays: (calRows as unknown as Array<{ d: string; c: number; names: string[] | null }>).map(
        (r) => ({
          date: r.d,
          count: Number(r.c ?? 0),
          members: Array.isArray(r.names) ? r.names : [],
        })
      ),
    };
  });
}
