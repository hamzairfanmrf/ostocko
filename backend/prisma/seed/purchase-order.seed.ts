import type { PrismaClient } from '../../src/prisma/generated/client.js';

export async function seedPurchaseOrders(prisma: PrismaClient): Promise<void> {
  console.log('📦 Seeding purchase orders...');

  // We will derive the organization and user from the RFQ and Award allocations directly.

  // Get all RFQs with their allocations
  const rfqs = await prisma.rfq.findMany({
    include: {
      awardAllocations: true
    }
  });

  let poCount = 0;

  for (const rfq of rfqs) {
    if (!rfq.awardAllocations || rfq.awardAllocations.length === 0) continue;

    // Group allocations by supplier
    const allocationsBySupplier = rfq.awardAllocations.reduce((acc, alloc) => {
      const sid = alloc.supplierOrgId ?? alloc.externalSupplierId;
      if (!sid) return acc;
      if (!acc[sid]) acc[sid] = [];
      acc[sid].push(alloc);
      return acc;
    }, {} as Record<string, typeof rfq.awardAllocations>);

    // Create a PO for each supplier
    for (const [supplierId, allocations] of Object.entries(allocationsBySupplier)) {
      poCount++;
      const poNumber = `PO-${new Date().getFullYear()}-${String(poCount).padStart(5, '0')}`;

      const organizationId = rfq.organizationId;
      const createdById = allocations[0].awardedById;

      // Determine the correct PO status based on the allocations' outcome statuses
      const allDelivered = allocations.every(a => a.outcomeStatus === 'DELIVERED');
      const anyDelivered = allocations.some(a => 
        a.outcomeStatus === 'DELIVERED' || 
        a.outcomeStatus === 'PARTIALLY_DELIVERED' || 
        (a.deliveredQuantity && a.deliveredQuantity > 0)
      );

      const status = allDelivered ? 'DELIVERED' 
                   : anyDelivered ? 'PARTIAL' 
                   : 'PENDING';

      // Check if PO already exists to avoid unique constraint violation if re-running
      const existing = await prisma.purchaseOrder.findUnique({
        where: {
          organizationId_poNumber: {
            organizationId,
            poNumber
          }
        }
      });
      
      if (!existing) {
        await prisma.purchaseOrder.create({
          data: {
            poNumber,
            organizationId,
            supplierOrgId: supplierId,
            rfqId: rfq.id,
            createdById,
            status,
            items: {
              create: allocations.map(a => ({
                rfqItemId: a.rfqItemId,
                quotationItemId: a.quotationItemId,
                quantity: a.awardedQuantity,
                unitPrice: a.awardedUnitPrice
              }))
            }
          }
        });
      }
    }
  }

  console.log(`   ✅ ${poCount} purchase orders created from existing awards`);
}
