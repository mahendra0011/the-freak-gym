/**
 * Festival and fasting planner (pure, client-safe).
 * Practical, conservative Indian guidance for common fasts. It never drops
 * calories below a safe floor and tells members with medical conditions,
 * pregnancy or medication to check with their doctor first.
 */

export type FastingMode = "none" | "navratri" | "ekadashi" | "ramzan" | "karva_chauth";

export type FastingMeal = { meal: string; idea: string; kcal: number };

export type FastingPlan = {
  id: Exclude<FastingMode, "none">;
  label: string;
  subtitle: string;
  eatingWindow: string;
  duration: string;
  kcalGuidance: string;
  hydration: string;
  breakingFast: string;
  rules: string[];
  allowed: string[];
  avoid: string[];
  mealIdeas: FastingMeal[];
  medicalNote: string;
};

export const FASTING_MODES: FastingPlan[] = [
  {
    id: "navratri",
    label: "Navratri",
    subtitle: "Vrat / upvas with fasting flours and dairy",
    eatingWindow: "One main meal plus 1-2 small snacks; fruit and milk are allowed through the day.",
    duration: "9 days, often with one sattvic meal a day",
    kcalGuidance: "Aim for your normal target minus about 150 kcal. Never go below 1200 kcal. Keep protein at least 1.2 g/kg using paneer, curd, milk and makhana.",
    hydration: "2-2.5 litres of water, coconut water and buttermilk. Sip slowly through the day.",
    breakingFast: "Break the fast with 5-6 soaked almonds, a fruit or a glass of buttermilk, then eat the main meal 20-30 minutes later.",
    rules: [
      "Eat sattvic food: no onion, garlic, non-veg, alcohol or regular wheat/rice on fasting days.",
      "Use fasting flours: kuttu, singhara, rajgira or sama. They are still carbohydrates - keep the portion to 2 rotis or 1 katori.",
      "Add a protein source to every meal (paneer, curd, makhana, rajma is not sattvic on many days, so dairy and nuts lead).",
      "If you train on a fasting day, keep it light and do it after the main meal.",
      "Break a 9-day fast gently - do not binge on fried food on day 10.",
    ],
    allowed: ["kuttu / singhara / rajgira roti", "paneer (100 g, grilled or sabzi)", "curd and milk", "makhana (1 bowl, lightly roasted)", "fruit (1-2 servings)", "sabudana khichdi (small portion)", "peanuts and almonds (small handful)", "sendha namak", "potato (boiled, small)"],
    avoid: ["regular wheat roti and rice", "onion and garlic", "fried pakoras and puris", "sweets and sugar drinks", "alcohol", "non-vegetarian food"],
    mealIdeas: [
      { meal: "Breakfast", idea: "1 bowl makhana + 1 glass milk + 5 almonds", kcal: 260 },
      { meal: "Lunch", idea: "2 rajgira rotis + paneer sabzi (100 g) + salad", kcal: 520 },
      { meal: "Snack", idea: "1 glass buttermilk + 1 fruit", kcal: 160 },
      { meal: "Dinner", idea: "Sabudana khichdi (small katori) + curd", kcal: 380 },
    ],
    medicalNote: "If you have diabetes, are pregnant, take regular medicine or feel dizzy, do not fast - ask your doctor. Diabetics should never do a water fast.",
  },
  {
    id: "ekadashi",
    label: "Ekadashi",
    subtitle: "Twice-monthly light fasting day",
    eatingWindow: "One sattvic meal at midday and a light evening snack; optional fruit and water through the day.",
    duration: "1 day, twice a month",
    kcalGuidance: "Aim for about 60-70% of your target (never below 1200 kcal). Protein from curd, paneer, milk and nuts matters more than usual on a low-calorie day.",
    hydration: "2 litres of water, coconut water and lemon water without sugar.",
    breakingFast: "Break the fast with a little curd or fruit, then take a normal meal after 30 minutes. Do not start with fried food.",
    rules: [
      "Keep food simple and sattvic; grains are usually avoided on Ekadashi, so use milk, curd, paneer, fruit and nuts.",
      "Do not plan a heavy workout on this day - walking, yoga or mobility work only.",
      "Protein first: paneer, curd, milk and almonds at each small meal.",
      "Avoid tea on an empty stomach and avoid sugary drinks.",
      "Keep the next day's breakfast normal and protein-rich.",
    ],
    allowed: ["milk and curd", "paneer", "fruit", "coconut water", "makhana", "peanuts and almonds", "sabudana (small portion, optional)", "potato", "sendha namak"],
    avoid: ["rice and wheat", "dal and beans", "onion and garlic", "non-veg and egg", "deep-fried food", "sweets"],
    mealIdeas: [
      { meal: "Morning", idea: "1 glass milk + 5 almonds", kcal: 180 },
      { meal: "Lunch", idea: "1 bowl curd + paneer bhurji (100 g) + 1 fruit", kcal: 420 },
      { meal: "Evening", idea: "Roasted makhana (1 bowl)", kcal: 130 },
      { meal: "Dinner", idea: "Fruit bowl + 1 glass milk", kcal: 260 },
    ],
    medicalNote: "Not for pregnant women, diabetics on medication, or anyone who feels weak or dizzy. Break the fast early if you feel unwell.",
  },
  {
    id: "ramzan",
    label: "Ramzan",
    subtitle: "Sehri before dawn and Iftar after sunset",
    eatingWindow: "Sehri before sunrise and Iftar at sunset; water through the night until Sehri.",
    duration: "29-30 days",
    kcalGuidance: "Keep your normal daily target split across Sehri and Iftar. Do not cut calories for fat loss during Ramzan unless your doctor and coach approve.",
    hydration: "2-2.5 litres between Iftar and Sehri: 1-2 glasses at Iftar, then every hour or so until Sehri. Avoid caffeine at night.",
    breakingFast: "Break Iftar with dates and water first, pray, then eat the main meal - this stops you overloading on fried snacks.",
    rules: [
      "Start Iftar with 2-3 dates and a glass of water; skip pakoras, samosas and sugary sherbet.",
      "Sehri should be slow-digesting: eggs or paneer, roti or oats, curd, fruit and plenty of water.",
      "Protein at both meals: egg, chicken or fish (if non-veg), or rajma, chana, dal and paneer for vegetarians.",
      "Train 1-2 hours after Iftar, not during the fasting hours.",
      "Sleep well and avoid heavy caffeine at night.",
      "Breaking the fast with a normal meal after 30 minutes is fine.",
    ],
    allowed: ["dates (2-3)", "eggs / paneer / chicken or fish", "dal, chana, rajma", "roti and rice in normal portions", "curd and milk", "fruit", "salad and veggies", "plenty of water"],
    avoid: ["pakoras and samosas at Iftar", "sugary sherbet and soft drinks", "too much tea or coffee at night", "heavy desserts", "eating one huge meal at Iftar"],
    mealIdeas: [
      { meal: "Iftar", idea: "2 dates + 1 glass water + paneer or chicken curry + 1 roti + salad", kcal: 560 },
      { meal: "After Iftar", idea: "1 cup curd + fruit", kcal: 160 },
      { meal: "Sehri", idea: "2 eggs or 100 g paneer + 2 rotis + 1 glass milk", kcal: 520 },
      { meal: "Sehri drink", idea: "Water and 1 glass lemon water (no sugar)", kcal: 15 },
    ],
    medicalNote: "If you have diabetes, kidney disease, heart disease, are pregnant or take regular medication, talk to your doctor before fasting. Stop the fast if you feel faint.",
  },
  {
    id: "karva_chauth",
    label: "Karva Chauth",
    subtitle: "Nirjala (no water) fast until moonrise",
    eatingWindow: "Pre-dawn meal (Sargi) before sunrise, then no food or water until moonrise, then one meal.",
    duration: "1 day",
    kcalGuidance: "Make Sargi substantial (about 40% of your daily target, protein-rich) and keep the post-moonrise meal moderate. Expect a small one-day calorie total - this is not a fat-loss strategy.",
    hydration: "If you are doing a nirjala fast, drink well before sunrise. Otherwise, water or buttermilk to break the fast at moonrise is safer - ask your doctor if you are unsure.",
    breakingFast: "Open the fast with water and 5 almonds or a fruit, then eat the main meal 20 minutes later. Avoid eating everything at once.",
    rules: [
      "Sargi should include protein: paneer, eggs (if veg-style is not required), nuts, curd or milk - not just sweets.",
      "Do not do a heavy workout on a nirjala day; light mobility or rest only.",
      "Post-moonrise meal: 1-2 rotis, a protein dish, dal or sabzi and fruit - skip the sweets mountain.",
      "If you feel dizzy, weak or have a headache, break the fast with water and sugar-free ORS or lemon water; that is safer than pushing through.",
      "Discuss with a doctor first if you have low BP, diabetes, are pregnant or the weather is very hot.",
    ],
    allowed: ["paneer and curd at Sargi", "nuts (5-8 almonds, walnuts)", "fruit", "roti, dal and sabzi at dinner", "water at moonrise", "optional buttermilk or lemon water"],
    avoid: ["fried snacks and sweets as the main meal", "long heavy exercise", "continuing a nirjala fast if you feel faint", "alcohol"],
    mealIdeas: [
      { meal: "Sargi", idea: "2 paneer parathas or 2 rotis + paneer bhurji + 5 almonds + fruit", kcal: 520 },
      { meal: "Moonrise", idea: "1 glass water + 5 soaked almonds", kcal: 80 },
      { meal: "Dinner", idea: "2 rotis + dal + 1 katori sabzi + 1 bowl curd", kcal: 520 },
    ],
    medicalNote: "Nirjala (no water) fasting is not safe for everyone. Pregnant women, diabetics, people on BP or heart medicine and anyone with kidney problems should never do it without a doctor's approval.",
  },
];

export function isFastingMode(value: unknown): value is FastingMode {
  return value === "none" || FASTING_MODES.some((p) => p.id === value);
}

export function getFastingPlan(mode: string | null | undefined): FastingPlan | null {
  if (!mode || mode === "none") return null;
  return FASTING_MODES.find((p) => p.id === mode) ?? null;
}

/** Scale daily targets for a fasting day without dropping below a safe floor. */
export function adjustFastingTargets(
  base: { calories: number; proteinG: number },
  mode: FastingMode
): { calories: number; proteinG: number; note: string } {
  const floor = 1200;
  const calories = Math.max(floor, Math.round(base.calories));
  if (mode === "navratri") {
    return {
      calories: Math.max(floor, calories - 150),
      proteinG: Math.max(base.proteinG, Math.round((base.calories / 1000) * 0.8) + 10),
      note: "Navratri: about 150 kcal below target, protein held high with paneer, curd and milk.",
    };
  }
  if (mode === "ekadashi") {
    return {
      calories: Math.max(floor, Math.round(calories * 0.65)),
      proteinG: base.proteinG,
      note: "Ekadashi: a lighter day at about 65% of target; keep protein first.",
    };
  }
  if (mode === "ramzan") {
    return {
      calories,
      proteinG: base.proteinG,
      note: "Ramzan: same daily total, split between Sehri and Iftar.",
    };
  }
  return {
    calories: Math.max(floor, Math.round(calories * 0.85)),
    proteinG: base.proteinG,
    note: "Karva Chauth: front-load protein at Sargi and keep the post-moonrise meal moderate.",
  };
}
