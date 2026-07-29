"use client"

type PaginationControlsProps = {
  page: number
  totalPages: number
  total: number
  loading?: boolean
  onPageChange: (page: number) => void
  label?: string
}

export default function PaginationControls({
  page,
  totalPages,
  total,
  loading = false,
  onPageChange,
  label = "items",
}: PaginationControlsProps) {
  if (totalPages <= 1 && total === 0) return null

  const safeTotalPages = Math.max(totalPages, 1)

  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <p className="text-xs text-slate-500">
        {total} {label} · Page {Math.min(page, safeTotalPages)} of {safeTotalPages}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={loading || page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  )
}
