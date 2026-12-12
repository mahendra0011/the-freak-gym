export type ScheduleSlot = {
  id: string;
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
  time: string;
  className: string;
  trainer: string;
  type: "Strength" | "Cardio" | "HIIT" | "Functional";
};

export const scheduleSlots: ScheduleSlot[] = [
  { id: "m1", day: "Mon", time: "06:30 AM", className: "Compound Strength", trainer: "Vikram", type: "Strength" },
  { id: "m2", day: "Mon", time: "08:00 AM", className: "Metabolic HIIT", trainer: "Arjun", type: "HIIT" },
  { id: "m3", day: "Mon", time: "06:30 PM", className: "Hypertrophy Push", trainer: "Kabir", type: "Strength" },
  { id: "m4", day: "Mon", time: "07:45 PM", className: "Fat Burn Circuit", trainer: "Rohit", type: "Cardio" },

  { id: "t1", day: "Tue", time: "06:30 AM", className: "Kettlebell Conditioning", trainer: "Arjun", type: "Functional" },
  { id: "t2", day: "Tue", time: "08:00 AM", className: "Cardio & Core Burn", trainer: "Rohit", type: "Cardio" },
  { id: "t3", day: "Tue", time: "06:30 PM", className: "Pull & Back Power", trainer: "Vikram", type: "Strength" },
  { id: "t4", day: "Tue", time: "08:00 PM", className: "Afterburn HIIT", trainer: "Arjun", type: "HIIT" },

  { id: "w1", day: "Wed", time: "06:30 AM", className: "Leg Day Foundations", trainer: "Vikram", type: "Strength" },
  { id: "w2", day: "Wed", time: "08:00 AM", className: "Athletic Agility", trainer: "Arjun", type: "Functional" },
  { id: "w3", day: "Wed", time: "06:30 PM", className: "Shred Circuit", trainer: "Rohit", type: "HIIT" },
  { id: "w4", day: "Wed", time: "08:00 PM", className: "Endurance Engine", trainer: "Rohit", type: "Cardio" },

  { id: "th1", day: "Thu", time: "06:30 AM", className: "Upper Body Aesthetics", trainer: "Kabir", type: "Strength" },
  { id: "th2", day: "Thu", time: "08:00 AM", className: "Core & Mobility Flow", trainer: "Arjun", type: "Functional" },
  { id: "th3", day: "Thu", time: "06:30 PM", className: "HIIT & Battle Ropes", trainer: "Arjun", type: "HIIT" },

  { id: "f1", day: "Fri", time: "06:30 AM", className: "Deadlift & Posterior", trainer: "Vikram", type: "Strength" },
  { id: "f2", day: "Fri", time: "08:00 AM", className: "Sweat & Shred", trainer: "Rohit", type: "Cardio" },
  { id: "f3", day: "Fri", time: "06:30 PM", className: "Full Body Freak", trainer: "Kabir", type: "Functional" },

  { id: "sa1", day: "Sat", time: "07:00 AM", className: "Saturday Freak Circuit", trainer: "Arjun & Vikram", type: "HIIT" },
  { id: "sa2", day: "Sat", time: "09:00 AM", className: "Arms & Conditioning", trainer: "Kabir", type: "Strength" },
  { id: "sa3", day: "Sat", time: "06:00 PM", className: "Open Lifting Session", trainer: "Floor Coaches", type: "Strength" },

  { id: "su1", day: "Sun", time: "09:30 AM", className: "Mobility & Recovery", trainer: "Arjun", type: "Functional" },
  { id: "su2", day: "Sun", time: "10:30 AM", className: "Light Cardio & Stretch", trainer: "Rohit", type: "Cardio" },
];
