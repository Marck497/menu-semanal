// Información nutricional: kcal y macros (proteína, hidratos, grasa).
// Los valores de ingredientes son aproximados (tablas de composición
// habituales) y sirven para orientarse, no para una dieta clínica.

const ZERO = Object.freeze({ kcal: 0, protein: 0, carbs: 0, fat: 0 });

export function ingredientNutrition(ing, qty) {
  const factor = ing.unit === 'ud' ? qty : qty / 100;
  const [kcal, protein, carbs, fat] = ing.n;
  return { kcal: kcal * factor, protein: protein * factor, carbs: carbs * factor, fat: fat * factor };
}

export function addNutrition(a, b) {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

/** Nutrición de una ración de la receta. */
export function recipeNutrition(recipe, getIngredient) {
  let total = { ...ZERO };
  for (const { id, qty } of recipe.ingredients) {
    const ing = getIngredient(id);
    if (ing) total = addNutrition(total, ingredientNutrition(ing, qty));
  }
  return roundNutrition(total);
}

export function roundNutrition(n) {
  return {
    kcal: Math.round(n.kcal),
    protein: Math.round(n.protein),
    carbs: Math.round(n.carbs),
    fat: Math.round(n.fat),
  };
}
