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
  { name: "Vegetable pulao (1.5 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 220, kcal: 310, protein: 7, carb: 54, fat: 6, fibre: 4, costEst: 55, dietType: "veg" },
  { name: "Jeera rice (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 205, protein: 4, carb: 42, fat: 3, fibre: 1, costEst: 30, dietType: "veg" },
  { name: "Missi roti (2 pc)", category: "lunch", servingUnit: "piece", gramsPerUnit: 80, kcal: 240, protein: 10, carb: 38, fat: 5, fibre: 6, costEst: 25, dietType: "veg" },
  { name: "Bajra roti (2 pc)", category: "lunch", servingUnit: "piece", gramsPerUnit: 70, kcal: 220, protein: 6, carb: 42, fat: 3, fibre: 5, costEst: 20, dietType: "veg" },
  { name: "Jowar roti (2 pc)", category: "lunch", servingUnit: "piece", gramsPerUnit: 70, kcal: 210, protein: 6, carb: 40, fat: 3, fibre: 4, costEst: 20, dietType: "veg" },
  { name: "Thepla (2 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 90, kcal: 260, protein: 7, carb: 36, fat: 10, fibre: 4, costEst: 35, dietType: "veg" },
  { name: "Paratha (1 pc) with dahi", category: "breakfast", servingUnit: "plate", gramsPerUnit: 180, kcal: 380, protein: 10, carb: 48, fat: 16, fibre: 3, costEst: 50, dietType: "veg" },
  { name: "Aloo paratha (1 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 150, kcal: 340, protein: 7, carb: 44, fat: 15, fibre: 3, costEst: 45, dietType: "veg" },
  { name: "Uttapam (1 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 160, kcal: 290, protein: 8, carb: 44, fat: 8, fibre: 3, costEst: 55, dietType: "veg" },
  { name: "Pongal (1 katori)", category: "breakfast", servingUnit: "katori", gramsPerUnit: 200, kcal: 280, protein: 9, carb: 46, fat: 7, fibre: 4, costEst: 45, dietType: "veg" },
  { name: "Sabudana khichdi (1 katori)", category: "breakfast", servingUnit: "katori", gramsPerUnit: 180, kcal: 320, protein: 4, carb: 52, fat: 11, fibre: 2, costEst: 40, dietType: "veg" },
  { name: "Muesli with milk (1 bowl)", category: "breakfast", servingUnit: "bowl", gramsPerUnit: 250, kcal: 340, protein: 11, carb: 52, fat: 9, fibre: 6, costEst: 80, dietType: "veg" },
  { name: "Moong dal dosa (2 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 140, kcal: 260, protein: 12, carb: 36, fat: 7, fibre: 4, costEst: 50, dietType: "veg" },
  { name: "Sattu drink (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 250, kcal: 190, protein: 9, carb: 28, fat: 5, fibre: 4, costEst: 30, dietType: "vegan" },
  { name: "Sprouted moong (1 katori)", category: "snack", servingUnit: "katori", gramsPerUnit: 120, kcal: 150, protein: 11, carb: 22, fat: 2, fibre: 6, costEst: 30, dietType: "vegan" },
  { name: "Boiled corn (1 cup)", category: "snack", servingUnit: "cup", gramsPerUnit: 150, kcal: 140, protein: 5, carb: 28, fat: 2, fibre: 3, costEst: 35, dietType: "vegan" },
  { name: "Makhana roasted (1 bowl)", category: "snack", servingUnit: "bowl", gramsPerUnit: 40, kcal: 160, protein: 4, carb: 28, fat: 4, fibre: 2, costEst: 45, dietType: "veg" },
  { name: "Trail mix nuts (30g)", category: "snack", servingUnit: "handful", gramsPerUnit: 30, kcal: 175, protein: 5, carb: 10, fat: 14, fibre: 2, costEst: 70, dietType: "vegan" },
  { name: "Almonds (10 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 12, kcal: 70, protein: 2.5, carb: 2, fat: 6, fibre: 1, costEst: 30, dietType: "vegan" },
  { name: "Walnuts (4 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 12, kcal: 78, protein: 2, carb: 1.5, fat: 7.5, fibre: 1, costEst: 35, dietType: "vegan" },
  { name: "Greek yogurt (150g)", category: "snack", servingUnit: "cup", gramsPerUnit: 150, kcal: 140, protein: 15, carb: 6, fat: 5, fibre: 0, costEst: 60, dietType: "veg" },
  { name: "Paneer tikka (100g)", category: "dinner", servingUnit: "portion", gramsPerUnit: 100, kcal: 240, protein: 20, carb: 5, fat: 15, fibre: 1, costEst: 120, dietType: "veg" },
  { name: "Tofu stir-fry (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 180, kcal: 220, protein: 17, carb: 10, fat: 12, fibre: 3, costEst: 80, dietType: "vegan" },
  { name: "Masoor dal (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 170, protein: 11, carb: 26, fat: 2, fibre: 6, costEst: 35, dietType: "vegan" },
  { name: "Arhar dal (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 175, protein: 10, carb: 28, fat: 2, fibre: 5, costEst: 35, dietType: "veg" },
  { name: "Bhindi masala (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 150, kcal: 150, protein: 3, carb: 12, fat: 10, fibre: 5, costEst: 45, dietType: "veg" },
  { name: "Baingan bharta (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 150, kcal: 140, protein: 3, carb: 12, fat: 9, fibre: 5, costEst: 45, dietType: "veg" },
  { name: "Palak paneer (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 180, kcal: 210, protein: 11, carb: 8, fat: 15, fibre: 4, costEst: 80, dietType: "veg" },
  { name: "Aloo gobi (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 160, kcal: 170, protein: 4, carb: 22, fat: 8, fibre: 4, costEst: 40, dietType: "veg" },
  { name: "Mixed dal tadka (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 185, protein: 11, carb: 24, fat: 5, fibre: 6, costEst: 40, dietType: "veg" },
  { name: "Chicken breast grilled 120g", category: "dinner", servingUnit: "portion", gramsPerUnit: 120, kcal: 200, protein: 37, carb: 0, fat: 4, fibre: 0, costEst: 140, dietType: "nonveg" },
  { name: "Egg white omelette (3 whites)", category: "breakfast", servingUnit: "plate", gramsPerUnit: 120, kcal: 120, protein: 16, carb: 2, fat: 2, fibre: 0, costEst: 50, dietType: "egg" },
  { name: "Fish curry (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 180, kcal: 240, protein: 22, carb: 5, fat: 12, fibre: 1, costEst: 130, dietType: "nonveg" },
  { name: "Mutton curry home (100g)", category: "lunch", servingUnit: "portion", gramsPerUnit: 100, kcal: 280, protein: 24, carb: 3, fat: 18, fibre: 0, costEst: 200, dietType: "nonveg" },
  { name: "Turkey/chicken sandwich", category: "lunch", servingUnit: "piece", gramsPerUnit: 180, kcal: 360, protein: 24, carb: 32, fat: 14, fibre: 3, costEst: 110, dietType: "nonveg" },
  { name: "Brown rice (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 150, kcal: 185, protein: 4, carb: 38, fat: 1.5, fibre: 3, costEst: 30, dietType: "vegan" },
  { name: "Quinoa bowl (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 160, kcal: 240, protein: 8, carb: 36, fat: 5, fibre: 4, costEst: 90, dietType: "vegan" },
  { name: "Whole wheat pasta (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 180, kcal: 300, protein: 10, carb: 52, fat: 4, fibre: 6, costEst: 70, dietType: "veg" },
  { name: "Stuffed paratha with curd", category: "lunch", servingUnit: "plate", gramsPerUnit: 220, kcal: 450, protein: 12, carb: 54, fat: 20, fibre: 4, costEst: 60, dietType: "veg" },
  { name: "Hara filled kebab (3 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 120, kcal: 210, protein: 7, carb: 24, fat: 9, fibre: 5, costEst: 80, dietType: "veg" },
  { name: "Masala corn chaat (1 cup)", category: "snack", servingUnit: "cup", gramsPerUnit: 150, kcal: 180, protein: 5, carb: 32, fat: 4, fibre: 3, costEst: 40, dietType: "vegan" },
  { name: "Fruit bowl mixed (1 bowl)", category: "snack", servingUnit: "bowl", gramsPerUnit: 200, kcal: 150, protein: 2, carb: 36, fat: 1, fibre: 4, costEst: 70, dietType: "vegan" },
  { name: "Papaya bowl (1 cup)", category: "snack", servingUnit: "cup", gramsPerUnit: 160, kcal: 70, protein: 1, carb: 17, fat: 0.5, fibre: 3, costEst: 40, dietType: "vegan" },
  { name: "Watermelon (1 cup)", category: "snack", servingUnit: "cup", gramsPerUnit: 160, kcal: 48, protein: 1, carb: 12, fat: 0.3, fibre: 1, costEst: 35, dietType: "vegan" },
  { name: "Coconut water (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 240, kcal: 45, protein: 0, carb: 11, fat: 0.5, fibre: 0, costEst: 50, dietType: "vegan" },
  { name: "Lemon chia drink (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 250, kcal: 90, protein: 2, carb: 12, fat: 3, fibre: 4, costEst: 40, dietType: "vegan" },
  { name: "Haldi doodh (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 240, kcal: 150, protein: 7, carb: 16, fat: 6, fibre: 0, costEst: 45, dietType: "veg" },
  { name: "Green smoothie (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 250, kcal: 130, protein: 4, carb: 26, fat: 1, fibre: 5, costEst: 70, dietType: "vegan" },
  { name: "Cold coffee protein (1 glass)", category: "drink", servingUnit: "glass", gramsPerUnit: 280, kcal: 210, protein: 16, carb: 24, fat: 6, fibre: 1, costEst: 90, dietType: "veg" },
  { name: "Veg pulao with raita", category: "lunch", servingUnit: "plate", gramsPerUnit: 280, kcal: 390, protein: 10, carb: 62, fat: 10, fibre: 6, costEst: 65, dietType: "veg" },
  { name: "Kadhi pakora (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 180, kcal: 220, protein: 8, carb: 20, fat: 11, fibre: 2, costEst: 55, dietType: "veg" },
  { name: "Sambar rice (1 katori)", category: "lunch", servingUnit: "katori", gramsPerUnit: 220, kcal: 290, protein: 9, carb: 48, fat: 5, fibre: 5, costEst: 50, dietType: "veg" },
  { name: "Rasam (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 180, kcal: 90, protein: 3, carb: 12, fat: 3, fibre: 2, costEst: 35, dietType: "veg" },
  { name: "Bisi bele bath (1 plate)", category: "lunch", servingUnit: "plate", gramsPerUnit: 250, kcal: 360, protein: 11, carb: 56, fat: 10, fibre: 6, costEst: 60, dietType: "veg" },
  { name: "Millet khichdi (1 katori)", category: "dinner", servingUnit: "katori", gramsPerUnit: 200, kcal: 260, protein: 9, carb: 44, fat: 5, fibre: 6, costEst: 50, dietType: "veg" },
  { name: "Ragi dosa (2 pc)", category: "breakfast", servingUnit: "piece", gramsPerUnit: 120, kcal: 230, protein: 6, carb: 40, fat: 5, fibre: 4, costEst: 45, dietType: "veg" },
  { name: "Handvo (2 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 120, kcal: 280, protein: 8, carb: 34, fat: 12, fibre: 4, costEst: 45, dietType: "veg" },
  { name: "Dhokla (3 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 140, kcal: 190, protein: 6, carb: 32, fat: 4, fibre: 2, costEst: 40, dietType: "veg" },
  { name: "Khandvi (1 plate)", category: "snack", servingUnit: "plate", gramsPerUnit: 150, kcal: 210, protein: 6, carb: 28, fat: 8, fibre: 1, costEst: 50, dietType: "veg" },
  { name: "Pav bhaji (1 plate)", category: "dinner", servingUnit: "plate", gramsPerUnit: 300, kcal: 420, protein: 10, carb: 54, fat: 18, fibre: 8, costEst: 80, dietType: "veg" },
  { name: "Vada pav (1 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 160, kcal: 330, protein: 7, carb: 44, fat: 14, fibre: 3, costEst: 35, dietType: "veg" },
  { name: "Samosa (1 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 90, kcal: 240, protein: 4, carb: 28, fat: 12, fibre: 3, costEst: 25, dietType: "veg" },
  { name: "Poha chivda (1 handful)", category: "snack", servingUnit: "handful", gramsPerUnit: 40, kcal: 200, protein: 4, carb: 24, fat: 10, fibre: 2, costEst: 20, dietType: "veg" },
  { name: "Idli fry with sambar", category: "breakfast", servingUnit: "plate", gramsPerUnit: 200, kcal: 320, protein: 9, carb: 52, fat: 9, fibre: 3, costEst: 50, dietType: "veg" },
  { name: "Methi thepla with pickle", category: "breakfast", servingUnit: "plate", gramsPerUnit: 160, kcal: 360, protein: 8, carb: 46, fat: 16, fibre: 4, costEst: 50, dietType: "veg" },
  { name: "Kachori (1 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 80, kcal: 220, protein: 4, carb: 22, fat: 13, fibre: 2, costEst: 25, dietType: "veg" },
  { name: "Bhel puri (1 plate)", category: "snack", servingUnit: "plate", gramsPerUnit: 150, kcal: 240, protein: 5, carb: 38, fat: 8, fibre: 3, costEst: 35, dietType: "veg" },
  { name: "Sev puri (4 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 120, kcal: 280, protein: 5, carb: 34, fat: 14, fibre: 3, costEst: 40, dietType: "veg" },
  { name: "Dahi puri (4 pc)", category: "snack", servingUnit: "piece", gramsPerUnit: 140, kcal: 260, protein: 7, carb: 36, fat: 10, fibre: 3, costEst: 45, dietType: "veg" },
  { name: "Misal pav (1 plate)", category: "lunch", servingUnit: "plate", gramsPerUnit: 280, kcal: 430, protein: 13, carb: 50, fat: 18, fibre: 8, costEst: 75, dietType: "veg" },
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
  { name: "Incline Barbell Press", musclePrimary: "chest", equipment: "gym", difficulty: "intermediate" },
  { name: "Decline Bench Press", musclePrimary: "chest", equipment: "gym", difficulty: "intermediate" },
  { name: "Dumbbell Bench Press", musclePrimary: "chest", equipment: "gym", difficulty: "beginner" },
  { name: "Chest Press Machine", musclePrimary: "chest", equipment: "gym", difficulty: "beginner" },
  { name: "Pec Deck Fly", musclePrimary: "chest", equipment: "gym", difficulty: "beginner" },
  { name: "Cable Crossover", musclePrimary: "chest", equipment: "gym", difficulty: "intermediate" },
  { name: "Deficit Push-up", musclePrimary: "chest", muscleSecondary: "triceps", equipment: "bodyweight", difficulty: "intermediate" },
  { name: "Diamond Push-up", musclePrimary: "triceps", muscleSecondary: "chest", equipment: "bodyweight", difficulty: "intermediate" },
  { name: "Pull-up", musclePrimary: "back", muscleSecondary: "biceps", equipment: "bodyweight", difficulty: "advanced" },
  { name: "Chin-up", musclePrimary: "back", muscleSecondary: "biceps", equipment: "bodyweight", difficulty: "advanced" },
  { name: "Dead Hang", musclePrimary: "back", equipment: "bodyweight", difficulty: "beginner" },
  { name: "One-arm Dumbbell Row", musclePrimary: "back", equipment: "dumbbell", difficulty: "beginner" },
  { name: "T-Bar Row", musclePrimary: "back", equipment: "gym", difficulty: "intermediate" },
  { name: "Chest-supported Row", musclePrimary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Meadows Row", musclePrimary: "back", equipment: "gym", difficulty: "intermediate" },
  { name: "Shrugs", musclePrimary: "back", muscleSecondary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Good Morning", musclePrimary: "back", muscleSecondary: "legs", equipment: "gym", difficulty: "intermediate" },
  { name: "Hyperextension", musclePrimary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Back Extension", musclePrimary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Front Squat", musclePrimary: "legs", equipment: "gym", difficulty: "advanced" },
  { name: "Hack Squat", musclePrimary: "legs", equipment: "gym", difficulty: "intermediate" },
  { name: "Bulgarian Split Squat", musclePrimary: "legs", equipment: "gym", difficulty: "intermediate" },
  { name: "Walking Lunge", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Reverse Lunge", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Box Step-up", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Leg Extension", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Seated Calf Raise", musclePrimary: "legs", equipment: "gym", difficulty: "beginner" },
  { name: "Hip Thrust", musclePrimary: "legs", equipment: "gym", difficulty: "intermediate" },
  { name: "Glute Bridge", musclePrimary: "legs", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Nordic Curl", musclePrimary: "legs", equipment: "bodyweight", difficulty: "advanced" },
  { name: "Single-leg RDL", musclePrimary: "legs", equipment: "dumbbell", difficulty: "intermediate" },
  { name: "Sumo Deadlift", musclePrimary: "legs", muscleSecondary: "back", equipment: "gym", difficulty: "advanced" },
  { name: "Trap Bar Deadlift", musclePrimary: "legs", muscleSecondary: "back", equipment: "gym", difficulty: "intermediate" },
  { name: "Arnold Press", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Dumbbell Shoulder Press", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Machine Shoulder Press", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Upright Row", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Cable Lateral Raise", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Front Raise", musclePrimary: "shoulders", equipment: "gym", difficulty: "beginner" },
  { name: "Preacher Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Concentration Curl", musclePrimary: "biceps", equipment: "dumbbell", difficulty: "beginner" },
  { name: "Spider Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "intermediate" },
  { name: "Cable Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "EZ Bar Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Reverse Curl", musclePrimary: "biceps", equipment: "gym", difficulty: "beginner" },
  { name: "Skull Crusher", musclePrimary: "triceps", equipment: "gym", difficulty: "intermediate" },
  { name: "Close-grip Bench Press", musclePrimary: "triceps", muscleSecondary: "chest", equipment: "gym", difficulty: "intermediate" },
  { name: "JM Press", musclePrimary: "triceps", equipment: "gym", difficulty: "advanced" },
  { name: "Cable Kickback", musclePrimary: "triceps", equipment: "gym", difficulty: "beginner" },
  { name: "Bench Dip", musclePrimary: "triceps", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Russian Twist", musclePrimary: "core", equipment: "gym", difficulty: "beginner" },
  { name: "Cable Crunch", musclePrimary: "core", equipment: "gym", difficulty: "beginner" },
  { name: "Crunches", musclePrimary: "core", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Mountain Climber", musclePrimary: "core", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Dead Bug", musclePrimary: "core", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Bird Dog", musclePrimary: "core", muscleSecondary: "back", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Side Plank", musclePrimary: "core", equipment: "bodyweight", difficulty: "beginner" },
  { name: "Farmer Carry", musclePrimary: "core", muscleSecondary: "back", equipment: "gym", difficulty: "beginner" },
  { name: "Pallof Press", musclePrimary: "core", equipment: "gym", difficulty: "beginner" },
  { name: "Ab Wheel Rollout", musclePrimary: "core", equipment: "gym", difficulty: "advanced" },
];

/* ------------------------------------------------------------------ */
/* Programmatic scale-out: sensible equipment/portion variants.       */
/* Runs at module load; deduped by name so seeding stays idempotent.  */
/* ------------------------------------------------------------------ */

const _exNames = new Set(EXERCISES_SEED.map((e) => e.name.toLowerCase()));
function pushEx(name: string, musclePrimary: string, equipment: string, difficulty: string) {
  const key = name.toLowerCase();
  if (_exNames.has(key)) return;
  _exNames.add(key);
  EXERCISES_SEED.push({ name, musclePrimary, equipment, difficulty });
}

const EX_VARIANTS: Record<string, string[]> = {
  chest: ["Bench Press", "Incline Press", "Decline Press", "Fly", "Pullover", "Svend Press", "Floor Press"],
  back: ["Row", "Pulldown", "Pullover", "Deadlift", "Shrug", "Row Machine", "Chest Row"],
  legs: ["Squat", "Leg Press", "Lunge", "Deadlift", "Calf Raise", "Leg Extension", "Hip Thrust", "Step-down"],
  shoulders: ["Press", "Lateral Raise", "Front Raise", "Rear Raise", "Shrug", "Upright Row", "External Rotation"],
  biceps: ["Curl", "Incline Curl", "Hammer Curl", "Preacher Curl", "Cable Curl", "Drag Curl"],
  triceps: ["Pushdown", "Extension", "Kickback", "Press", "Dip", "Overhead Press"],
  core: ["Crunch", "Twist", "Raise", "Plank", "Russian Twist", "Woodchopper", "Dead Bug"],
};
const EX_EQUIP: [string, string, string][] = [
  ["Barbell", "gym", "intermediate"],
  ["Dumbbell", "dumbbell", "beginner"],
  ["Cable", "gym", "beginner"],
  ["Machine", "gym", "beginner"],
  ["Smith Machine", "gym", "intermediate"],
  ["EZ Bar", "gym", "beginner"],
  ["Kettlebell", "dumbbell", "beginner"],
];
for (const [muscle, bases] of Object.entries(EX_VARIANTS)) {
  for (const base of bases) {
    for (const [label, equip, diff] of EX_EQUIP) {
      pushEx(`${label} ${base}`, muscle, equip, diff);
    }
  }
}
const BW_MOVES: Record<string, string[]> = {
  chest: ["Archer Push-up", "Pseudo Planche Push-up", "Wall Push-up", "Incline Push-up", "Decline Push-up", "Pike Push-up"],
  back: ["Superman Hold", "Prone Y-T-W", "Scapular Pull-up", "Inverted Row"],
  legs: ["Jump Squat", "Wall Sit", "Single-leg Glute Bridge", "Walking Lunge", "Calf Raise Hold"],
  shoulders: ["Wall Handstand Hold", "Pike Hold", "Scapular Push-up"],
  triceps: ["Chair Dip", "Tiger Bend Push-up", "Diamond Hold"],
  core: ["Hollow Body Hold", "Bicycle Crunch", "Reverse Crunch", "Flutter Kicks", "Bear Crawl Hold"],
  biceps: ["Towel Curl"],
};
for (const [muscle, names] of Object.entries(BW_MOVES)) {
  for (const n of names) pushEx(n, muscle, "bodyweight", "beginner");
}

const _foodNames = new Set(FOODS_SEED.map((f) => f.name.toLowerCase()));
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function pushFood(name: string, base: FoodSeed, factor: number) {
  const key = name.toLowerCase();
  if (_foodNames.has(key)) return;
  _foodNames.add(key);
  const j = 0.92 + (hashStr(name) % 17) / 100;
  const f = factor * j;
  FOODS_SEED.push({
    name,
    category: base.category,
    servingUnit: base.servingUnit,
    gramsPerUnit: Math.round(base.gramsPerUnit * f),
    kcal: Math.max(10, Math.round(base.kcal * f)),
    protein: Math.round(base.protein * f * 10) / 10,
    carb: Math.round(base.carb * f * 10) / 10,
    fat: Math.round(base.fat * f * 10) / 10,
    fibre: Math.round(base.fibre * f * 10) / 10,
    costEst: Math.max(5, Math.round(base.costEst * (0.85 + (hashStr(`${name}c`) % 40) / 100))),
    dietType: base.dietType,
  });
}
const FOOD_STYLES: [string, number][] = [
  ["Masala", 1.08],
  ["Home-style", 1],
  ["Tandoori", 1.05],
  ["Punjabi", 1.12],
  ["Gujarati", 0.97],
  ["South Indian", 0.95],
  ["Bengali", 1.03],
  ["Street-style", 1.15],
];
const FOOD_BASE_NAMES = [
  "Dal tadka (1 katori)",
  "Paneer bhurji 100g",
  "Chicken curry home-style 120g",
  "Rajma (1 katori)",
  "Chole (1 katori)",
  "Mixed veg sabzi (1 katori)",
  "Dal khichdi (1.5 katori)",
  "Cooked rice (1 katori)",
  "Sprouts chaat (1 katori)",
  "Curd / dahi (1 katori)",
  "Egg curry (2 eggs)",
  "Soya chunks sabzi 100g",
  "Poha with peanuts",
  "Upma vegetable",
  "Masala dosa (1)",
  "Grilled fish 120g",
  "Bhindi masala (1 katori)",
  "Palak paneer (1 katori)",
  "Aloo gobi (1 katori)",
  "Curd rice (1 katori)",
];
const _foodByName = new Map(FOODS_SEED.map((f) => [f.name, f]));
for (const baseName of FOOD_BASE_NAMES) {
  const base = _foodByName.get(baseName);
  if (!base) continue;
  for (const [style, factor] of FOOD_STYLES) {
    pushFood(`${style} ${baseName}`, base, factor);
  }
}
const PORTION_BASES = [
  "Paneer bhurji 100g",
  "Soya chunks sabzi 100g",
  "Chicken curry home-style 120g",
  "Grilled fish 120g",
  "Whey protein (1 scoop)",
  "Roasted chana (30g)",
  "Dal tadka (1 katori)",
  "Rajma (1 katori)",
  "Curd / dahi (1 katori)",
  "Boiled eggs (2)",
  "Sprouts chaat (1 katori)",
  "Tofu stir-fry (1 katori)",
];
for (const baseName of PORTION_BASES) {
  const base = _foodByName.get(baseName);
  if (!base) continue;
  for (const [label, factor] of [
    ["small portion", 0.6],
    ["120g", 1.2],
    ["150g", 1.5],
    ["200g", 2],
    ["double portion", 2],
  ] as [string, number][]) {
    const clean = baseName.replace(/\s*\(.*?\)\s*/g, "").replace(/\s*\d+g\s*/g, "").trim();
    pushFood(`${clean} (${label})`, base, factor);
  }
}

/* Extra grip/tempo exercise variants + more regional food styles. */
const GRIP_PREFIXES = ["Wide Grip", "Close Grip", "Reverse Grip", "Single-arm", "Alternating", "Pause"];
for (const [muscle, bases] of Object.entries(EX_VARIANTS)) {
  for (const base of bases) {
    for (const prefix of GRIP_PREFIXES) {
      // Only plausible equipment per prefix family to avoid nonsense combos.
      if (prefix === "Single-arm" || prefix === "Alternating") {
        pushEx(`${prefix} Dumbbell ${base}`, muscle, "dumbbell", "beginner");
      } else if (prefix === "Pause") {
        pushEx(`Pause ${base}`, muscle, "gym", "intermediate");
      } else {
        pushEx(`${prefix} ${base}`, muscle, "gym", "intermediate");
      }
    }
  }
}
const FOOD_STYLES_2: [string, number][] = [
  ["Hyderabadi", 1.1],
  ["Rajasthani", 1.09],
  ["Maharashtrian", 1.04],
  ["Chettinad", 1.07],
  ["Malabar", 1.02],
  ["Kashmiri", 1.0],
  ["Lucknowi", 1.06],
  ["Goan", 1.03],
];
const FOOD_BASE_NAMES_2 = [
  "Banana (1 medium)",
  "Apple (1 medium)",
  "Buttermilk chaas (1 glass)",
  "Whey protein (1 scoop)",
  "Boiled eggs (2)",
  "Peanut butter sandwich",
  "Daliya vegetable (1 katori)",
  "Moong dal chilla (3 pc)",
  "Idli sambar (3 pc + 1 katori)",
  "Bread omelette (2 eggs)",
  "Roti (2 pc)",
  "Soya chunks sabzi 100g",
  "Mixed dal tadka (1 katori)",
  "Brown rice (1 katori)",
  "Masoor dal (1 katori)",
];
const _foodByName2 = new Map(FOODS_SEED.map((f) => [f.name, f]));
for (const baseName of FOOD_BASE_NAMES_2) {
  const base = _foodByName2.get(baseName);
  if (!base) continue;
  for (const [style, factor] of FOOD_STYLES_2) {
    pushFood(`${style} ${baseName}`, base, factor);
  }
  for (const [style, factor] of FOOD_STYLES) {
    pushFood(`${style} ${baseName}`, base, factor);
  }
}
