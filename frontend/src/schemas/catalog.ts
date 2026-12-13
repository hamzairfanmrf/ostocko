import { z } from 'zod';
import { CURRENCY_VALUES } from '@/constants/currencies';
import { productNameSchema } from '@/lib/product-name';
import { EXPIRY_DATE_ERROR_MESSAGE, isPastExpiryDate } from '@/lib/expiry';

const MAX_PRICE = 99_999_999.99;
const MAX_QTY = 2_147_483_647;

export const addCatalogProductSchema = z.object({
  productName: productNameSchema(500),
  description: z.string().max(2000).optional().or(z.literal('')),
  imageUrl: z.string().max(2048).optional().or(z.literal('')),
  catalogId: z.string().optional().or(z.literal('')),
  // Optional: wholesaler listings often give only the UG rate.
  unitPrice: z
    .union([
      z.literal(''),
      z.coerce
        .number({ error: 'Unit price must be a number' })
        .min(0.01, 'Unit price must be at least 0.01')
        .max(MAX_PRICE, `Unit price cannot exceed ${MAX_PRICE.toLocaleString()}`),
    ])
    .optional(),
  ugPercent: z
    .union([
      z.literal(''),
      z.coerce
        .number({ error: 'UG must be a number' })
        .min(0, 'UG cannot be negative')
        .max(1000, 'UG cannot exceed 1000%'),
    ])
    .optional(),
  discountPercent: z.coerce
    .number()
    .min(0, 'Discount cannot be negative')
    .max(100, 'Discount cannot exceed 100%')
    .optional(),
  quantity: z.coerce
    .number()
    .int('Quantity must be a whole number')
    .min(0, 'Quantity cannot be negative')
    .max(MAX_QTY, `Quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional(),
  promoQuantity: z.coerce
    .number()
    .int('Promo quantity must be a whole number')
    .min(0, 'Promo quantity cannot be negative')
    .max(MAX_QTY, `Promo quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional(),
  freeQuantity: z.coerce
    .number()
    .int('Free quantity must be a whole number')
    .min(0, 'Free quantity cannot be negative')
    .max(MAX_QTY, `Free quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional(),
  manufacturer: z
    .string()
    .max(500, 'Manufacturer must be at most 500 characters')
    .optional(),
  expiryDate: z
    .string()
    .optional()
    .refine((v) => !isPastExpiryDate(v), EXPIRY_DATE_ERROR_MESSAGE),
  currency: z
    .enum(CURRENCY_VALUES as [string, ...string[]])
    .optional()
    .or(z.literal('')),
});

export interface AddCatalogProductInput {
  productName: string;
  description?: string;
  imageUrl?: string;
  catalogId?: string;
  unitPrice?: number;
  ugPercent?: number;
  discountPercent?: number;
  quantity?: number;
  promoQuantity?: number;
  freeQuantity?: number;
  manufacturer?: string;
  expiryDate?: string;
  currency?: string;
}
