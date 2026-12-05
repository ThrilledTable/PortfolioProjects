export const MUSCLE_GROUPS = [
  'Traps',
  'Abs',
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Forearms',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT_TYPES = [
  'Barbell',
  'Dumbbell',
  'Cable',
  'Machine',
  'Bodyweight',
  'Other',
] as const;

export type Equipment = (typeof EQUIPMENT_TYPES)[number];

/**
 * How you'd narrow things down standing in the gym: what kind of kit is it.
 * Equipment stays the finer-grained field -- a cable crossover and a leg press
 * are both machines, but you still want to know which.
 */
export const EQUIPMENT_CATEGORIES = ['Free Weight', 'Machine', 'Bodyweight', 'Other'] as const;

export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

export const EQUIPMENT_CATEGORY: Record<Equipment, EquipmentCategory> = {
  Barbell: 'Free Weight',
  Dumbbell: 'Free Weight',
  Cable: 'Machine',
  Machine: 'Machine',
  Bodyweight: 'Bodyweight',
  Other: 'Other',
};

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  custom?: boolean;
  /**
   * A cue or reminder pinned to this exercise. It belongs to the exercise
   * rather than a session, so it shows every time the exercise comes up,
   * in any plan.
   */
  note?: string;
}

export interface TargetSet {
  id: string;
  repRange: string;
  rir: number;
  restSeconds: number;
}

export interface TemplateExercise {
  id: string;
  exerciseId: string;
  sets: TargetSet[];
  /**
   * Exercises sharing a group id are a superset: performed back to back with
   * no rest between them, resting only after the last one. Adjacency is not
   * enforced by the type -- `groupedExercises` in utils/supersets treats a
   * group as broken if something ungrouped sits between its members.
   */
  supersetGroup?: string;
}

export interface MesoDay {
  id: string;
  name: string;
  muscleGroups: MuscleGroup[];
  exercises: TemplateExercise[];
}

export interface Mesocycle {
  id: string;
  name: string;
  weeks: number;
  days: MesoDay[];
  deloadWeeks: number[];
  /**
   * The block this one was generated from. Day ids are carried over with it,
   * which is what lets week 1 of a new block read last block's loads instead
   * of re-testing every lift from nothing.
   */
  continuesFrom?: string;
}

export type SetType = 'warmup' | 'working' | 'drop';

export interface LoggedSet {
  id: string;
  weight: string;
  reps: string;
  rir: string;
  logged: boolean;
  type: SetType;
  /**
   * Deliberately not done. A skipped set counts as settled so the exercise can
   * finish, but it is never `logged`, so it adds nothing to volume and nothing
   * to next week's suggestion. Deleting the set would lose the fact that it was
   * planned at all; this keeps it.
   */
  skipped?: boolean;
}

export type PainFlag = 'none' | 'mild' | 'sharp';
export type PumpLevel = 'low' | 'medium' | 'high';
export type EffortLevel = 'easy' | 'moderate' | 'hard' | 'max';

export interface MuscleFeedback {
  pump: PumpLevel;
  effort: EffortLevel;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  sets: LoggedSet[];
  painFlag?: PainFlag;
}

export interface WorkoutSession {
  id: string;
  mesoId: string;
  mesoName: string;
  week: number;
  dayId: string;
  dayName: string;
  date: string;
  completedAt?: string;
  notes?: string;
  exercises: SessionExercise[];
  muscleFeedback?: Partial<Record<MuscleGroup, MuscleFeedback>>;
}

export interface ActivePosition {
  mesoId: string;
  week: number;
  dayIndex: number;
}

export type WeightUnit = 'lbs' | 'kg';

/** A body-weight reading. `weight` is canonical lbs like every other weight. */
export interface BodyweightEntry {
  id: string;
  /** ISO date-time the reading was taken. */
  date: string;
  weight: number;
  note?: string;
}

export interface Settings {
  unit: WeightUnit;
  defaultRestSeconds: number;
  /** Fire a local notification when the rest timer runs out while the app is backgrounded. */
  restTimerNotifications: boolean;
  /** Hold the screen on while a workout is in progress. */
  keepAwakeDuringWorkout: boolean;
  /** Last bar weight picked in the plate calculator, in the display unit's own terms. */
  barWeight: number;
  /** What a day is aiming at. Zero on a macro means "not tracking that one". */
  macroTargets: Macros;
}

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------

export const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** Calories plus the three macros, in grams. */
export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const EMPTY_MACROS: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 };

/** A food you can log again: a label you scanned, a barcode, or one you typed. */
export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  /** The serving as the label words it, e.g. "1 cup (240 ml)". Display only. */
  servingLabel: string;
  perServing: Macros;
  /** Set when it came from a barcode, so the same product is found again. */
  barcode?: string;
  /** How it got here, for the "where did this come from" line. */
  source?: 'label' | 'barcode' | 'manual';
}

export interface RecipeIngredient {
  foodId: string;
  /** Servings of that food in the whole recipe, not per portion. */
  servings: number;
}

/** Several foods logged as one thing. */
export interface Recipe {
  id: string;
  name: string;
  /** Portions the whole recipe makes; one logged portion is 1/makes of it. */
  makes: number;
  ingredients: RecipeIngredient[];
}

export interface FoodLogEntry {
  id: string;
  /** The local calendar day, YYYY-MM-DD. */
  date: string;
  meal: MealSlot;
  /**
   * Name and macros are COPIES taken at the moment of logging, not looked up
   * through `foodId`. Correcting a food's label later must not silently rewrite
   * what you ate last week.
   */
  name: string;
  servings: number;
  macros: Macros;
  foodId?: string;
  recipeId?: string;
}
