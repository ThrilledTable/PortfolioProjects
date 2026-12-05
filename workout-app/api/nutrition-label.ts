import Anthropic from '@anthropic-ai/sdk';
import { ApiRequest, ApiResponse, guardMethod, sendError } from './_lib/http';
import { LABEL_SCAN_BY_IP, clientIp, takeToken } from './_lib/memoryRateLimit';

/** Roughly 1.5 MB of image once base64 overhead is removed. */
const MAX_BASE64_LENGTH = 2_000_000;

const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type AllowedMediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

const SYSTEM_PROMPT = `You read the Nutrition Facts panel in a photo and return what it says.

Rules:
- Report the PER SERVING column. Many labels also print a per-container column; ignore it.
- servingLabel is the serving exactly as printed, e.g. "2/3 cup (55g)" or "1 bar (40 g)".
- Protein, carbohydrate and fat are grams. Use total carbohydrate, not net carbs, and total fat.
- Round nothing and convert nothing. Report the numbers the label shows.
- name is the food, not the marketing line. brand only if it is clearly printed.
- If the photo is not a nutrition label, or the panel is unreadable, set readable to false
  and leave the numbers at 0. Do not guess at a number you cannot see.`;

const RESULT_SCHEMA = {
  type: 'object' as const,
  properties: {
    readable: { type: 'boolean' as const },
    name: { type: 'string' as const },
    brand: { type: 'string' as const },
    servingLabel: { type: 'string' as const },
    servingsPerContainer: { type: 'number' as const },
    calories: { type: 'number' as const },
    protein: { type: 'number' as const },
    carbs: { type: 'number' as const },
    fat: { type: 'number' as const },
    note: {
      type: 'string' as const,
      description: 'One short sentence when something was unclear; empty otherwise.',
    },
  },
  required: [
    'readable',
    'name',
    'brand',
    'servingLabel',
    'servingsPerContainer',
    'calories',
    'protein',
    'carbs',
    'fat',
    'note',
  ],
  additionalProperties: false,
};

/**
 * Reads a photographed nutrition label. Unauthenticated, because the app works
 * without an account, so it is rate limited per instance and capped on size --
 * see `_lib/memoryRateLimit.ts` for what that does and does not protect.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!guardMethod(req, res, ['POST'])) return;
  try {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      // Same shape as the database's not_configured: a setup step the repo
      // cannot do for you, reported without describing the environment.
      res.status(503).json({ error: 'not_configured' });
      return;
    }

    if (!takeToken(LABEL_SCAN_BY_IP, clientIp(req.headers))) {
      res.status(429).json({ error: 'rate_limited' });
      return;
    }

    const body = (req.body ?? {}) as { image?: unknown; mediaType?: unknown };
    const image = typeof body.image === 'string' ? body.image : '';
    const mediaType = typeof body.mediaType === 'string' ? body.mediaType : 'image/jpeg';

    if (!image) {
      res.status(400).json({ error: 'image_required' });
      return;
    }
    if (image.length > MAX_BASE64_LENGTH) {
      res.status(413).json({ error: 'image_too_large' });
      return;
    }
    if (!ALLOWED_MEDIA_TYPES.includes(mediaType as AllowedMediaType)) {
      res.status(400).json({ error: 'unsupported_media_type' });
      return;
    }

    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: process.env.NUTRITION_MODEL || 'claude-opus-5-5',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      output_config: { format: { type: 'json_schema', schema: RESULT_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType as AllowedMediaType, data: image },
            },
            { type: 'text', text: 'Read this nutrition label.' },
          ],
        },
      ],
    });

    // A safety decline comes back as a 200 with no usable content, so check the
    // stop reason before reading the blocks.
    if (message.stop_reason === 'refusal') {
      res.status(422).json({ error: 'refused' });
      return;
    }

    const text = message.content.find((block) => block.type === 'text');
    if (!text || text.type !== 'text') {
      res.status(502).json({ error: 'no_result' });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text.text) as Record<string, unknown>;
    } catch {
      res.status(502).json({ error: 'unparseable' });
      return;
    }

    res.status(200).json(parsed);
  } catch (error) {
    sendError(res, error);
  }
}
