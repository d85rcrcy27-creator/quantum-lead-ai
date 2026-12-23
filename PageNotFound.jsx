import { Link } from 'react-router-dom'

export default function PageNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm uppercase tracking-widest text-muted-foreground">404</p>
      <h1 className="text-balance text-3xl font-semibold text-foreground">Page not found</h1>
      <p className="max-w-md leading-relaxed text-muted-foreground">
        This page may have moved or is no longer available.
      </p>
      <Link
        to="/"
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Return to dashboard
      </Link>
    </main>
  )
}
