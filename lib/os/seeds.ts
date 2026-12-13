/** Seed Indian foods (IFCT-style estimates, katori/roti units) & exercises.
 * Inserted into DB by ensureSeeds() when tables are empty. */

export type FoodSeed = {
  name: string;
  category: string;
  servingUnit: string;
  gramsPerUnit: number;
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  fibre: number;
  costEst: number;
  dietType: string;
};

export const FOODS_SEED: FoodSeed[] = [
  { name: "Moong dal chilla (3 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 120, kcal: 210, protein: 11, carb: 28, fat: 5, fibre: 4, costEst: 40, dietType: "veg" },
  { name: "Poha with peanuts", category: "breakfast", servingUnit: "katori", gramsPerUnit: 150, kcal: 260, protein: 6, carb: 38, fat: 8, fibre: 3, costEst: 30, dietType: "veg" },
  { name: "Upma vegetable", category: "breakfast", servingUnit: "katori", gramsPerUnit: 180, kcal: 240, protein: 6, carb: 36, fat: 7, fibre: 3, costEst: 35, dietType: "veg" },
  { name: "Oats porridge with milk", category: "breakfast", servingUnit: "katori", gramsPerUnit: 200, kcal: 290, protein: 10, carb: 42, fat: 7, fibre: 5, costEst: 60, dietType: "veg" },
  { name: "Idli sambar (3 pc + 1 katori)", category: "breakfast", servingUnit: "plate", gramsPerUnit: 220, kcal: 280, protein: 8, carb: 50, fat: 3, fibre: 4, costEst: 45, dietType: "veg" },
  { name: "Masala dosa (1)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 180, kcal: 330, protein: 7, carb: 52, fat: 9, fibre: 3, costEst: 60, dietType: "veg" },
  { name: "Bread omelette (2 eggs)", category: "breakfast", servingUnit: "plate", gramsPerUnit: 160, kcal: 320, protein: 16, carb: 28, fat: 15, fibre: 2, costEst: 70, dietType: "egg" },
  { name: "Roti (2 pc)", category: "lunch", servingUnit: "piece", gramsPerUnit: 60, kcal: 210, protein: 6, carb: 40, fat: 3, fibre: 4, costEst: 15, dietType: "veg" },
  { name: "Dal tadka (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 180, protein: 9, carb: 22, fat: 5, fibre: 5, costEst: 40, dietType: "veg" },
  { name: "Paneer bhurji 100g", category: "lunch", servingUnit: "portion", gramsPerUnit: 100, kcal: 260, protein: 18, carb: 5, fat: 18, fibre: 1, costEst: 90, dietType: "veg" },
  { name: "Chicken curry home-style 120g", category: "lunch", servingUnit: "portion", gramsPerUnit: 120, kcal: 230, protein: 24, carb: 4, fat: 12, fibre: 1, costEst: 110, dietType: "nonveg" },
  { name: "Egg curry (2 eggs)", category: "lunch", servingUnit: "portion", gramsPerUnit: 180, kcal: 260, protein: 15, carb: 6, fat: 17, fibre: 1, costEst: 60, dietType: "egg" },
  { name: "Rajma (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 160, kcal: 210, protein: 11, carb: 30, fat: 4, fibre: 7, costEst: 50, dietType: "veg" },
  { name: "Chole (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 160, kcal: 280, protein: 11, carb: 34, fat: 10, fibre: 7, costEst: 55, dietType: "veg" },
  { name: "Cooked rice (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 195, protein: 3, carb: 42, fat: 1, fibre: 1, costEst: 20, dietType: "veg" },
  { name: "Curd / dahi (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 95, protein: 5, carb: 7, fat: 5, fibre: 0, costEst: 25, dietType: "veg" },
  { name: "Mixed veg sabzi (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 150, kcal: 120, protein: 4, carb: 12, fat: 6, fibre: 4, costEst: 40, dietType: "veg" },
  { name: "Soya chunks sabzi 100g", category: "dinner", servingUnit: "portion", gramsPerUnit: 100, kcal: 180, protein: 20, carb: 10, fat: 6, fibre: 5, costEst: 45, dietType: "vegan" },
  { name: "Dal khichdi (1.5 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 220, kcal: 300, protein: 10, carb: 48, fat: 6, fibre: 4, costEst: 50, dietType: "veg" },
  { name: "Grilled fish 120g", category: "dinner", servingUnit: "portion", gramsPerUnit: 120, kcal: 190, protein: 26, carb: 0, fat: 8, fibre: 0, costEst: 160, dietType: "nonveg" },
  { name: "Sprouts chaat (1 katori)", category: "snack", servingUnit: "katori", gramsPerUnit: 120, kcal: 160, protein: 9, carb: 20, fat: 4, fibre: 6, costEst: 40, dietType: "vegan" },
  { name: "Roasted chana (30g)", category: "snack", servingUnit: "handful", gramsPerUnit: 30, kcal: 115, protein: 6, carb: 18, fat: 2, fibre: 4, costEst: 15, dietType: "vegan" },
  { name: "Banana (1 medium)", category: "snack", servingUnit: "piece", gramsPerUnit: 118, kcal: 105, protein: 1, carb: 27, fat: 0, fibre: 3, costEst: 15, dietType: "vegan" },
  { name: "Apple (1 medium)", category: "snack", servingUnit: "piece", gramsPerUnit: 182, kcal: 95, protein: 1, carb: 25, fat: 0, fibre: 4, costEst: 40, dietType: "vegan" },
  { name: "Buttermilk chaas (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 200, kcal: 60, protein: 3, carb: 5, fat: 2, fibre: 0, costEst: 20, dietType: "veg" },
  { name: "Whey protein (1 scoop)", category: "snack", servingUnit: "scoop", gramsPerUnit: 30, kcal: 120, protein: 24, carb: 3, fat: 1, fibre: 0, costEst: 90, dietType: "veg" },
  { name: "Boiled eggs (2)", category: "snack", servingUnit: "piece", gramsPerUnit: 100, kcal: 155, protein: 13, carb: 1, fat: 11, fibre: 0, costEst: 30, dietType: "egg" },
  { name: "Peanut butter sandwich", category: "snack", servingUnit: "piece", gramsPerUnit: 90, kcal: 290, protein: 9, carb: 30, fat: 14, fibre: 3, costEst: 60, dietType: "veg" },
  { name: "Daliya vegetable (1 katori)", category: "breakfast", servingUnit: "katori", gramsPerUnit: 180, kcal: 220, protein: 7, carb: 36, fat: 4, fibre: 5, costEst: 35, dietType: "vegan" },
  { name: "Curd rice (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 180, kcal: 230, protein: 6, carb: 40, fat: 5, fibre: 1, costEst: 40, dietType: "veg" },
];

export type ExerciseSeed = {
  name: string;
  musclePrimary: string;
  muscleSecondary?: string;
  equipment: string;
  difficulty: string;
};

export const EXERCISES_SEED: ExerciseSeed[] = [
  { name: "Barbell Bench Press", musclePrimary: "chest", muscleSecondary: "triceps", equipment: "gym", difficulty: "intermediate" },
  { name: "Incline Dumbbell Press", musclePrimary: "chest", muscleSecondary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Cable Fly", musclePrimary: "chest", equipment: "gym", difficulty: "beginner" },
  { name: "Push-up", musclePrimary: "chest", muscleSecondary: "triceps", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Barbell Row", musclePrimary: "back", muscleSecondary: "biceps", equipment: "gym", difficulty: "intermediate" },
  { name: "Lat Pulldown", musclePrimary: "back", muscleSecondary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Seated Cable Row", musclePrimary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Deadlift", musclePrimary: "back", muscleSecondary: "glutes", equipment: "gym", difficulty: "advanced" },
  { name: "Barbell Squat", musclePrimary: "legs", muscleSecondary: "glutes", equipment: "gym", difficulty: "intermediate" },
  { name: "Leg Press", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Romanian Deadlift", musclePrimary: "legs", muscleSecondary: "glutes", equipment: "gym", difficulty: "intermediate" },
  { name: "Leg Curl", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Calf Raise", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Overhead Press", musclePrimary: "shoulders", muscleSecondary: "triceps", equipment: "gym", difficulty: "intermediate" },
  { name: "Lateral Raise", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Rear Delt Fly", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Face Pull", musclePrimary: "shoulders", muscleSecondary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Barbell Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Incline Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Hammer Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Tricep Pushdown", musclePrimary: "triceps", equipment: "gym", difficulty: "beginner" },
  { name: "Overhead Extension", musclePrimary: "triceps", equipment: "gym", difficulty: "beginner" },
  { name: "Dips", musclePrimary: "triceps", muscleSecondary: "chest", equipment: "bodyweight", difficulty: "intermediate" },
  { name: "Plank", musclePrimary: "core", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Hanging Leg Raise", musclePrimary: "core", equipment: "gym", difficulty: "intermediate" },
  { name: "Goblet Squat", musclePrimary: "legs", muscleSecondary: "glutes", equipment: "dumbbell", difficulty: "beginner" },
  { name: "Dumbbell Row", musclePrimary: "back", muscleSecondary: "biceps", equipment: "dumbbell", difficulty: "beginner" },
  { name: "Bodyweight Squat", musclePrimary: "legs", equipment: "bodyweight", difficulty: "beginner" },
];
