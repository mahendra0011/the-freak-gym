/**
 * Slim member-route loading skeleton (pehle full-screen branded loader tha jo
 * har refresh par flash hota tha). Ab sirf halka skeleton dikhta hai.
 */
export default function MemberLoading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-5" aria-busy="true">
      <div className="h-7 w-44 animate-pulse rounded-lg bg-white/10" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 animate-pulse rounded-2xl bg-white/[0.06]" />
        <div className="h-24 animate-pulse rounded-2xl bg-white/[0.06]" />
      </div>
      <div className="h-56 animate-pulse rounded-2xl bg-white/[0.06]" />
    </div>
  );
}
