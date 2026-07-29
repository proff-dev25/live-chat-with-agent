export type PaginatedResult<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export const DEFAULT_PAGE_SIZE = 10
export const DEFAULT_ADMIN_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 50

export function parsePaginationParams(
  searchParams: URLSearchParams,
  defaults?: { pageSize?: number }
): { page: number; pageSize: number; skip: number } {
  const defaultSize = defaults?.pageSize ?? DEFAULT_PAGE_SIZE
  const rawPage = Number(searchParams.get("page") ?? "1")
  const rawSize = Number(searchParams.get("pageSize") ?? String(defaultSize))

  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1
  const pageSize = Number.isFinite(rawSize) && rawSize > 0
    ? Math.min(MAX_PAGE_SIZE, Math.floor(rawSize))
    : defaultSize

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  }
}

export function paginatedResponse<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)
  return {
    items,
    page,
    pageSize,
    total,
    totalPages,
  }
}
