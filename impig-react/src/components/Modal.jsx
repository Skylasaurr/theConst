import { useEffect, useRef } from 'react'

const SIZE = { sm: 'w-[min(400px,100vw-1.5rem)]', md: 'w-[min(460px,100vw-1.5rem)]', lg: 'w-[min(640px,100vw-1.5rem)]' }

export default function Modal({ open, title, subtitle, size = 'md', onClose, children }) {
  const ref = useRef(null)
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    const d = ref.current
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={() => openRef.current && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto max-h-[calc(100dvh-1.5rem)] ${SIZE[size]} overflow-y-auto rounded-lg border border-line bg-surface p-0 text-ink backdrop:bg-black/55`}
    >
      {open && (
        <div className="p-5">
          <h2 className="m-0 font-display text-[22px] font-bold">{title}</h2>
          {subtitle && <p className="m-0 mt-0.5 text-sm text-muted">{subtitle}</p>}
          <div className="mt-3">{children}</div>
        </div>
      )}
    </dialog>
  )
}
