import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * CatalogPagination — High-performance pagination controls with page numbers,
 * range display, items-per-page selector, first/last jumps, and quick jump input.
 */
export default function CatalogPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  pageSizeOptions = [12, 24, 48, 96],
  onPageChange,
  onPageSizeChange,
}) {
  const [jumpPage, setJumpPage] = useState('');

  if (totalItems <= 0 || totalPages <= 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Generate pagination numbers with ellipsis
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [];
    if (currentPage <= 4) {
      pages.push(1, 2, 3, 4, 5, '...', totalPages);
    } else if (currentPage >= totalPages - 3) {
      pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
    }
    return pages;
  };

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const pageNum = parseInt(jumpPage, 10);
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      onPageChange(pageNum);
      setJumpPage('');
    }
  };

  return (
    <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 bg-card rounded-2xl border border-border shadow-xs mt-6 select-none">
      {/* Left: Summary & Per Page Selector */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground w-full md:w-auto justify-between md:justify-start">
        <span className="font-medium">
          Showing <strong className="text-foreground font-semibold">{startItem}–{endItem}</strong> of{' '}
          <strong className="text-foreground font-semibold">{totalItems}</strong> products
        </span>

        <div className="flex items-center gap-1.5 ml-auto md:ml-2 pl-3 border-l border-border">
          <span className="font-medium text-xs">Per page:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 px-2 py-0.5 rounded-lg border border-border bg-background text-foreground text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#000080]"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Middle: Page Controls */}
      <div className="flex items-center gap-1.5 justify-center flex-wrap">
        {/* First Page */}
        <Button
          variant="outline"
          size="icon"
          disabled={currentPage === 1}
          onClick={() => onPageChange(1)}
          className="h-8.5 w-8.5 rounded-lg border-border text-foreground disabled:opacity-40"
          title="First Page"
        >
          <ChevronsLeft className="w-4 h-4" />
        </Button>

        {/* Previous Page */}
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="h-8.5 px-2.5 rounded-lg border-border text-foreground gap-1 text-xs font-semibold disabled:opacity-40"
          title="Previous Page"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Prev</span>
        </Button>

        {/* Desktop Page Numbers */}
        <div className="hidden sm:flex items-center gap-1">
          {getPageNumbers().map((page, index) => {
            if (page === '...') {
              return (
                <span
                  key={`ellipsis-${index}`}
                  className="px-2 text-xs font-bold text-muted-foreground select-none"
                >
                  •••
                </span>
              );
            }

            const isActive = page === currentPage;
            return (
              <Button
                key={page}
                variant={isActive ? 'default' : 'outline'}
                size="sm"
                onClick={() => onPageChange(page)}
                className={`h-8.5 w-8.5 p-0 rounded-lg text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#000080] text-white hover:bg-[#000080]/90 dark:bg-blue-600 dark:hover:bg-blue-500 shadow-xs'
                    : 'border-border text-foreground hover:bg-muted'
                }`}
              >
                {page}
              </Button>
            );
          })}
        </div>

        {/* Mobile Page Indicator */}
        <div className="sm:hidden px-2 text-xs font-semibold text-foreground">
          Page {currentPage} of {totalPages}
        </div>

        {/* Next Page */}
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="h-8.5 px-2.5 rounded-lg border-border text-foreground gap-1 text-xs font-semibold disabled:opacity-40"
          title="Next Page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-4 h-4" />
        </Button>

        {/* Last Page */}
        <Button
          variant="outline"
          size="icon"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(totalPages)}
          className="h-8.5 w-8.5 rounded-lg border-border text-foreground disabled:opacity-40"
          title="Last Page"
        >
          <ChevronsRight className="w-4 h-4" />
        </Button>
      </div>

      {/* Right: Quick Jump */}
      {totalPages > 4 && (
        <form onSubmit={handleJumpSubmit} className="hidden lg:flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground font-medium">Go to:</span>
          <Input
            type="number"
            min={1}
            max={totalPages}
            placeholder={String(currentPage)}
            value={jumpPage}
            onChange={(e) => setJumpPage(e.target.value)}
            className="h-8.5 w-14 text-center text-xs px-1 rounded-lg border-border"
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            className="h-8.5 w-8.5 text-muted-foreground hover:text-foreground"
            title="Jump to page"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </form>
      )}
    </div>
  );
}
