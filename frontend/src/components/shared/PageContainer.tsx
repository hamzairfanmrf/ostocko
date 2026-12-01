'use client';

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
}

export function PageContainer({ children, className = '' }: PageContainerProps) {
  return (
    <div
      className={`mx-auto w-full max-w-[1440px] min-w-0 px-3 pt-3 pb-6 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 ${className}`}
    >
      {children}
    </div>
  );
}
