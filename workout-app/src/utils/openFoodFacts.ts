import { FoodItem, Macros } from '../types';

/**
 * Open Food Facts barcode lookup. Free, no key, CORS-enabled, so the app calls
 * it directly rather than through our own API -- nothing here costs money or
 * needs a secret.
 */
const ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product';
const FIELDS = 'product_name,brands,serving_size,serving_quantity,nutriments';

/** Their nutriments object: every value optional, names fixed by the API. */
interface Nutriments {
  'energy-kcal_serving'?: number;
  'energy-kcal_100g'?: number;
  proteins_serving?: number;
  proteins_100g?: number;
  carbohydrates_serving?: number;
  carbohydrates_100g?: number;
  fat_serving?: number;
  fat_100g?: number;
}

export type BarcodeLookup =
  | { status: 'found'; food: Omit<FoodItem, 'id'>; perHundredGrams: boolean }
  | { status: 'not-found' }
  | { status: 'no-nutrition' }
  | { status: 'error' };

const num = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const round1 = (n: number) => Math.round(n * 10) / 10;

export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<BarcodeLookup> {
  const code = barcode.trim();
  if (!/^\d{6,14}$/.test(code)) return { status: 'not-found' };

  let payload: { status?: number; product?: Record<string, unknown> };
  try {
    const response = await fetch(`${ENDPOINT}/${code}.json?fields=${FIELDS}`, { signal });
    // A missing product answers 404 on this endpoint, and `status` is 1 only
    // when it was found -- check both rather than trusting either alone.
    if (!response.ok) return response.status === 404 ? { status: 'not-found' } : { status: 'error' };
    payload = (await response.json()) as typeof payload;
  } catch {
    return { status: 'error' };
  }

  const product = payload.product;
  if (payload.status !== 1 || !product) return { status: 'not-found' };

  const nutriments = (product.nutriments ?? {}) as Nutriments;
  const servingLabelRaw = typeof product.serving_size === 'string' ? product.serving_size : '';

  // Prefer the per-serving figures. Plenty of entries only carry per-100 g, in
  // which case that IS the serving, and the caller has to say so.
  const hasServing = typeof nutriments['energy-kcal_serving'] === 'number';
  const perHundredGrams = !hasServing;

  const perServing: Macros = hasServing
    ? {
        calories: Math.round(num(nutriments['energy-kcal_serving'])),
        protein: round1(num(nutriments.proteins_serving)),
        carbs: round1(num(nutriments.carbohydrates_serving)),
        fat: round1(num(nutriments.fat_serving)),
      }
    : {
        calories: Math.round(num(nutriments['energy-kcal_100g'])),
        protein: round1(num(nutriments.proteins_100g)),
        carbs: round1(num(nutriments.carbohydrates_100g)),
        fat: round1(num(nutriments.fat_100g)),
      };

  // An entry with a name but no numbers is worse than nothing: it would log a
  // zero-calorie food that looks real.
  if (perServing.calories === 0 && perServing.protein === 0 && perServing.carbs === 0 && perServing.fat === 0) {
    return { status: 'no-nutrition' };
  }

  const name = typeof product.product_name === 'string' ? product.product_name.trim() : '';
  const brands = typeof product.brands === 'string' ? product.brands.trim() : '';

  return {
    status: 'found',
    perHundredGrams,
    food: {
      name: name || `Barcode ${code}`,
      // The field is a comma-separated list; the first is the brand proper.
      brand: brands ? brands.split(',')[0].trim() : undefined,
      servingLabel: hasServing ? servingLabelRaw || '1 serving' : '100 g',
      perServing,
      barcode: code,
      source: 'barcode',
    },
  };
}
