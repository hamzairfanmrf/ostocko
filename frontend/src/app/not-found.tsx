import Link from 'next/link';

export default function RootNotFound() {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="text-center space-y-4 max-w-md">
          <h1 className="text-6xl font-bold tracking-tight">404</h1>
          <h2 className="text-xl font-semibold">Page not found</h2>
          <p className="text-sm text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist.</p>
          <Link href="/" className="inline-flex items-center justify-center rounded-btn bg-primary text-primary-foreground h-10 px-4 text-sm font-semibold">
            Go home
          </Link>
        </div>
      </body>
    </html>
  );
}
