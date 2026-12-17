/**
 * Slim route-loading indicator for owner pages.
 *
 * first yahan full-screen branded loader was jo har server-action refresh par
 * flash hota was. Ab only ek halki top progress line + content skeleton dikhta
 * is, taaki instant navigations par something also na aaye aur slow loads par layout
 * hilta na lage.
 */
export default function OwnerLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-os-accent/15">
        <div className="h-full w-2/5 animate-pulse rounded-full bg-os-accent" />
      </div>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-os-raised" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-20 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-20 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-20 animate-pulse rounded-2xl bg-os-surface" />
        <div className="h-20 animate-pulse rounded-2xl bg-os-surface" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-os-surface" />
    </div>
  );
}
