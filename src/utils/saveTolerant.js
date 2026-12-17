// Save a row even when the hospital's database is older and lacks some columns: each "column not found" error drops that
// column and tries again. Returns { error, dropped } so the caller can react (e.g. keep a job title in role instead).
const missingColumn = (msg) => {
  const m = String(msg || '').match(/'([a-z_0-9]+)' column|column "?(?:[a-z_]+\.)?([a-z_0-9]+)"? (?:of relation "?[a-z_]+"? )?does not exist/i)
  return m ? (m[1] || m[2]) : null
}

export async function saveDroppingMissing(run, row) {
  let data = { ...row }
  const dropped = []
  for (let i = 0; i < 30; i += 1) {
    const res = await run(data)
    const col = res?.error ? missingColumn(res.error.message) : null
    if (!col || !(col in data)) return { ...res, dropped }
    dropped.push(col)
    const { [col]: _gone, ...rest } = data   // eslint-disable-line no-unused-vars
    data = rest
  }
  return { error: { message: 'Could not save: too many missing columns.' }, dropped }
}
