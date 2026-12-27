const COMPAT_HINTS = [
  'could not find',
  'does not exist',
  'schema cache',
  'relation',
  'column',
]

function errorText(error) {
  return [error?.message, error?.details, error?.hint]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function isSchemaCompatError(error) {
  const text = errorText(error)
  if (!text) return false
  return COMPAT_HINTS.some(token => text.includes(token))
}

export function omitKeys(record, keys = []) {
  const copy = { ...(record || {}) }
  keys.forEach(key => {
    delete copy[key]
  })
  return copy
}

export async function executeWithFallback(primaryOperation, fallbackOperation = null) {
  const primaryResult = await primaryOperation()
  if (!fallbackOperation || !primaryResult?.error || !isSchemaCompatError(primaryResult.error)) {
    return primaryResult
  }
  return fallbackOperation(primaryResult.error)
}

/** Column named in a "column not found" error, or null. */
export function missingColumn(error) {
  const text = [error?.message, error?.details, error?.hint].filter(Boolean).join(' ')
  const m = text.match(/could not find the '([^']+)' column/i) || text.match(/column "?(?:[a-z_]+\.)?([a-z_]+)"? (?:of relation "?[a-z_]+"? )?does not exist/i)
  return m ? m[1] : null
}

/**
 * Write a row, dropping any column this hospital's database does not have yet, so an older
 * database never blocks the work (e.g. a release failing on prescriptions.payment_method).
 * `run(body)` does the insert/update and returns the Supabase result.
 */
export async function writeSkippingMissingColumns(run, payload, maxTries = 6) {
  let body = { ...(payload || {}) }
  let result = await run(body)
  for (let i = 0; i < maxTries && result?.error; i++) {
    const col = missingColumn(result.error)
    if (!col || !(col in body)) break
    const { [col]: _dropped, ...rest } = body
    body = rest
    result = await run(body)
  }
  return result
}
