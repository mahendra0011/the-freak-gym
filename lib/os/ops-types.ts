/** Pure ops constants/types — safe to import from client components. */

export const CHECKLIST_ITEMS = [
  { key: "open_lights_ac", label: "Open: lights + AC on" },
  { key: "cleaning", label: "Cleaning done" },
  { key: "equipment_check", label: "Equipment check" },
  { key: "cash_opening", label: "Cash opening balance noted" },
  { key: "cash_closing", label: "Cash closing + tally" },
] as const;

export type TaskRow = {
  id: string;
  title: string;
  assigneeName: string | null;
  dueDate: string | null;
  status: string;
};

export type StaffAttendanceRow = {
  staffId: string;
  name: string;
  inAt: string | null;
  outAt: string | null;
};
