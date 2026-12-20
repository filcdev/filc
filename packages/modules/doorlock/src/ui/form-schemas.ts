import { z } from 'zod';

export const cardBaseSchema = z.object({
  authorizedDeviceIds: z.array(z.string()),
  cardData: z.string(),
  enabled: z.boolean(),
  frozen: z.boolean(),
  name: z.string().min(1, 'Name is required'),
  userId: z.string().nullable(),
});

export const createCardSchema = cardBaseSchema.refine(
  (d) => d.cardData.trim().length > 0,
  { message: 'Card UID is required', path: ['cardData'] }
);

export const updateCardSchema = cardBaseSchema;

export const otaUpdateSchema = z.object({
  url: z.string().trim().min(1, 'Firmware URL is required'),
});
