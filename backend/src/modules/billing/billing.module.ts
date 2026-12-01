import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { PaddleProvider } from './providers/paddle.provider';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { BillingProvidersService } from './billing-providers.service';
import { BillingPlansService } from './billing-plans.service';
import { BillingPlanPricesService } from './billing-plan-prices.service';
import { BillingFeaturesService } from './billing-features.service';
import { BillingTrialsService } from './billing-trials.service';
import { BillingProviderSyncService } from './billing-provider-sync.service';
import { BillingProviderEventsService } from './billing-provider-events.service';
import { BillingCustomersService } from './billing-customers.service';
import { BillingPricingService } from './billing-pricing.service';
import { BillingSubscriptionsService } from './billing-subscriptions.service';
import { BillingSubscriptionEventsService } from './billing-subscription-events.service';
import { BillingSubscriptionScheduler } from './billing.scheduler';
import { BillingProvidersController } from './billing-providers.controller';
import { BillingPlansController } from './billing-plans.controller';
import { BillingPlanPricesController } from './billing-plan-prices.controller';
import { BillingPlanFeaturesController } from './billing-plan-features.controller';
import { BillingFeaturesController } from './billing-features.controller';
import { BillingPlanTrialsController } from './billing-plan-trials.controller';
import { BillingWebhooksController } from './billing-webhooks.controller';
import { OrganizationBillingController } from './organization-billing.controller';
import { BillingEntitlementsController } from './billing-entitlements.controller';
import { BillingEntitlementsService } from './billing-entitlements.service';
import { BillingPaywallService } from './billing-paywall.service';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { AdminSubscriptionsController } from './admin-subscriptions.controller';
import { PublicBillingController } from './public-billing.controller';

@Module({
  imports: [NotificationModule],
  controllers: [
    BillingProvidersController,
    BillingPlansController,
    BillingPlanPricesController,
    BillingPlanFeaturesController,
    BillingFeaturesController,
    BillingPlanTrialsController,
    BillingWebhooksController,
    OrganizationBillingController,
    BillingEntitlementsController,
    AdminSubscriptionsController,
    PublicBillingController,
  ],
  providers: [
    PaddleProvider,
    ProviderRegistryService,
    BillingProvidersService,
    BillingPlansService,
    BillingPlanPricesService,
    BillingFeaturesService,
    BillingTrialsService,
    BillingProviderSyncService,
    BillingProviderEventsService,
    BillingCustomersService,
    BillingPricingService,
    BillingSubscriptionsService,
    BillingSubscriptionEventsService,
    BillingSubscriptionScheduler,
    BillingEntitlementsService,
    BillingPaywallService,
    AdminSubscriptionsService,
  ],
  exports: [BillingEntitlementsService, BillingPaywallService],
})
export class BillingModule {}
