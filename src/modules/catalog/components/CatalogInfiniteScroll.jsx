import { useEffect, useRef } from 'react';
import { Loader2, CheckCircle2, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * CatalogInfiniteScroll — Seamless infinite scroll sentinel with
 * IntersectionObserver, skeleton loading indicator, progress bar,
 * and accessible manual trigger.
 */
export default function CatalogInfiniteScroll({
  hasMore,
  isLoadingMore,
  onLoadMore,
  currentCount,
  totalItems,
}) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!hasMore || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first.isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: null, // viewport or scrolling container
        rootMargin: '250px', // preload before reaching bottom
        threshold: 0.1,
      }
    );

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }

    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (totalItems <= 0) return null;

  const percentage = Math.min(100, Math.round((currentCount / totalItems) * 100));
  const remaining = Math.max(0, totalItems - currentCount);

  return (
    <div className="mt-8 flex flex-col items-center justify-center space-y-4 py-4 select-none">
      {/* Progress tracking */}
      <div className="w-full max-w-xs space-y-1.5 text-center">
        <div className="flex justify-between text-xs font-semibold text-muted-foreground">
          <span>Loaded {currentCount} of {totalItems}</span>
          <span>{percentage}%</span>
        </div>
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden border border-border/50">
          <div
            className="h-full bg-[#000080] dark:bg-blue-500 rounded-full transition-all duration-300"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Sentinel Element for IntersectionObserver */}
      <div ref={sentinelRef} className="h-2 w-full pointer-events-none" />

      {/* Loading State */}
      {isLoadingMore && (
        <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-card border border-border shadow-xs text-xs font-semibold text-foreground animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin text-[#000080] dark:text-blue-400" />
          <span>Loading more products...</span>
        </div>
      )}

      {/* Manual Load More Button fallback */}
      {hasMore && !isLoadingMore && (
        <Button
          variant="outline"
          size="sm"
          onClick={onLoadMore}
          className="h-9 px-5 rounded-xl border-border bg-card hover:bg-muted text-foreground text-xs font-bold gap-2 shadow-xs transition-all hover:border-[#000080]"
        >
          <ChevronDown className="w-4 h-4 text-[#000080] dark:text-blue-400" />
          <span>Load More Products ({remaining} remaining)</span>
        </Button>
      )}

      {/* End of catalog message */}
      {!hasMore && (
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-muted/60 border border-border text-xs font-medium text-muted-foreground">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>You've seen all {totalItems} products in this selection</span>
        </div>
      )}
    </div>
  );
}
