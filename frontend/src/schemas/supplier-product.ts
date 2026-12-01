import { z } from 'zod';
import { CURRENCY_VALUES } from '@/constants/currencies';
import { productNameSchema } from '@/lib/product-name';
import { EXPIRY_DATE_ERROR_MESSAGE, isPastExpiryDate } from '@/lib/expiry';

const MAX_PRICE = 99_999_999.99;
const MAX_QTY = 2_147_483_647;

const productName = productNameSchema(500);

export const supplierProductSchema = z.object({
  productName: productName,
  description: z.string().max(2000).optional().or(z.literal('')),
  imageUrl: z.string().max(2048).optional().or(z.literal('')),
  unitPrice: z.coerce
    .number({ error: 'Unit price is required' })
    .min(0.01, 'Unit price must be at least 0.01')
    .max(MAX_PRICE, `Unit price cannot exceed ${MAX_PRICE.toLocaleString()}`)
    .optional()
    .or(z.literal('')),
  currency: z.enum(CURRENCY_VALUES as [string, ...string[]]).optional().or(z.literal('')),
  discountPercent: z.coerce
    .number({ error: 'Discount must be a number' })
    .min(0, 'Discount cannot be negative')
    .max(100, 'Discount cannot exceed 100%')
    .optional()
    .or(z.literal('')),
  quantity: z.coerce
    .number({ error: 'Quantity is required' })
    .int('Quantity must be a whole number')
    .min(0, 'Quantity cannot be negative')
    .max(MAX_QTY, `Quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal('')),
  promoQuantity: z.coerce
    .number({ error: 'Promo quantity must be a number' })
    .int('Promo quantity must be a whole number')
    .min(0, 'Promo quantity cannot be negative')
    .max(MAX_QTY, `Promo quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal('')),
  freeQuantity: z.coerce
    .number({ error: 'Free quantity must be a number' })
    .int('Free quantity must be a whole number')
    .min(0, 'Free quantity cannot be negative')
    .max(MAX_QTY, `Free quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal('')),
  manufacturer: z.string().max(500).optional().or(z.literal('')),
  expiryDate: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine((v) => !isPastExpiryDate(v), EXPIRY_DATE_ERROR_MESSAGE),
  isActive: z.boolean().optional(),
  catalogId: z.string().optional().or(z.literal('')),
});
export type SupplierProductInput = z.infer<typeof supplierProductSchema>;

export const supplierProductCreateSchema = supplierProductSchema.extend({
  productName: productName,
});
export type SupplierProductCreateInput = z.infer<typeof supplierProductCreateSchema>;
