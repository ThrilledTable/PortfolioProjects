import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Macros } from '../types';
import { ApiError, apiRequest } from '../api/client';

export interface ScannedLabel {
  readable: boolean;
  name: string;
  brand: string;
  servingLabel: string;
  servingsPerContainer: number;
  note: string;
  perServing: Macros;
}

interface RawLabel {
  readable?: boolean;
  name?: string;
  brand?: string;
  servingLabel?: string;
  servingsPerContainer?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  note?: string;
}

export type ScanOutcome =
  | { status: 'ok'; label: ScannedLabel }
  | { status: 'cancelled' }
  | { status: 'no-permission' }
  | { status: 'not-configured' }
  | { status: 'rate-limited' }
  | { status: 'too-large' }
  | { status: 'failed'; message: string };

/**
 * A phone camera shot is several megabytes and far more pixels than the panel
 * needs. Downscaling before upload keeps us under the endpoint's size cap,
 * makes the round trip quick on gym wifi, and costs fewer image tokens.
 */
const MAX_EDGE = 1400;
const JPEG_QUALITY = 0.7;

async function shrink(uri: string): Promise<{ base64: string } | null> {
  const result = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: MAX_EDGE } }], {
    compress: JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true,
  });
  return result.base64 ? { base64: result.base64 } : null;
}

const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export async function scanLabel(source: 'camera' | 'library'): Promise<ScanOutcome> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: 'no-permission' };
  }

  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 1, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({
          quality: 1,
          mediaTypes: ['images'],
          allowsEditing: false,
        });

  if (picked.canceled || !picked.assets?.[0]?.uri) return { status: 'cancelled' };

  let base64: string;
  try {
    const shrunk = await shrink(picked.assets[0].uri);
    if (!shrunk) return { status: 'failed', message: 'Could not read that photo.' };
    base64 = shrunk.base64;
  } catch {
    return { status: 'failed', message: 'Could not read that photo.' };
  }

  try {
    const raw = await apiRequest<RawLabel>('/api/nutrition-label', {
      method: 'POST',
      body: { image: base64, mediaType: 'image/jpeg' },
      // A vision model reading a dense panel can take well over the default.
      timeoutMs: 60_000,
    });
    return {
      status: 'ok',
      label: {
        readable: raw.readable !== false,
        name: str(raw.name),
        brand: str(raw.brand),
        servingLabel: str(raw.servingLabel) || '1 serving',
        servingsPerContainer: num(raw.servingsPerContainer),
        note: str(raw.note),
        perServing: {
          calories: Math.round(num(raw.calories)),
          protein: Math.round(num(raw.protein) * 10) / 10,
          carbs: Math.round(num(raw.carbs) * 10) / 10,
          fat: Math.round(num(raw.fat) * 10) / 10,
        },
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 503) return { status: 'not-configured' };
      if (error.status === 429) return { status: 'rate-limited' };
      if (error.status === 413) return { status: 'too-large' };
    }
    return { status: 'failed', message: 'Could not read the label. Try again, or enter it by hand.' };
  }
}
