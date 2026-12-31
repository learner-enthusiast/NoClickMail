import { Skeleton } from "~/components/ui/skeleton";

export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="mx-auto h-full max-w-3xl space-y-6 px-4 py-10"
    >
      <Skeleton className="h-7 w-44" />
      <div className="space-y-4">
        {[90, 75, 82, 60, 70].map((width) => (
          <Skeleton key={width} className="h-5" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}
