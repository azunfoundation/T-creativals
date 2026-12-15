import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';

/** Shown while a page's code is loading, so navigation never flashes blank. */
export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      style={{ maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <div className="data-table-wrap">
        <SkeletonTable rows={8} cols={5} />
      </div>
    </div>
  );
}
