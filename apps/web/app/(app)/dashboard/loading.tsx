import { Skeleton } from "~/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="h-full space-y-6 p-6 lg:p-8">
      <Skeleton className="h-7 w-44" />
      <div className="space-y-4">
        {[90, 75, 82, 60, 70].map((width) => (
          <Skeleton key={width} className="h-5" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}
