import { Page } from "./TabBar";

type Tone = "brand" | "coral" | "pink" | "lilac" | "amber";

/** Gray blocks where the page's content will go. */
function Blocks({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
      ))}
    </div>
  );
}

/**
 * What a tab shows the instant it's tapped, while its page loads: the tab's own heading, the dock with the
 * new tab lit up, and gray blocks. Without this, a tap does nothing visible until the whole page is ready.
 * With no title (pages inside a tab, like one day or one recipe), the heading stays blank.
 */
export function PageSkeleton({ title, tone, rows }: { title?: string; tone?: Tone; rows?: number }) {
  return (
    <Page title={title ?? " "} tone={tone}>
      <Blocks rows={rows} />
    </Page>
  );
}

/** For full-screen pages without the dock, like Shop mode. */
export function BareSkeleton() {
  return (
    <main className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mb-6 h-10 w-40 animate-pulse rounded-full bg-surface" />
      <Blocks rows={6} />
    </main>
  );
}
