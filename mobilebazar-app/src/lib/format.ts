export function formatPrice(price: number): string {
  return `Rs ${Number(price || 0).toLocaleString('en-PK')}`
}

export function formatStorage(gb: number): string {
  if (gb >= 1024) {
    return `${gb / 1024}TB`
  }
  return `${gb}GB`
}

export function formatPtaBadge(ptaStatus: string | null | undefined): {
  label: string
  isApproved: boolean
} {
  switch (ptaStatus) {
    case 'pta_approved':
      return { label: 'PTA Approved', isApproved: true }
    case 'cpid_approved':
      return { label: 'CPID Approved', isApproved: true }
    case 'non_pta_sim_working':
      return { label: 'Non-PTA (SIM)', isApproved: false }
    case 'non_pta':
      return { label: 'Non-PTA', isApproved: false }
    case 'jv_locked':
      return { label: 'JV Locked', isApproved: false }
    default:
      return { label: 'PTA Check', isApproved: false }
  }
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return ''
  const diffMs = Date.now() - new Date(isoDate).getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return `${Math.floor(days / 30)}mo ago`
}
