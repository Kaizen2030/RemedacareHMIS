// The unfinished consultation note of a visit, kept on this computer. The queue popup and the Consultation page share
// it, so a note started in one opens in the other.
const key = (visitId) => `remedacare:consultation-draft:${visitId || 'unknown'}`

export function readLocalConsultationDraft(visitId) {
  try {
    const raw = window.localStorage.getItem(key(visitId))
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

export function writeLocalConsultationDraft(visitId, payload) {
  try { window.localStorage.setItem(key(visitId), JSON.stringify(payload)) } catch { /* storage full or blocked */ }
}

export function clearLocalConsultationDraft(visitId) {
  try { window.localStorage.removeItem(key(visitId)) } catch { /* storage blocked */ }
}
