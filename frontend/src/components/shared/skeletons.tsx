'use client';

import { PageContainer } from './PageContainer';
import { Skeleton } from './Skeleton';
import { Card, CardContent, CardHeader } from './Card';

/* ------------------------------------------------------------------ */
/*  Primitives that mirror real layout — dimensions must match 1:1      */
/*  to keep CLS = 0. Use same padding/gap/height as source component.  */
/* ------------------------------------------------------------------ */

export function PageHeaderSkeleton({ withBack = true, withActions = true }: { withBack?: boolean; withActions?: boolean }) {
  return (
    <div aria-hidden="true" className="flex flex-col mb-6 gap-3">
      {withBack && (
        <div className="hidden sm:flex items-center justify-between gap-3 h-5">
          <Skeleton className="h-4 w-16" />
          {!withActions && <Skeleton className="h-8 w-24" />}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 sm:gap-4 w-full">
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          <Skeleton className="h-7 sm:h-8 w-[280px] max-w-[70%]" />
          <Skeleton className="hidden sm:block h-4 w-[420px] max-w-[85%]" />
        </div>
        {withActions && <Skeleton className="h-10 w-28 shrink-0 hidden sm:block" />}
      </div>
    </div>
  );
}

export function DetailMetaSkeleton({ fields = 6 }: { fields?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-4 w-32 sm:w-48" />
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ withHeader = true, rows = 3 }: { withHeader?: boolean; rows?: number }) {
  return (
    <Card>
      {withHeader && (
        <div className="flex flex-row items-center justify-between gap-3 px-4 py-3 border-b border-b-border sm:px-6 sm:py-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      )}
      <CardContent className="space-y-4">
        <DetailMetaSkeleton fields={rows * 2} />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </CardContent>
    </Card>
  );
}

export function SectionTableSkeleton({
  titleWidth = 'w-36',
  withSearch = true,
  rows = 5,
  columns = 5,
  card = true,
}: {
  titleWidth?: string;
  withSearch?: boolean;
  rows?: number;
  columns?: number;
  card?: boolean;
}) {
  const header = (
    <div className={`flex items-center justify-between gap-3 flex-wrap ${card ? 'px-4 py-2.5 sm:px-6' : 'mb-3'}`}>
      <Skeleton className={`h-5 ${titleWidth}`} />
      {withSearch && <Skeleton className="h-9 w-64 hidden sm:block" />}
    </div>
  );

  const table = (
    <div aria-hidden="true" className={card ? 'px-4 sm:px-6' : ''}>
      {/* table header */}
      <div className="hidden md:flex gap-3 pb-2 border-b border-border">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className="h-10 flex-1" />
        ))}
      </div>
      {/* mobile cards + desktop rows */}
      <div className="space-y-3 md:space-y-0">
        {/* mobile */}
        <div className="md:hidden space-y-3 pt-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-3.5 rounded-card border border-border space-y-2 bg-card">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
        {/* desktop rows */}
        <div className="hidden md:block">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex gap-3 py-3 border-b border-border last:border-0">
              {Array.from({ length: columns }).map((_, j) => (
                <Skeleton key={j} className="h-4 flex-1 max-w-[160px]" />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 py-4">
        <Skeleton className="h-4 w-24" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-8" />
        </div>
      </div>
    </div>
  );

  if (card) {
    return (
      <Card>
        {header}
        {table}
      </Card>
    );
  }
  return (
    <div>
      {header}
      {table}
    </div>
  );
}

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 mb-6 sm:mb-8">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-card rounded-card p-4 sm:p-6 space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 sm:h-9 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

export function ChartCardSkeleton() {
  return (
    <Card>
      <CardHeader title={<Skeleton className="h-5 w-40" />} subtitle=" " action={undefined} />
      <div className="px-2 py-4">
        <Skeleton className="h-[260px] w-full" />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Page-level skeletons — compose primitives to match real pages      */
/* ------------------------------------------------------------------ */

export function RfqDetailSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" aria-live="polite" className="space-y-6">
        <PageHeaderSkeleton withBack withActions />
        <CardSkeleton withHeader rows={3} />
        <SectionTableSkeleton card withSearch titleWidth="w-28" rows={5} columns={4} />
        <SectionTableSkeleton card withSearch titleWidth="w-40" rows={4} columns={5} />
      </div>
    </PageContainer>
  );
}

export function RfqListSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-4">
        <PageHeaderSkeleton withBack={false} withActions />
        <SectionTableSkeleton card withSearch rows={8} columns={5} />
      </div>
    </PageContainer>
  );
}

export function QuotationsListSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-6">
        <PageHeaderSkeleton />
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <div className="flex items-center gap-3 px-4 py-4 sm:px-6 border-b border-border">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="p-0">
                <div className="space-y-0">
                  <div className="flex gap-3 px-4 py-3 border-b border-border bg-muted/20">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <Skeleton key={j} className="h-4 flex-1" />
                    ))}
                  </div>
                  {Array.from({ length: 2 }).map((_, k) => (
                    <div key={k} className="flex gap-3 px-4 py-3 border-b border-border last:border-0">
                      {Array.from({ length: 4 }).map((_, j) => (
                        <Skeleton key={j} className="h-4 flex-1" />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

export function DashboardSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-6">
        <PageHeaderSkeleton withBack={false} withActions={false} />
        <KpiGridSkeleton count={4} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-6 sm:mb-8">
          <ChartCardSkeleton />
          <ChartCardSkeleton />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-6">
          <div className="lg:col-span-2">
            <ChartCardSkeleton />
          </div>
          <Card>
            <CardHeader title={<Skeleton className="h-5 w-32" />} subtitle=" " />
            <CardContent className="space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        <ChartCardSkeleton />
      </div>
    </PageContainer>
  );
}

export function WizardSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Card>
        <div className="flex gap-2 px-4 py-4 border-b border-border">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2 flex-1">
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-3 flex-1 hidden sm:block" />
            </div>
          ))}
        </div>
        <CardContent className="space-y-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <Skeleton className="h-10 flex-1" />
            <Skeleton className="h-10 w-full lg:w-[200px]" />
            <Skeleton className="h-10 w-full lg:w-[200px]" />
          </div>
          <Skeleton className="h-24 w-full" />
        </CardContent>
        <div className="flex justify-between gap-3 px-4 py-4 border-t border-border sm:px-6">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-32" />
        </div>
      </Card>
    </div>
  );
}

export function SimplePageSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-6">
        <PageHeaderSkeleton />
        <CardSkeleton />
        <SectionTableSkeleton card rows={8} columns={5} />
      </div>
    </PageContainer>
  );
}

export function TableOnlySkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-4">
        <PageHeaderSkeleton withBack={false} />
        <SectionTableSkeleton card rows={8} columns={5} />
      </div>
    </PageContainer>
  );
}

export function ProfileSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="space-y-6">
        <PageHeaderSkeleton />
        <Card>
          <CardContent className="space-y-6">
            <div className="flex gap-4">
              <Skeleton className="h-20 w-20 rounded-full" />
              <div className="space-y-3 flex-1">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-64" />
                <Skeleton className="h-8 w-24" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
