// Loads every row of a query in 1000-row chunks (PostgREST caps one response), up to `cap` rows.
// build() must return a fresh query each call, e.g. () => supabase.from('x').select('*').eq(...).order(...)
import { useEffect, useMemo, useState } from 'react'
import { paginateItems } from '../components/PaginationBar'

export async function fetchAll(build, { chunk = 1000, cap = 20000 } = {}) {
  const rows = []
  for (let from = 0; from < cap; from += chunk) {
    const { data, error } = await build().range(from, Math.min(from + chunk, cap) - 1)
    if (error) return { data: rows.length ? rows : null, error }
    rows.push(...(data || []))
    if (!data || data.length < chunk) break
  }
  return { data: rows, error: null }
}

// Client-side pages for long lists, so the screen never renders thousands of rows at once.
// Goes back to page 1 whenever `resetKey` changes (e.g. a filter).
export function usePaged(items, pageSize = 25, resetKey = '') {
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(pageSize)
  useEffect(() => { setPage(1) }, [resetKey, size])
  const view = useMemo(() => paginateItems(items, page, size), [items, page, size])
  return { ...view, setPage, setPageSize: setSize, bar: { page: view.page, pageSize: view.pageSize, total: view.total, onPageChange: setPage, onPageSizeChange: setSize, compact: true } }
}
