/** Shown the instant a tab or link is tapped, while the next screen loads. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-4 px-4 pt-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-40 rounded-xl bg-raised" />
      <div className="card h-28" />
      <div className="card h-44" />
      <div className="card h-44" />
    </div>
  );
}
