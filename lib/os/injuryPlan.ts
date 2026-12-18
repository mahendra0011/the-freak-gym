/**
 * Injury mode (pure, client-safe).
 * Given an injury area and pain level, returns exercises to avoid, safe
 * physio work, and a gradual return-to-training schedule. This is general
 * fitness guidance, not medical diagnosis - red flags tell the member when
 * to see a doctor or physio.
 */

export type InjuryArea = {
  id: string;
  label: string;
  avoidPattern: RegExp;
  avoidKeywords: string[];
};

export const INJURY_AREAS: InjuryArea[] = [
  {
    id: "knee",
    label: "Knee",
    avoidPattern: /jump|box|squat|lunge|leg press|leg extension|hack|step.?up|burpee|sprint|pistol|split squat|treadmill/i,
    avoidKeywords: ["jump", "box jump", "squat", "lunge", "leg press", "leg extension", "hack squat", "step-up", "burpee", "sprint", "pistol squat", "split squat"],
  },
  {
    id: "shoulder",
    label: "Shoulder",
    avoidPattern: /overhead|shoulder press|lateral raise|front raise|upright row|bench press|push.?up|\bdip\b|pull.?up|chin.?up|snatch|clean|throw|behind.?the.?neck/i,
    avoidKeywords: ["overhead press", "shoulder press", "lateral raise", "front raise", "upright row", "bench press", "push-up", "dip", "pull-up", "chin-up", "snatch", "clean"],
  },
  {
    id: "lower_back",
    label: "Lower back",
    avoidPattern: /deadlift|good morning|bent.?over row|barbell row|squat|kettlebell swing|hyperextension|back extension|sit.?up|russian twist|leg press|t.?bar row/i,
    avoidKeywords: ["deadlift", "good morning", "bent-over row", "barbell row", "squat", "kettlebell swing", "hyperextension", "back extension", "sit-up", "russian twist", "leg press", "t-bar row"],
  },
  {
    id: "wrist",
    label: "Wrist",
    avoidPattern: /push.?up|plank|bench press|overhead press|front squat|dip|kettlebell|wrist|handstand|barbell curl|clean/i,
    avoidKeywords: ["push-up", "plank", "bench press", "overhead press", "front squat", "dip", "kettlebell", "wrist", "handstand", "barbell curl"],
  },
  {
    id: "ankle",
    label: "Ankle",
    avoidPattern: /jump|run|sprint|hop|box|burpee|calf raise|lunge|squat|step.?up|treadmill/i,
    avoidKeywords: ["jump", "run", "sprint", "hop", "box", "burpee", "calf raise", "lunge", "squat", "step-up"],
  },
  {
    id: "elbow",
    label: "Elbow",
    avoidPattern: /curl|triceps extension|dip|pull.?up|chin.?up|push.?down|skull|close.?grip bench|preacher|kickback/i,
    avoidKeywords: ["curl", "triceps extension", "dip", "pull-up", "chin-up", "pushdown", "skull crusher", "close-grip bench", "preacher", "kickback"],
  },
  {
    id: "hip",
    label: "Hip",
    avoidPattern: /deadlift|squat|lunge|hip thrust|kettlebell swing|step.?up|run|sprint|pistol|sumo/i,
    avoidKeywords: ["deadlift", "squat", "lunge", "hip thrust", "kettlebell swing", "step-up", "run", "sprint", "pistol", "sumo"],
  },
  {
    id: "neck",
    label: "Neck",
    avoidPattern: /shrug|neck|overhead press|upright row|behind.?the.?neck|crunch|sit.?up|clean|snatch/i,
    avoidKeywords: ["shrug", "neck", "overhead press", "upright row", "behind-the-neck", "crunch", "sit-up", "clean", "snatch"],
  },
];

export type InjuryPlan = {
  area: string;
  areaLabel: string;
  painLevel: number;
  avoidExercises: string[];
  avoidPattern: RegExp;
  physio: { name: string; dose: string; how: string }[];
  schedule: { week: number; phase: string; focus: string; intensity: string }[];
  redFlags: string[];
  precautions: string[];
};

const PHYSIO: Record<string, { name: string; dose: string; how: string }[]> = {
  knee: [
    { name: "Quad sets", dose: "3 sets x 10 reps, hold 5 s", how: "Sit with the leg straight. Tense the front of the thigh and press the knee down into a rolled towel. No pain." },
    { name: "Straight-leg raises", dose: "3 sets x 10 reps", how: "Lie on your back, one knee bent. Keep the injured leg straight and lift it to the height of the other knee, then lower slowly." },
    { name: "Glute bridges", dose: "3 sets x 12 reps", how: "Lie on your back, knees bent. Squeeze the glutes and lift the hips until shoulders, hips and knees form a line." },
    { name: "Wall sit (pain-free range)", dose: "3 x 20-30 s", how: "Slide down a wall only as far as feels comfortable (no more than 60 degrees of knee bend). Stop if pain increases." },
    { name: "Calf raises", dose: "3 sets x 12 reps", how: "Hold a support and rise onto the toes slowly. Lower under control." },
  ],
  shoulder: [
    { name: "Pendulum swings", dose: "2 sets x 30 s each way", how: "Lean forward with the arm hanging. Let momentum gently swing the arm in small circles - do not force it." },
    { name: "Scapular retractions", dose: "3 sets x 12 reps", how: "Sit tall and squeeze the shoulder blades back and down, hold 3 seconds, relax." },
    { name: "Wall slides", dose: "3 sets x 8 reps", how: "Stand with the back against a wall and slide the forearm up and down inside the pain-free arc." },
    { name: "Isometric external rotation", dose: "3 x 15 s at 30% effort", how: "Elbow bent at 90 degrees by your side. Push the back of the hand outward into a door frame without moving the arm." },
    { name: "Band pull-aparts (light)", dose: "2 sets x 12 reps", how: "Hold a light band with straight arms at chest height and pull it apart by squeezing the upper back." },
  ],
  lower_back: [
    { name: "Cat-camel", dose: "2 sets x 8 slow reps", how: "On hands and knees, alternate arching and rounding the spine gently within a comfortable range." },
    { name: "Bird-dog", dose: "3 sets x 8 each side", how: "On hands and knees, reach one arm and the opposite leg out while keeping the hips square and back flat." },
    { name: "Glute bridge", dose: "3 sets x 10 reps", how: "Lie on your back with knees bent, squeeze the glutes and lift the hips slowly." },
    { name: "Dead bug", dose: "2 sets x 8 each side", how: "Lie on your back with arms up and knees at 90 degrees. Lower one arm and the opposite leg while the lower back stays pressed to the floor." },
    { name: "Short walks", dose: "10-20 minutes daily", how: "Easy walking is one of the best remedies for a sore lower back. Avoid long sitting." },
  ],
  wrist: [
    { name: "Wrist circles", dose: "2 sets x 10 each direction", how: "Rotate the wrist slowly and gently through a pain-free circle." },
    { name: "Tendon glides", dose: "2 sets x 10 reps", how: "Move through straight hand, hook fist, full fist and flat fist slowly." },
    { name: "Isometric wrist extension", dose: "3 x 15 s at 30% effort", how: "Rest the forearm on a table, push the back of the hand up into your other hand without moving." },
    { name: "Grip squeeze", dose: "3 sets x 10 reps", how: "Squeeze a soft ball or rolled towel gently and hold 3 seconds." },
  ],
  ankle: [
    { name: "Ankle pumps", dose: "3 sets x 15 reps", how: "Point and flex the ankle slowly. Do this hourly if the ankle feels stiff." },
    { name: "Ankle alphabet", dose: "1 set each direction", how: "Trace A-Z with the big toe, keeping the leg still." },
    { name: "Resisted eversion / inversion", dose: "3 sets x 10 each way", how: "Put a light band around the foot and turn it out and in slowly against the band." },
    { name: "Single-leg balance", dose: "3 x 20 s each side", how: "Stand on one foot near a wall, hold, then build up to eyes closed." },
    { name: "Calf stretch", dose: "3 x 20 s each side", how: "Hands on a wall, back leg straight, heel down. Lean forward until you feel a stretch in the calf." },
  ],
  elbow: [
    { name: "Wrist flexor / extensor stretch", dose: "3 x 20 s each", how: "Extend one arm, gently pull the fingers back (flexor stretch) and then down (extensor stretch)." },
    { name: "Eccentric wrist curls", dose: "2 sets x 10 reps", how: "Using a 0.5-1 kg weight, lift with the other hand and lower slowly with the sore-side wrist." },
    { name: "Forearm rotation", dose: "2 sets x 10 reps", how: "Elbow at your side, turn the palm up and down slowly." },
    { name: "Grip squeeze", dose: "3 sets x 10 reps", how: "Squeeze a soft ball and hold 3 seconds." },
  ],
  hip: [
    { name: "Glute bridges", dose: "3 sets x 10 reps", how: "Lie on your back with knees bent, squeeze the glutes and lift the hips." },
    { name: "Clamshells", dose: "3 sets x 10 each side", how: "Lie on your side with knees bent. Open the top knee like a clam without rolling the pelvis back." },
    { name: "Hip abduction", dose: "3 sets x 10 each side", how: "Lie on your side and lift the top leg slowly with the toe pointing forward." },
    { name: "Hip flexor stretch", dose: "3 x 20 s each side", how: "Half-kneel and tuck the pelvis slightly, feeling a gentle stretch at the front of the hip." },
  ],
  neck: [
    { name: "Chin tucks", dose: "3 sets x 10, hold 5 s", how: "Sit tall and glide the chin straight back (make a double chin), then relax." },
    { name: "Cervical rotation", dose: "2 sets x 8 each side", how: "Turn the head slowly left and right within a comfortable range." },
    { name: "Scapular retractions", dose: "3 sets x 12 reps", how: "Squeeze the shoulder blades together and down, hold 3 s, relax." },
  ],
};

function scheduleFor(expectedWeeks: number, pain: number) {
  const weeks = Math.max(2, Math.min(12, Math.round(expectedWeeks)));
  const out: { week: number; phase: string; focus: string; intensity: string }[] = [];
  for (let week = 1; week <= weeks; week++) {
    const pct = week / weeks;
    if (pct <= 0.25) {
      out.push({ week, phase: "Phase 1 - Calm and protect", focus: "Daily physio exercises, gentle range of motion, walk 15-20 minutes. No loading of the injured area.", intensity: "Pain <= 3/10 during and after" });
    } else if (pct <= 0.5) {
      out.push({ week, phase: "Phase 2 - Rebuild strength", focus: "Physio progressions with light resistance 2-3x/week. Train the rest of the body normally.", intensity: "Up to 50% of normal load, pain-free" });
    } else if (pct <= 0.75) {
      out.push({ week, phase: "Phase 3 - Return to movement", focus: "Add controlled gym patterns for the area with light weights and higher reps. Re-check technique.", intensity: "Up to 70% load, 2-3 sets only" });
    } else {
      out.push({ week, phase: "Phase 4 - Back to full training", focus: "Rebuild load gradually toward your old working weights over 1-2 weeks.", intensity: "80-100% load if pain-free" });
    }
  }
  if (pain >= 7) {
    out[0] = {
      ...out[0],
      focus: "Pain is high: rest the area, ice for 15 minutes up to 3x/day if it helps, and see a doctor or physiotherapist before loading it. Continue the physio only as tolerated.",
    };
  }
  return out;
}

const RED_FLAGS = [
  "Severe pain that wakes you at night or stops you moving the joint",
  "Visible swelling, bruising, deformity or the joint giving way",
  "Numbness, tingling, weakness or loss of grip in the arm or leg",
  "Chest pain, breathing trouble or pain with fever",
  "No improvement after 1-2 weeks of rest and physio",
];

export function findInjuryArea(area: string): InjuryArea | null {
  return INJURY_AREAS.find((a) => a.id === area) ?? null;
}

export function buildInjuryPlan(area: string, painLevel = 4, expectedWeeks = 4): InjuryPlan {
  const found = findInjuryArea(area) ?? INJURY_AREAS[0];
  const pain = Math.max(1, Math.min(10, Math.round(painLevel)));
  return {
    area: found.id,
    areaLabel: found.label,
    painLevel: pain,
    avoidExercises: found.avoidKeywords,
    avoidPattern: found.avoidPattern,
    physio: PHYSIO[found.id] ?? PHYSIO.knee,
    schedule: scheduleFor(expectedWeeks, pain),
    redFlags: RED_FLAGS,
    precautions: [
      "Stop any exercise that makes the pain sharper or spreads elsewhere.",
      "Warm up for 5-10 minutes and keep the area moving gently every day.",
      "Never train through sharp pain - soreness 1-3/10 is acceptable, sharp pain is not.",
      "This is general fitness guidance, not a medical diagnosis. See a doctor or physio if symptoms worsen.",
    ],
  };
}

export function isExerciseContraindicated(name: string, plan: InjuryPlan | null): boolean {
  if (!plan) return false;
  return plan.avoidPattern.test(name);
}

/** Remove injury-contraindicated exercises and backfill with safe same-muscle picks. */
export function adaptExercisesForInjury<T extends { name: string; musclePrimary?: string | null }>(
  list: T[],
  pool: { name: string; musclePrimary?: string | null }[],
  plan: InjuryPlan | null
): { allowed: T[]; removed: string[]; replaced: { from: string; to: string | null }[] } {
  if (!plan) return { allowed: list, removed: [], replaced: [] };
  const allowed: T[] = [];
  const removed: string[] = [];
  const replaced: { from: string; to: string | null }[] = [];
  const used = new Set(list.map((e) => e.name.toLowerCase()));

  for (const ex of list) {
    if (!isExerciseContraindicated(ex.name, plan)) {
      allowed.push(ex);
      continue;
    }
    removed.push(ex.name);
    const muscle = ex.musclePrimary;
    const alternative =
      pool.find(
        (p) =>
          p.musclePrimary === muscle &&
          !used.has(p.name.toLowerCase()) &&
          !isExerciseContraindicated(p.name, plan)
      ) ?? null;
    if (alternative) {
      used.add(alternative.name.toLowerCase());
      // Same muscle group pick from the pool; the UI only reads name/musclePrimary.
      allowed.push({ ...(ex as object), name: alternative.name, musclePrimary: alternative.musclePrimary } as T);
      replaced.push({ from: ex.name, to: alternative.name });
    } else {
      replaced.push({ from: ex.name, to: null });
    }
  }
  return { allowed, removed, replaced };
}
