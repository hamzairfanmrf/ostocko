import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AppErrorOptions } from './app-error';
import { reasonPhrase } from './app-error';

/**
 * NestJS does not ship a 429 exception class; define one so 429 errors carry
 * the correct status and reason phrase through the global filter.
 */
export class TooManyRequestsException extends HttpException {
  constructor(response: string | Record<string, unknown>) {
    super(response, HttpStatus.TOO_MANY_REQUESTS);
  }
}

const ERRORS = {
  // Auth — signup / login
  EMAIL_ALREADY_EXISTS: [409, 'A user with this email already exists'],
  INVALID_CREDENTIALS: [401, 'Invalid email or password'],
  TWO_FACTOR_REQUIRED: [
    403,
    'Enter the 6-digit code from your authenticator app',
  ],
  TWO_FACTOR_SETUP_REQUIRED: [
    403,
    'Two-step login must be set up before you can sign in',
  ],
  TWO_FACTOR_INVALID: [
    400,
    'That code is not valid. Check the time on your phone and try the next code.',
  ],
  EMAIL_NOT_VERIFIED: [401, 'Please verify your email before signing in'],
  EMAIL_ALREADY_VERIFIED: [
    409,
    'This email is already verified. You can sign in now.',
  ],
  ACCOUNT_DEACTIVATED: [401, 'This account has been deactivated'],

  // Tokens
  MISSING_AUTH_TOKEN: [401, 'Missing authorization token'],
  MISSING_REFRESH_TOKEN: [401, 'No refresh token provided'],
  INVALID_ACCESS_TOKEN: [401, 'Invalid or expired token'],
  INVALID_REFRESH_TOKEN: [401, 'Invalid or expired refresh token'],
  INVALID_VERIFICATION_TOKEN: [400, 'Invalid or expired verification token'],
  INVALID_RESET_TOKEN: [400, 'Invalid or expired reset token'],
  SESSION_INVALID: [401, 'Session is no longer valid. Please sign in again.'],

  // User
  USER_NOT_FOUND: [404, 'User not found'],
  USER_NOT_IN_ORG: [404, 'User not found in your organization'],
  USER_NO_ORG: [403, 'User does not belong to an organization'],

  // Organization
  ORG_NOT_FOUND: [404, 'Organization not found'],
  ORG_NO_ASSOCIATION: [403, 'No organization associated with this account'],
  ORG_SUSPENDED: [403, 'Your organization has been suspended'],
  ORG_INACTIVE: [403, 'Your organization is inactive'],
  ORG_NAME_ALREADY_EXISTS: [
    409,
    'An organization with this name already exists',
  ],
  ORG_EMAIL_ALREADY_EXISTS: [
    409,
    'An organization with this email already exists',
  ],
  ORG_TAX_ID_ALREADY_EXISTS: [
    409,
    'An organization with this tax ID already exists',
  ],

  // Roles & permissions
  ROLE_CONFIG_MISSING: [
    500,
    'Service configuration error. Please contact support.',
  ],
  INVALID_ORG_ROLE: [400, 'Invalid organization role'],
  NO_AUTHENTICATED_USER: [403, 'No authenticated user on request'],
  NO_ROLE_ASSIGNED: [403, 'No role assigned to this user'],

  // Invitations
  INVITE_NOT_FOUND: [404, 'Invitation not found'],
  INVITE_ALREADY_ACCEPTED: [400, 'This invitation has already been accepted'],
  INVITE_EXPIRED: [400, 'This invitation has expired'],
  INVITE_EXISTING_ACCOUNT: [
    400,
    'An account with this email already exists. Please sign in to accept this invitation.',
  ],
  INVITE_PENDING_EXISTS: [
    409,
    'A pending invite already exists for this email',
  ],
  MEMBER_ALREADY_EXISTS: [409, 'User is already a member of this organization'],

  // Organization invitations (invite an external org to join the platform)
  ORG_INVITE_NOT_FOUND: [404, 'Organization invitation not found'],
  ORG_INVITE_ALREADY_ACCEPTED: [
    400,
    'This invitation has already been accepted',
  ],
  ORG_INVITE_EXPIRED: [400, 'This invitation has expired'],
  ORG_INVITE_PENDING_EXISTS: [
    409,
    'A pending invitation already exists for this email',
  ],
  ORG_INVITE_INVALID_TYPE: [
    400,
    'Only pharmacy and supplier organizations can be invited',
  ],
  ORG_INVITE_EMAIL_REGISTERED: [
    400,
    'An account with this email already exists on the platform. Ask them to sign in instead.',
  ],
  ORG_INVITE_EMAIL_MISMATCH: [
    400,
    'This email does not match the invitation. Use the email the invitation was sent to.',
  ],

  // Member management
  MEMBER_NOT_FOUND: [404, 'Member not found'],
  CANNOT_CHANGE_OWNER_STATUS: [400, 'Cannot change the owner status'],
  CANNOT_CHANGE_OWNER_ROLE: [400, 'Cannot change the owner role'],
  CANNOT_REMOVE_OWNER: [400, 'Cannot remove the organization owner'],
  LAST_ADMIN_REQUIRED: [
    400,
    'Cannot demote or deactivate the last administrator. At least one owner or admin must remain.',
  ],

  // Email
  EMAIL_SEND_FAILED: [503, 'Failed to send email. Please try again later.'],

  // Database
  RECORD_NOT_FOUND: [404, 'The requested record was not found'],
  DUPLICATE_RECORD: [409, 'A record with these values already exists'],
  FOREIGN_KEY_VIOLATION: [400, 'Invalid reference to related record'],
  IMMUTABLE_FIELD: [400, 'Cannot update an immutable field'],
  DEPENDENT_RECORDS_EXIST: [409, 'Cannot delete record with dependent records'],

  // Rate limiting
  TOO_MANY_REQUESTS: [429, 'Too many requests. Please try again later.'],

  // Organization type
  NOT_PHARMACY: [403, 'Only pharmacy organizations can perform this action'],
  NOT_SUPPLIER: [403, 'Only supplier organizations can perform this action'],

  // RFQ
  RFQ_NOT_FOUND: [404, 'RFQ not found'],
  RFQ_NOT_EDITABLE: [400, 'Only draft RFQs can be edited'],
  RFQ_INVALID_TRANSITION: [400, 'Invalid RFQ status transition'],
  RFQ_NO_ITEMS: [400, 'An RFQ must have at least one item'],
  RFQ_NO_SUPPLIERS: [400, 'Select at least one supplier to send the RFQ'],
  RFQ_INVITATION_NOT_FOUND: [404, 'Supplier invitation not found'],
  RFQ_INVITE_NOT_RESENDABLE: [
    400,
    'Invite cannot be resent for a supplier that has already submitted or declined',
  ],
  RFQ_INVITE_COOLDOWN: [
    429,
    'Invite was recently sent. Please wait before resending.',
  ],
  INVALID_SUPPLIER: [
    400,
    'One or more selected organizations are not active suppliers',
  ],
  INVITATION_NOT_FOUND: [404, 'You are not invited to this RFQ'],
  INVITATION_ALREADY_RESPONDED: [
    409,
    'You have already responded to this invitation',
  ],

  // Quotation
  RFQ_QUOTATION_EXISTS: [
    409,
    'A quotation has already been submitted; catalog mappings cannot be modified',
  ],
  QUOTATION_NOT_FOUND: [404, 'Quotation not found'],
  QUOTATION_NOT_EDITABLE: [400, 'Only draft quotations can be edited'],
  QUOTATION_ALREADY_SENT: [
    409,
    'This quotation has already been sent and cannot be modified',
  ],
  QUOTATION_NOT_SUBMITTED: [
    400,
    'Only submitted quotations can be moved to review',
  ],
  QUOTATION_INVALID_TRANSITION: [400, 'Invalid quotation status transition'],
  QUOTATION_DEADLINE_PASSED: [400, 'The RFQ response deadline has passed'],
  QUOTATION_INVALID_ITEM: [400, 'A quoted item does not belong to this RFQ'],
  QUOTATION_DUPLICATE_ITEM: [400, 'Each RFQ item may be quoted only once'],
  QUOTATION_NOT_REVISABLE: [400, 'Only submitted quotations can be revised'],
  QUOTATION_REVISION_LIMIT_REACHED: [
    400,
    'Maximum revision limit reached. Urgent orders allow up to 2 revisions.',
  ],
  QUOTATION_LIMIT_REACHED: [
    409,
    'This urgent request has reached its maximum number of quotations',
  ],
  QUOTATION_URGENT_FULL_AVAILABILITY_REQUIRED: [
    400,
    'Urgent requests only accept quotations covering the full requested quantity',
  ],
  QUOTATION_URGENT_MOQ_NOT_ALLOWED: [
    400,
    'Minimum order quantities are not allowed on urgent requests',
  ],

  // Award
  RFQ_NOT_AWARDABLE: [400, 'This RFQ is not in an awardable state'],
  AWARD_NOT_FOUND: [404, 'Award allocation not found'],
  OUTCOME_ALREADY_CLOSED: [400, 'This award outcome is already closed'],
  OUTCOME_EXCEEDS_AWARDED: [
    400,
    'Delivered quantity exceeds the awarded quantity',
  ],
  RFQ_OPEN_ALLOCATIONS: [
    400,
    'Cannot close: some award allocations are not yet delivered or closed',
  ],
  AWARD_INVALID_QUOTATION_ITEM: [
    400,
    'A quotation line does not belong to this RFQ',
  ],
  AWARD_NOT_LATEST_QUOTATION: [
    400,
    'Awards must be sourced from the latest quotation version',
  ],
  AWARD_ITEM_UNAVAILABLE: [
    400,
    'Cannot award an item the supplier marked unavailable',
  ],
  AWARD_EXCEEDS_AVAILABLE: [
    400,
    "Awarded quantity exceeds the supplier's available quantity",
  ],
  AWARD_DUPLICATE_SUPPLIER_ITEM: [
    409,
    'This supplier already has an award for this item',
  ],
  AWARD_OVER_ALLOCATION: [
    400,
    'Total awarded quantity exceeds the requested quantity; an over-award reason is required',
  ],
  AWARD_NO_SUPPLIER: [400, 'Quotation has no supplier reference'],

  // Uploads
  INVALID_FILE_TYPE: [400, 'Unsupported file type'],
  FILE_TOO_LARGE: [400, 'File exceeds the maximum allowed size'],
  FILE_REQUIRED: [400, 'A file is required'],
  FILE_NOT_FOUND: [404, 'File not found'],
  FILE_STORAGE_ERROR: [
    502,
    'The file service is temporarily unavailable. Please try again later.',
  ],

  // Suppliers
  SUPPLIER_NOT_FOUND: [404, 'Supplier not found'],
  EXTERNAL_SUPPLIER_NOT_FOUND: [404, 'External supplier not found'],
  EXTERNAL_SUPPLIER_ALREADY_EXISTS: [
    409,
    'A supplier with this name or email already exists',
  ],

  // Clearance deals
  CLEARANCE_INVALID: [
    400,
    'A clearance deal needs an expiry date and a clearance price lower than the unit price.',
  ],

  // Price checks
  PRICE_CHECK_NOT_FOUND: [404, 'Price check not found'],
  PRICE_CHECK_NO_LINES: [
    400,
    'No product lines could be read. Use a spreadsheet with a product name column (and ideally quantity and price), or one product per line.',
  ],
  PRICE_CHECK_NOT_READY: [
    409,
    'This price check is still being read or could not be read.',
  ],
  PRICE_CHECK_NOTHING_TO_ORDER: [
    400,
    'No line in this price check can be requested from suppliers.',
  ],
  PRICE_CHECK_TOO_MANY_LINES: [
    400,
    'This list is too long. Split it into files of at most 1,000 lines.',
  ],

  // Catalog import
  CATALOG_IMPORT_NOT_FOUND: [404, 'Catalog import not found'],
  CATALOG_ALREADY_CONFIRMED: [
    409,
    'This catalog import has already been confirmed',
  ],
  CATALOG_DUPLICATE_HASH: [409, 'This file or text has already been imported'],
  CATALOG_NOT_REVIEWABLE: [400, 'Catalog import is not in reviewable state'],
  CATALOG_NOT_CONFIRMED: [400, 'Catalog import has not been confirmed yet'],
  CATALOG_NOT_RETRYABLE: [
    400,
    'Catalog import is not in a retryable state (must be FAILED)',
  ],
  CATALOG_NO_SOURCE_TEXT: [
    400,
    'No source text available for retry. Please re-upload the file.',
  ],
  CATALOG_PRODUCT_NOT_FOUND: [404, 'Catalog product not found'],
  CATALOG_EMPTY_FILE: [
    400,
    'The uploaded file is empty. Please upload a valid catalog file with product information.',
  ],
  CATALOG_EMPTY_CONTENT: [
    400,
    'The provided catalog content is empty. Please provide text with product information.',
  ],
  CATALOG_INSUFFICIENT_CONTENT: [
    400,
    'The provided catalog content is too short or does not contain enough readable product information. Please provide a catalog with at least a few product entries.',
  ],
  OCR_SERVICE_ERROR: [
    502,
    'We could not process your file right now. The OCR service is temporarily unavailable. Please try again.',
  ],
  OCR_WEBHOOK_INVALID_SIGNATURE: [401, 'Invalid OCR webhook signature'],
  OCR_WEBHOOK_EXPIRED: [401, 'OCR webhook timestamp is too old'],
  AI_SERVICE_ERROR: [
    502,
    'We could not extract the product list right now. Our AI classifier is temporarily unavailable. Please try again later.',
  ],
  AI_SERVICE_PARSE_ERROR: [
    502,
    'We had trouble reading the product details from your catalog. This might be due to unusual formatting. Please try a different file format or contact support.',
  ],

  // Portal
  INVALID_PORTAL_TOKEN: [404, 'Invalid or expired portal access token'],
  QUOTATION_NO_CHANGES: [
    409,
    'No changes detected. Modify at least one field before saving.',
  ],
  QUOTATION_DRAFT_EXISTS: [
    409,
    'A draft quotation already exists. Please update the existing draft.',
  ],

  // AI Gateway
  AI_GATEWAY_ERROR: [502, 'AI Gateway request failed'],
  PROMPT_NOT_FOUND: [404, 'Prompt template not found'],
  PROMPT_SLUG_EXISTS: [409, 'A prompt with this slug already exists'],

  // Platform settings
  SELF_REGISTRATION_DISABLED: [
    403,
    'Self-registration is currently disabled. Please contact support.',
  ],
  MAINTENANCE_MODE: [
    503,
    'The platform is currently under maintenance. Please try again later.',
  ],

  // Billing foundation
  BILLING_DISABLED: [403, 'Billing is not enabled on this platform'],
  PROVIDER_NOT_FOUND: [404, 'Billing provider not found'],
  PROVIDER_NOT_CONFIGURED: [
    400,
    'This billing provider is not configured. Add API credentials first.',
  ],
  PROVIDER_INACTIVE: [400, 'Cannot sync to an inactive billing provider'],
  PROVIDER_KEY_EXISTS: [409, 'A billing provider with this key already exists'],
  PROVIDER_CAPABILITY_MISSING: [
    400,
    'This billing provider does not support the requested operation',
  ],
  PROVIDER_SYNC_IN_PROGRESS: [
    409,
    'This entity is already being synced with the billing provider',
  ],
  PROVIDER_AUTHENTICATION_ERROR: [
    502,
    'The billing provider rejected the configured credentials. Please review the provider configuration.',
  ],
  PROVIDER_VALIDATION_ERROR: [
    502,
    'The billing provider rejected the request. Please verify the plan or price values.',
  ],
  PROVIDER_RATE_LIMITED: [
    429,
    'The billing provider rate limit was reached. Please retry shortly.',
  ],
  PROVIDER_UNAVAILABLE: [
    502,
    'The billing provider is temporarily unavailable. Please retry later.',
  ],
  PROVIDER_SYNC_FAILED: [
    502,
    'Failed to sync with the billing provider. Please retry or check the provider configuration.',
  ],
  PLAN_PROVIDER_MAPPING_NOT_FOUND: [
    404,
    'This plan is not mapped to the requested billing provider',
  ],
  WEBHOOK_INVALID_SIGNATURE: [401, 'Invalid webhook signature'],
  WEBHOOK_PROVIDER_NOT_FOUND: [404, 'No billing provider matches this webhook'],
  DEFAULT_PROVIDER_DISABLED: [
    400,
    'The default billing provider cannot be deactivated. Set another default provider first.',
  ],
  DEFAULT_PROVIDER_REQUIRED: [
    400,
    'One provider must always be the default. Set another default provider first.',
  ],
  PLAN_NOT_FOUND: [404, 'Plan not found'],
  PLAN_ARCHIVED: [400, 'Cannot modify an archived plan'],
  PLAN_INACTIVE: [400, 'Cannot sync an inactive plan'],
  PRICE_NOT_FOUND: [404, 'Plan price not found'],
  PRICE_ARCHIVED: [400, 'Cannot modify an archived price'],
  DUPLICATE_PROVIDER_MAPPING: [
    409,
    'A plan price for this plan, provider, currency and billing interval already exists',
  ],
  PROVIDER_MAPPING_EQUALS_PRICE: [
    400,
    'The provider product id and provider price id must be different values',
  ],
  FEATURE_NOT_FOUND: [404, 'Feature not found'],
  PLAN_FEATURE_NOT_FOUND: [404, 'Plan feature not found'],
  INVALID_FEATURE_LIMIT: [
    400,
    'The configured limit is not valid for this feature',
  ],
  INVALID_BILLING_INTERVAL: [400, 'Billing interval is invalid'],
  INVALID_AMOUNT: [400, 'Amount must be a non-negative integer'],
  PLAN_TRIAL_NOT_FOUND: [404, 'Plan trial not found'],
  INVALID_TRIAL_DURATION: [400, 'Trial duration must be a positive integer'],
  UNSUPPORTED_PROVIDER_KEY: [400, 'Unsupported billing provider key'],
  INACTIVE_DEFAULT_PROVIDER: [
    400,
    'An inactive provider cannot be set as the default provider',
  ],

  // Organization billing (Phase 3.1)
  CUSTOMER_MAPPING_NOT_FOUND: [
    404,
    'No billing customer mapping exists for this organization',
  ],
  PLAN_NOT_AVAILABLE: [400, 'This plan is not available for your organization'],
  SUBSCRIPTION_PRICE_NOT_SYNCED: [
    400,
    'This plan price is not synced to the billing provider yet',
  ],
  PROVIDER_ENVIRONMENT_MISMATCH: [
    409,
    'This plan price belongs to a different billing mode. Switch the app mode (sandbox / live) or choose a price from the active provider.',
  ],
  SUBSCRIPTION_ACTIVE_EXISTS: [
    409,
    'This organization already has an active subscription',
  ],
  SUBSCRIPTION_CHECKOUT_IN_PROGRESS: [
    409,
    'A checkout is already in progress for this organization. Please complete or cancel it before starting a new one.',
  ],
  SUBSCRIPTION_NOT_FOUND: [404, 'Subscription not found'],
  CHECKOUT_CREATION_FAILED: [
    502,
    'Failed to create the checkout session. Please try again.',
  ],
  SUBSCRIPTION_NOT_ACTIVE: [
    409,
    'This operation requires an active subscription',
  ],
  SUBSCRIPTION_NOT_RESUMABLE: [409, 'This subscription cannot be resumed'],
  SUBSCRIPTION_SAME_PLAN: [409, 'This plan is already your current plan'],
  SUBSCRIPTION_CHANGE_FAILED: [
    502,
    'Failed to update the subscription. Please try again.',
  ],
  SUBSCRIPTION_CANCEL_FAILED: [
    502,
    'Failed to cancel the subscription. Please try again.',
  ],
  SUBSCRIPTION_RESUME_FAILED: [
    502,
    'Failed to resume the subscription. Please try again.',
  ],
  SUBSCRIPTION_PREVIEW_FAILED: [
    502,
    'Failed to preview the plan change. Please try again.',
  ],
  SUBSCRIPTION_REQUIRED: [
    403,
    'Your organization needs an active subscription to continue. Please subscribe to a plan.',
  ],
  FEATURE_NOT_ALLOWED: [
    403,
    'This feature is not available in your current plan or you have reached the usage limit.',
  ],
  FEATURE_LIMIT_REACHED: [
    403,
    'You have reached the usage limit for this feature. Upgrade your plan to continue.',
  ],
  FEATURE_DISABLED: [
    403,
    'This feature is not enabled in your current plan. Upgrade to access it.',
  ],

  // Admin subscription management (Phase 3.3)
  SUBSCRIPTION_MANUAL_ONLY: [
    400,
    'This operation is only available for manually granted subscriptions',
  ],
  SUBSCRIPTION_PROVIDER_ONLY: [
    400,
    'This operation is only available for provider-managed subscriptions',
  ],
  SUBSCRIPTION_GRANT_FAILED: [
    502,
    'Failed to grant the subscription. Please try again.',
  ],
  SUBSCRIPTION_RENEW_FAILED: [
    502,
    'Failed to renew the subscription. Please try again.',
  ],
  SUBSCRIPTION_PAUSE_FAILED: [
    502,
    'Failed to pause the subscription. Please try again.',
  ],
  SUBSCRIPTION_RECONCILE_FAILED: [
    502,
    'Failed to reconcile the subscription with the billing provider. Please try again.',
  ],
  SUBSCRIPTION_RECONCILE_NO_MATCH: [
    409,
    'No matching subscription was found on the billing provider. The payment may not have completed.',
  ],
  INTENT_NOT_FOUND: [404, 'Subscription checkout intent not found'],
  INTENT_ALREADY_RESOLVED: [
    409,
    'This checkout intent has already been resolved',
  ],
  SUBSCRIPTION_USAGE_RESET_FAILED: [
    400,
    'Failed to reset the subscription usage. Please try again.',
  ],

  // Organization verification
  ORGANIZATION_VERIFICATION_REQUIRED: [
    403,
    'Your organization must complete verification to access this feature',
  ],
  VERIFICATION_NOT_ENABLED: [
    400,
    'Organization verification is not currently enabled',
  ],
  VERIFICATION_ALREADY_SUBMITTED: [
    409,
    'Your verification has already been submitted for review',
  ],
  VERIFICATION_ALREADY_VERIFIED: [409, 'Your organization is already verified'],
  VERIFICATION_STATE_INVALID: [400, 'Invalid verification status transition'],
  VERIFICATION_PROFILE_INCOMPLETE: [
    400,
    'Complete your organization profile before submitting for verification',
  ],
  VERIFICATION_REQUIREMENTS_INCOMPLETE: [
    400,
    'Complete your organization profile and provide all required document numbers before submitting.',
  ],
  VERIFICATION_DOCUMENTS_MISSING: [
    400,
    'Provide the required document numbers before submitting for verification',
  ],
  VERIFICATION_DOCUMENT_NOT_FOUND: [404, 'Verification document not found'],
  VERIFICATION_DOCUMENT_DISABLED: [
    400,
    'This document type is not part of the current verification policy',
  ],
  VERIFICATION_DOCUMENTS_LOCKED: [
    409,
    'Documents can only be added or removed while verification is pending or changes have been requested',
  ],
  VERIFICATION_DOCUMENT_REQUIRED: [
    400,
    'Provide the document number and/or an uploaded file for this document',
  ],
  VERIFICATION_ORG_NOT_PENDING: [
    409,
    'This organization is not in a reviewable verification state',
  ],
  VERIFICATION_POLICY_REQUIRED: [
    400,
    'Grace period activation requires a positive number of days',
  ],
} as const;

export type ErrorCode = keyof typeof ERRORS;

/** Derive the default i18n key for an error code. Namespaced as `errors.<CODE>`. */
export function i18nKeyFor(code: ErrorCode): string {
  return `errors.${code}`;
}

/**
 * Throw the canonical, client-safe error for `code`.
 *
 * The thrown NestJS exception carries a structured response body with the
 * machine-readable `code`, a human-readable `message`, and optional curated
 * `details` / `i18nKey` — all preserved by the global filter. Never pass raw
 * internals into `details`.
 *
 * i18n: every error automatically carries `i18nKey: "errors.<CODE>"` so the
 * frontend can translate without hard-coding English. Pass `options.i18nKey`
 * only to override the default (e.g. a more specific sub-key).
 */
export function raise(code: ErrorCode, options: AppErrorOptions = {}): never {
  const [status, defaultMessage] = ERRORS[code];
  const message = options.message ?? defaultMessage;
  const i18nKey = options.i18nKey ?? i18nKeyFor(code);
  const response = {
    statusCode: status,
    code,
    message,
    error: reasonPhrase(status),
    i18nKey,
    ...(options.details !== undefined && { details: options.details }),
  };

  switch (status) {
    case 400:
      throw new BadRequestException(response);
    case 401:
      throw new UnauthorizedException(response);
    case 403:
      throw new ForbiddenException(response);
    case 404:
      throw new NotFoundException(response);
    case 409:
      throw new ConflictException(response);
    case 429:
      throw new TooManyRequestsException(response);
    case 502:
      throw new BadGatewayException(response);
    case 503:
      throw new ServiceUnavailableException(response);
    default:
      throw new InternalServerErrorException(response);
  }
}
