// Invoice numbers that do not repeat: date + time + 4 random characters (INV-261231-143205-K7QD).
// The old INV-<last 6 digits of the clock> came round again every ~17 minutes.
export function newInvoiceNo(prefix = 'INV', now = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  const date = `${String(now.getFullYear()).slice(2)}${p(now.getMonth() + 1)}${p(now.getDate())}`
  const time = `${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
  const bytes = new Uint8Array(4)
  ;(globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(bytes) : bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256) }))
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return `${prefix}-${date}-${time}-${Array.from(bytes, (b) => abc[b % abc.length]).join('')}`
}
