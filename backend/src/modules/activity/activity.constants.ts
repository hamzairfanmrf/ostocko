import { ActivityAction, ActivityCategory, NotificationType } from '@db';

/**
 * Shared mapping from notification type to the activity feed's (category,
 * action) pair. This is the single source of truth: the notifications API
 * derives its `category` field from it and the activity module records
 * through the same taxonomy, so both feeds stay consistent by construction.
 * The one-time backfill migration mirrors this mapping in SQL.
 */
export const NOTIFICATION_CATEGORY: Record<NotificationType, ActivityCategory> =
  {
    [NotificationType.ACCOUNT_CREATED]: ActivityCategory.ORGANIZATION,
    [NotificationType.EMAIL_VERIFIED]: ActivityCategory.ORGANIZATION,
    [NotificationType.USER_INVITED]: ActivityCategory.ORGANIZATION,
    [NotificationType.ORG_APPROVED]: ActivityCategory.ORGANIZATION,
    [NotificationType.ORG_SUSPENDED]: ActivityCategory.ORGANIZATION,
    [NotificationType.PROFILE_COMPLETED]: ActivityCategory.ORGANIZATION,
    [NotificationType.REQUEST_SENT]: ActivityCategory.RFQ,
    [NotificationType.QUOTATION_RECEIVED]: ActivityCategory.QUOTATION,
    [NotificationType.QUOTATION_UPDATED]: ActivityCategory.QUOTATION,
    [NotificationType.REQUEST_FINALIZED]: ActivityCategory.PROCUREMENT,
    [NotificationType.SUPPLIER_DECLINED]: ActivityCategory.RFQ,
    [NotificationType.SUPPLIER_AWARDED]: ActivityCategory.PROCUREMENT,
    [NotificationType.PROCUREMENT_CLOSED]: ActivityCategory.PROCUREMENT,
    [NotificationType.RFQ_EXPIRING]: ActivityCategory.RFQ,
    [NotificationType.CATALOG_PROCESSED]: ActivityCategory.CATALOG,
    [NotificationType.CATALOG_FAILED]: ActivityCategory.CATALOG,
    [NotificationType.CATALOG_CONFIRMED]: ActivityCategory.CATALOG,
    [NotificationType.VERIFICATION_SUBMITTED]: ActivityCategory.VERIFICATION,
    [NotificationType.VERIFICATION_ACTION_REQUIRED]:
      ActivityCategory.VERIFICATION,
    [NotificationType.ORGANIZATION_VERIFIED]: ActivityCategory.VERIFICATION,
    [NotificationType.ORGANIZATION_SUSPENDED]: ActivityCategory.VERIFICATION,
    [NotificationType.VERIFICATION_DEADLINE_APPROACHING]:
      ActivityCategory.VERIFICATION,
    [NotificationType.VERIFICATION_DEADLINE_EXPIRED]:
      ActivityCategory.VERIFICATION,
    [NotificationType.SUBSCRIPTION_ACTIVATED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_RENEWED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_PLAN_CHANGED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_PAUSED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_RESUMED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_CANCELED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_EXPIRING]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_EXPIRED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_PAST_DUE]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_RECOVERED]: ActivityCategory.SUBSCRIPTION,
    [NotificationType.SUBSCRIPTION_TRIAL_ENDED]: ActivityCategory.SUBSCRIPTION,
  };

export const NOTIFICATION_ACTION: Record<NotificationType, ActivityAction> = {
  [NotificationType.ACCOUNT_CREATED]: ActivityAction.CREATED,
  [NotificationType.EMAIL_VERIFIED]: ActivityAction.VERIFIED,
  [NotificationType.USER_INVITED]: ActivityAction.INVITED,
  [NotificationType.ORG_APPROVED]: ActivityAction.APPROVED,
  [NotificationType.ORG_SUSPENDED]: ActivityAction.SUSPENDED,
  [NotificationType.PROFILE_COMPLETED]: ActivityAction.CREATED,
  [NotificationType.REQUEST_SENT]: ActivityAction.SENT,
  [NotificationType.QUOTATION_RECEIVED]: ActivityAction.RECEIVED,
  [NotificationType.QUOTATION_UPDATED]: ActivityAction.REVISED,
  [NotificationType.REQUEST_FINALIZED]: ActivityAction.FINALIZED,
  [NotificationType.SUPPLIER_DECLINED]: ActivityAction.DECLINED,
  [NotificationType.SUPPLIER_AWARDED]: ActivityAction.AWARDED,
  [NotificationType.PROCUREMENT_CLOSED]: ActivityAction.CLOSED,
  [NotificationType.RFQ_EXPIRING]: ActivityAction.EXPIRING,
  [NotificationType.CATALOG_PROCESSED]: ActivityAction.PROCESSED,
  [NotificationType.CATALOG_FAILED]: ActivityAction.FAILED,
  [NotificationType.CATALOG_CONFIRMED]: ActivityAction.CONFIRMED,
  [NotificationType.VERIFICATION_SUBMITTED]: ActivityAction.SUBMITTED,
  [NotificationType.VERIFICATION_ACTION_REQUIRED]:
    ActivityAction.ACTION_REQUIRED,
  [NotificationType.ORGANIZATION_VERIFIED]: ActivityAction.VERIFIED,
  [NotificationType.ORGANIZATION_SUSPENDED]: ActivityAction.SUSPENDED,
  [NotificationType.VERIFICATION_DEADLINE_APPROACHING]: ActivityAction.EXPIRING,
  [NotificationType.VERIFICATION_DEADLINE_EXPIRED]: ActivityAction.EXPIRED,
  [NotificationType.SUBSCRIPTION_ACTIVATED]: ActivityAction.ACTIVATED,
  [NotificationType.SUBSCRIPTION_RENEWED]: ActivityAction.RENEWED,
  [NotificationType.SUBSCRIPTION_PLAN_CHANGED]: ActivityAction.PLAN_CHANGED,
  [NotificationType.SUBSCRIPTION_PAUSED]: ActivityAction.PAUSED,
  [NotificationType.SUBSCRIPTION_RESUMED]: ActivityAction.RESUMED,
  [NotificationType.SUBSCRIPTION_CANCELED]: ActivityAction.CANCELED,
  [NotificationType.SUBSCRIPTION_EXPIRING]: ActivityAction.EXPIRING,
  [NotificationType.SUBSCRIPTION_EXPIRED]: ActivityAction.EXPIRED,
  [NotificationType.SUBSCRIPTION_PAST_DUE]: ActivityAction.PAST_DUE,
  [NotificationType.SUBSCRIPTION_RECOVERED]: ActivityAction.RECOVERED,
  [NotificationType.SUBSCRIPTION_TRIAL_ENDED]: ActivityAction.TRIAL_ENDED,
};

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  [ActivityCategory.RFQ]: 'rfq',
  [ActivityCategory.QUOTATION]: 'quotation',
  [ActivityCategory.CATALOG]: 'catalog',
  [ActivityCategory.SUBSCRIPTION]: 'subscription',
  [ActivityCategory.VERIFICATION]: 'verification',
  [ActivityCategory.ORGANIZATION]: 'organization',
  [ActivityCategory.PROCUREMENT]: 'procurement',
  [ActivityCategory.SUPPLIER]: 'supplier',
};

/** Human-readable i18n keys for actions (frontend consumes these as string keys). */
export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  [ActivityAction.CREATED]: 'created',
  [ActivityAction.UPDATED]: 'updated',
  [ActivityAction.SENT]: 'sent',
  [ActivityAction.SUBMITTED]: 'submitted',
  [ActivityAction.REVISED]: 'revised',
  [ActivityAction.RECEIVED]: 'received',
  [ActivityAction.AWARDED]: 'awarded',
  [ActivityAction.DECLINED]: 'declined',
  [ActivityAction.CLOSED]: 'closed',
  [ActivityAction.FINALIZED]: 'finalized',
  [ActivityAction.IMPORTED]: 'imported',
  [ActivityAction.PROCESSED]: 'processed',
  [ActivityAction.CONFIRMED]: 'confirmed',
  [ActivityAction.FAILED]: 'failed',
  [ActivityAction.ACTIVATED]: 'activated',
  [ActivityAction.RENEWED]: 'renewed',
  [ActivityAction.PLAN_CHANGED]: 'plan_changed',
  [ActivityAction.PAUSED]: 'paused',
  [ActivityAction.RESUMED]: 'resumed',
  [ActivityAction.CANCELED]: 'canceled',
  [ActivityAction.EXPIRED]: 'expired',
  [ActivityAction.EXPIRING]: 'expiring',
  [ActivityAction.PAST_DUE]: 'past_due',
  [ActivityAction.RECOVERED]: 'recovered',
  [ActivityAction.TRIAL_ENDED]: 'trial_ended',
  [ActivityAction.APPROVED]: 'approved',
  [ActivityAction.SUSPENDED]: 'suspended',
  [ActivityAction.VERIFIED]: 'verified',
  [ActivityAction.ACTION_REQUIRED]: 'action_required',
  [ActivityAction.REQUEST_CHANGES]: 'request_changes',
  [ActivityAction.INVITED]: 'invited',
};

/** Enum values as arrays (for validation + API meta). */
export const ACTIVITY_CATEGORIES = Object.values(ActivityCategory);
export const ACTIVITY_ACTIONS = Object.values(ActivityAction);

/** Keys valid for activity sort. */
export const ACTIVITY_ALLOWED_SORT = new Set(['createdAt']);
