"use client";

// Keep the root AppShell and navigation mounted when an ERP workspace fails.
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section
      className="mx-auto my-12 max-w-md space-y-4 rounded-xl border bg-card p-6"
      role="alert"
    >
      <h1 className="text-lg font-semibold">This workspace is unavailable</h1>
      <p className="text-sm text-muted-foreground">
        Try again or open another workspace from the navigation.
      </p>
      <div className="flex items-center gap-4">
        <button className="rounded-md bg-primary px-3 py-2 text-primary-foreground" onClick={reset}>
          Retry
        </button>
        <a className="text-primary underline" href="/dashboard">
          Back to dashboard
        </a>
      </div>
    </section>
  );
}
