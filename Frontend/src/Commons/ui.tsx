import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from "react"
import { X } from "lucide-react"
import * as DialogPrimitive from "@radix-ui/react-dialog"

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger"

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-on-accent hover:bg-accent-hover disabled:bg-subtle disabled:text-muted",
    secondary: "border border-line bg-surface text-fg hover:bg-subtle",
    ghost: "text-muted hover:bg-subtle hover:text-fg",
    danger: "bg-danger text-on-accent hover:opacity-90 disabled:bg-subtle disabled:text-muted",
  }
  return <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`} />
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full rounded-md border border-line bg-surface px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent ${className}`} />
}

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`rounded-lg border border-line bg-surface ${className}`} />
}

export function Badge({ tone = "neutral", className = "", children }: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info"
  className?: string
  children: ReactNode
}) {
  const tones = {
    neutral: "bg-subtle text-muted",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    danger: "bg-danger/10 text-danger",
    info: "bg-accent-soft text-accent",
  }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]} ${className}`}>{children}</span>
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-subtle ${className}`} />
}

export function EmptyState({ title, description, action }: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return <div className="rounded-lg border border-dashed border-line/80 bg-subtle/25 px-5 py-12 text-center">
    <p className="font-medium text-fg">{title}</p>
    {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
    <span>{message}</span>
    {onRetry && <Button type="button" variant="secondary" onClick={onRetry}>Try again</Button>}
  </div>
}

export function Toast({ message, tone = "success", onDismiss }: {
  message: string
  tone?: "success" | "error"
  onDismiss?: () => void
}) {
  return <div role={tone === "error" ? "alert" : "status"}
    className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
      tone === "error" ? "border-danger/30 bg-danger/10 text-danger" : "border-success/30 bg-success/10 text-success"
    }`}>
    <span>{message}</span>
    {onDismiss && <button type="button" aria-label="Dismiss" onClick={onDismiss} className="rounded-md p-1 hover:bg-black/5"><X size={15} /></button>}
  </div>
}

export function Dialog({ open, title, onClose, children, className = "max-w-xl" }: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <DialogPrimitive.Content
          aria-label={title}
          className={`fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl md:p-6 ${className}`}
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function Tabs({ value, onChange, items, label }: {
  value: string
  onChange: (value: string) => void
  items: { value: string; label: string }[]
  label: string
}) {
  const idPrefix = label.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  return <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
    {items.map((item, index) => <button key={item.value} id={`${idPrefix}-tab-${item.value}`} type="button" role="tab"
      aria-controls={`${idPrefix}-panel`} aria-selected={value === item.value} tabIndex={value === item.value ? 0 : -1}
      onClick={() => onChange(item.value)}
      onKeyDown={(event) => {
        const nextIndex = event.key === "ArrowRight" ? (index + 1) % items.length
          : event.key === "ArrowLeft" ? (index - 1 + items.length) % items.length
            : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1
        if (nextIndex < 0) return
        event.preventDefault()
        onChange(items[nextIndex].value)
        document.getElementById(`${idPrefix}-tab-${items[nextIndex].value}`)?.focus()
      }}
      className={`border-b-2 px-3 py-2 text-sm ${value === item.value ? "border-accent font-medium text-accent-hover" : "border-transparent text-muted hover:text-fg"}`}>
      {item.label}
    </button>)}
  </div>
}

export function Table({ children, className = "", ...props }: HTMLAttributes<HTMLTableElement>) {
  return <div className="overflow-x-auto rounded-md border border-line">
    <table {...props} className={`w-full border-collapse text-left text-sm ${className}`}>{children}</table>
  </div>
}
