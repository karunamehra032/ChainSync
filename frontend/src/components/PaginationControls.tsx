import { PaginationMeta } from '../types';

export function PaginationControls({
  pagination,
  onPageChange,
}: {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  if (pagination.totalPages <= 1 && pagination.total <= pagination.limit) {
    return null;
  }
  return (
    <div className="pagination">
      <span style={{ color: '#64748b', fontSize: 12 }}>
        Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
      </span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        disabled={pagination.page <= 1}
        onClick={() => onPageChange(pagination.page - 1)}
      >
        Previous
      </button>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        disabled={pagination.page >= pagination.totalPages}
        onClick={() => onPageChange(pagination.page + 1)}
      >
        Next
      </button>
    </div>
  );
}
