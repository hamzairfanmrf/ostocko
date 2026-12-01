import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { JwtModule } from '@nestjs/jwt';
import { RepositoriesModule } from './repositories.module';
import { CommonModule } from '@/common/common.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { OrganizationsModule } from '@/modules/organizations/organizations.module';
import { UsersModule } from '@/modules/users/users.module';
import { AdminModule } from '@/modules/admin/admin.module';
import { EmailModule } from '@/modules/email/email.module';
import { RfqModule } from '@/modules/rfq/rfq.module';
import { QuotationModule } from '@/modules/quotation/quotation.module';
import { AwardModule } from '@/modules/award/award.module';
import { PurchaseOrderModule } from '@/modules/purchase-order/purchase-order.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { ActivityModule } from '@/modules/activity/activity.module';
import { UploadsModule } from '@/modules/uploads/uploads.module';
import { ComparisonModule } from '@/modules/comparison/comparison.module';
import { AdvisorModule } from '@/modules/advisor/advisor.module';
import { PriceCheckModule } from '@/modules/price-check/price-check.module';
import { DealsModule } from '@/modules/deals/deals.module';
import { SavingsModule } from '@/modules/savings/savings.module';
import { SuppliersModule } from '@/modules/suppliers/suppliers.module';
import { CatalogImportModule } from '@/modules/catalog-import/catalog-import.module';
import { SupplierProductsModule } from '@/modules/supplier-products/supplier-products.module';
import { SupplierCatalogModule } from '@/modules/supplier-catalog/supplier-catalog.module';
import { ExternalSuppliersModule } from '@/modules/external-suppliers/external-suppliers.module';
import { PortalModule } from '@/modules/portal/portal.module';
import { BillingModule } from '@/modules/billing/billing.module';
import { VerificationModule } from '@/modules/verification/verification.module';
import { DashboardModule } from '@/modules/dashboard/dashboard.module';
import { LegalModule } from '@/modules/legal/legal.module';
import { PublicProductsModule } from '@/modules/public-products/public-products.module';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { PermissionGuard } from '@/common/guards/permission.guard';
import { TenantGuard } from '@/modules/organizations/guards/tenant.guard';
import { EntitlementGuard } from '@/common/guards/entitlement.guard';
import { MarketplaceVerificationGuard } from '@/common/guards/marketplace-verification.guard';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { HttpExceptionFilter } from '@/common/filters/http-exception.filter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { validateEnv } from '@/config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]),
    JwtModule.register({}),
    CommonModule,
    RepositoriesModule,
    AuthModule,
    OrganizationsModule,
    UsersModule,
    AdminModule,
    EmailModule,
    RfqModule,
    QuotationModule,
    AwardModule,
    PurchaseOrderModule,
    NotificationModule,
    ActivityModule,
    UploadsModule,
    ComparisonModule,
    AdvisorModule,
    PriceCheckModule,
    DealsModule,
    SavingsModule,
    SuppliersModule,
    CatalogImportModule,
    SupplierProductsModule,
    SupplierCatalogModule,
    ExternalSuppliersModule,
    PortalModule,
    BillingModule,
    VerificationModule,
    DashboardModule,
    LegalModule,
    PublicProductsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAccessGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_GUARD, useClass: EntitlementGuard },
    { provide: APP_GUARD, useClass: MarketplaceVerificationGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
