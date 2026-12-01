import { z } from 'zod';
import { CURRENCY_VALUES } from '@/constants/currencies';
import { productNameSchema } from '@/lib/product-name';
import { EXPIRY_DATE_ERROR_MESSAGE, isPastExpiryDate } from '@/lib/expiry';

const MAX_PRICE = 99_999_999.99;
const MAX_QTY = 2_147_483_647;

const productName = productNameSchema(200);

export const rfqItemSchema = z.object({
  productName: productName,
  quantity: z
    .number({ message: 'Quantity is required' })
    .int({ message: 'Quantity must be a whole number' })
    .min(1, { message: 'Quantity must be at least 1' })
    .max(MAX_QTY, { message: `Quantity cannot exceed ${MAX_QTY.toLocaleString()}` }),
  specifications: z
    .string()
    .max(2000, 'Specifications must be at most 2000 characters')
    .optional()
    .or(z.literal('')),
  notes: z
    .string()
    .max(2000, 'Notes must be at most 2000 characters')
    .optional()
    .or(z.literal('')),
  productImageUrl: z
    .string()
    .max(500, 'Image URL must be at most 500 characters')
    .optional()
    .or(z.literal('')),
});

export type RfqItemFormData = z.infer<typeof rfqItemSchema>;

export const rfqSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z
    .string()
    .max(5000, 'Description must be at most 5000 characters')
    .optional()
    .or(z.literal('')),
  deadline: z
    .string()
    .optional()
    .or(z.literal('')),
  requiredDeliveryDate: z
    .string()
    .optional()
    .or(z.literal('')),
  items: z
    .array(rfqItemSchema)
    .min(1, 'At least one item is required'),
});

export type RfqFormData = z.infer<typeof rfqSchema>;

export const createRfqSchema = rfqSchema;
export const updateRfqSchema = rfqSchema;

export const updateRfqMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters')
    .optional(),
  description: z
    .string()
    .max(5000, 'Description must be at most 5000 characters')
    .optional()
    .or(z.literal('')),
  deadline: z
    .string()
    .optional()
    .or(z.literal('')),
  requiredDeliveryDate: z
    .string()
    .optional()
    .or(z.literal('')),
  maxQuotations: z
    .number({ message: 'Max quotations must be a number' })
    .int({ message: 'Max quotations must be a whole number' })
    .min(1, 'Must be at least 1')
    .max(MAX_QTY, { message: `Value cannot exceed ${MAX_QTY.toLocaleString()}` })
    .optional()
    .or(z.literal('')),
});

export type UpdateRfqMetaFormData = z.infer<typeof updateRfqMetaSchema>;

export const quotationItemSchema = z.object({
  rfqItemId: z.string().min(1),
  unitPrice: z
    .number({ message: 'Unit price is required' })
    .min(0.01, 'Price must be at least 0.01')
    .max(MAX_PRICE, `Price cannot exceed ${MAX_PRICE.toLocaleString()}`),
  currency: z.enum(CURRENCY_VALUES as [string, ...string[]]).optional().or(z.literal('')),
  discountPercent: z
    .number({ message: 'Discount must be a number' })
    .min(0, 'Discount cannot be negative')
    .max(100, 'Discount cannot exceed 100%')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  promoQuantity: z
    .number({ message: 'Promo quantity must be a number' })
    .int('Promo quantity must be a whole number')
    .min(0, 'Promo quantity cannot be negative')
    .max(MAX_QTY, `Promo quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  freeUnits: z
    .number({ message: 'Free units must be a number' })
    .int('Free units must be a whole number')
    .min(0, 'Free units cannot be negative')
    .max(MAX_QTY, `Free units cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  availability: z.enum(['FULL', 'PARTIAL', 'UNAVAILABLE'], { message: 'Availability is required' }),
  availableQuantity: z
    .number({ message: 'Available quantity must be a number' })
    .int('Available quantity must be a whole number')
    .min(0, 'Available quantity cannot be negative')
    .max(MAX_QTY, `Available quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  expiryDate: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine((v) => !isPastExpiryDate(v), EXPIRY_DATE_ERROR_MESSAGE),
  moq: z
    .number({ message: 'MOQ must be a number' })
    .int('MOQ must be a whole number')
    .min(0, 'MOQ cannot be negative')
    .max(MAX_QTY, `MOQ cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  notes: z.string().max(2000).optional().or(z.literal('')),
});

export const quotationSchema = z.object({
  notes: z.string().max(5000).optional().or(z.literal('')),
  deliveryDate: z.string().optional().or(z.literal('')),
  validUntil: z.string().optional().or(z.literal('')),
  items: z.array(quotationItemSchema).min(1, 'At least one item is required'),
});

export type QuotationFormData = z.infer<typeof quotationSchema>;
export type QuotationItemFormData = z.infer<typeof quotationItemSchema>;

// ---------------------------------------------------------------------------
// Urgent (emergency) order schemas
// ---------------------------------------------------------------------------

/** One product line on an urgent request — name + quantity only. */
export const urgentOrderItemSchema = z.object({
  productName: productName,
  quantity: z
    .number({ message: 'Quantity is required' })
    .int({ message: 'Quantity must be a whole number' })
    .min(1, { message: 'Quantity must be at least 1' })
    .max(MAX_QTY, { message: `Quantity cannot exceed ${MAX_QTY.toLocaleString()}` }),
  productImageUrl: z
    .string()
    .max(500, 'Image URL must be at most 500 characters')
    .optional()
    .or(z.literal('')),
});

export type UrgentOrderItemFormData = z.infer<typeof urgentOrderItemSchema>;

/** Pharmacy quick-create: N product lines + supplier selection. No title/dates. */
export const urgentOrderSchema = z.object({
  items: z.array(urgentOrderItemSchema).min(1, 'At least one item is required'),
  notes: z
    .string()
    .max(2000, 'Notes must be at most 2000 characters')
    .optional()
    .or(z.literal('')),
  supplierIds: z.array(z.string()).min(1, 'Select at least one supplier'),
  maxQuotations: z
    .number({ message: 'Max quotations must be a number' })
    .int({ message: 'Max quotations must be a whole number' })
    .min(1, 'Must be at least 1')
    .max(MAX_QTY, { message: `Value cannot exceed ${MAX_QTY.toLocaleString()}` })
    .optional()
    .or(z.literal('')),
});

export type UrgentOrderFormData = z.infer<typeof urgentOrderSchema>;

/**
 * Supplier quick response on an URGENT order: unit price + expiry required,
 * discount/promo optional. No availability/MOQ/delivery-date fields — the
 * backend rejects partial or unavailable responses outright.
 */
export const urgentQuotationItemSchema = z.object({
  rfqItemId: z.string().min(1),
  unitPrice: z
    .number({ message: 'Unit price is required' })
    .min(0.01, 'Price must be at least 0.01')
    .max(MAX_PRICE, `Price cannot exceed ${MAX_PRICE.toLocaleString()}`),
  expiryDate: z
    .string()
    .min(1, 'Expiry date is required')
    .refine((v) => !isPastExpiryDate(v), EXPIRY_DATE_ERROR_MESSAGE),
  discountPercent: z
    .number({ message: 'Discount must be a number' })
    .min(0, 'Discount cannot be negative')
    .max(100, 'Discount cannot exceed 100%')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  promoQuantity: z
    .number({ message: 'Promo quantity must be a number' })
    .int('Promo quantity must be a whole number')
    .min(0, 'Promo quantity cannot be negative')
    .max(MAX_QTY, `Promo quantity cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  freeUnits: z
    .number({ message: 'Free units must be a number' })
    .int('Free units must be a whole number')
    .min(0, 'Free units cannot be negative')
    .max(MAX_QTY, `Free units cannot exceed ${MAX_QTY.toLocaleString()}`)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
});

export const urgentQuotationSchema = z.object({
  items: z.array(urgentQuotationItemSchema).min(1, 'At least one item is required'),
});

export type UrgentQuotationFormData = z.infer<typeof urgentQuotationSchema>;
