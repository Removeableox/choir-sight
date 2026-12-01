import { useEffect } from 'react'
import { X } from 'lucide-react'

export interface ToastMessage {
  id: string
  text: string
  tone?: 'info' | 'error' | 'success' | 'trophy'
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[]
  onDismiss: (id: string) => void
}) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage
  onDismiss: (id: string) => void
}) {
  useEffect(() => {
    const id = window.setTimeout(() => onDismiss(toast.id), 4200)
    return () => window.clearTimeout(id)
  }, [toast.id, onDismiss])

  return (
    <div
      className={`toast toast-${toast.tone ?? 'info'}${toast.tone === 'trophy' ? ' toast-trophy' : ''}`}
      role="status"
      data-testid="toast"
    >
      <span>{toast.text}</span>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => onDismiss(toast.id)}>
        <X size={14} />
      </button>
    </div>
  )
}
