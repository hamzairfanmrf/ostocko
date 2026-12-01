import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationVerificationStatus } from '@db';
import { MarketplaceVerificationGuard } from './marketplace-verification.guard';
import { OrganizationVerificationAccessService } from '@/common/services/organization-verification-access.service';
import { MARKETPLACE_ACCESS_KEY } from '@/common/decorators/marketplace-access.decorator';

function completeOrganization() {
  return {
    id: 'org1',
    name: 'Test Pharma',
    type: 'PHARMACY',
    email: 'pharma@test.com',
    phone: '+1 234 567',
    address: '1 Main St',
    city: 'Douala',
    state: 'Centre',
    pinCode: '12345',
    country: 'Cameroon',
    currency: 'XAF',
  };
}

function makeContext(user?: any) {
  return {
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
  };
}

function verifiedState() {
  return {
    verificationEnabled: true,
    required: true,
    status: OrganizationVerificationStatus.VERIFIED,
    verificationDeadline: null,
    marketplaceAllowed: true,
    reason: 'verified',
  };
}

function pendingState(
  status: OrganizationVerificationStatus = OrganizationVerificationStatus.PENDING_VERIFICATION,
) {
  const reason =
    status === OrganizationVerificationStatus.SUSPENDED
      ? 'suspended'
      : 'pending';
  return {
    verificationEnabled: true,
    required: true,
    status,
    verificationDeadline: null,
    marketplaceAllowed: false,
    reason,
  };
}

describe('MarketplaceVerificationGuard', () => {
  let guard: MarketplaceVerificationGuard;
  let reflector: jest.Mocked<Reflector>;
  let access: { evaluate: jest.Mock };

  beforeEach(async () => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;
    access = { evaluate: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MarketplaceVerificationGuard,
        { provide: Reflector, useValue: reflector },
        {
          provide: OrganizationVerificationAccessService,
          useValue: access,
        },
      ],
    }).compile();

    guard = module.get(MarketplaceVerificationGuard);
  });

  function setDecorators(isPublic: boolean, isMarketplace: boolean) {
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === 'isPublic') return isPublic;
      if (key === MARKETPLACE_ACCESS_KEY) return isMarketplace;
      return undefined;
    });
  }

  it('allows public routes', async () => {
    setDecorators(true, false);
    await expect(guard.canActivate(makeContext() as any)).resolves.toBe(true);
  });

  it('allows non-marketplace routes', async () => {
    setDecorators(false, false);
    await expect(guard.canActivate(makeContext() as any)).resolves.toBe(true);
  });

  it('allows platform users on marketplace routes', async () => {
    setDecorators(false, true);
    const ctx = makeContext({ userType: 'PLATFORM' });
    await expect(guard.canActivate(ctx as any)).resolves.toBe(true);
  });

  it('allows marketplace access when verification passes', async () => {
    setDecorators(false, true);
    access.evaluate.mockResolvedValue(verifiedState());
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: completeOrganization(),
    });
    await expect(guard.canActivate(ctx as any)).resolves.toBe(true);
  });

  it('throws ORGANIZATION_VERIFICATION_REQUIRED when verification is pending', async () => {
    setDecorators(false, true);
    access.evaluate.mockResolvedValue(pendingState());
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: completeOrganization(),
    });
    await expect(guard.canActivate(ctx as any)).rejects.toMatchObject({
      response: { code: 'ORGANIZATION_VERIFICATION_REQUIRED' },
    });
  });

  it('throws ORGANIZATION_SUSPENDED when the org is suspended', async () => {
    setDecorators(false, true);
    access.evaluate.mockResolvedValue(
      pendingState(OrganizationVerificationStatus.SUSPENDED),
    );
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: completeOrganization(),
    });
    const promise = guard.canActivate(ctx as any);
    await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
    await expect(promise).rejects.toMatchObject({
      response: { code: 'ORGANIZATION_SUSPENDED' },
    });
  });
});
