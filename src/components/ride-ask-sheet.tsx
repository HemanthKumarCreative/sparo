"use client"
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Button } from "./ui"
import { Icon } from "./workspace-ui"

const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex="0"]'
const dismissDistance = 80

const tabbable = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(focusable)].filter((node) => {
    if (!node.getClientRects().length) return false
    if (node.closest("details:not([open])") && !node.matches("summary")) return false
    if (!(node instanceof HTMLInputElement) || node.type !== "radio" || node.checked) return true
    // Tab stops once in a radio group, on the checked option when there is one.
    const group = [...root.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${node.name}"]:not(:disabled)`)]
    return !group.some((radio) => radio.checked) && group[0] === node
  })

/** Modal bottom sheet for one ride question at a time. */
export const RideAskSheet = ({
  title,
  step,
  total,
  question,
  bodyRef,
  footer,
  onClose,
  children,
}: {
  title: string
  /** Leave out progress when editing a single answer. */
  step?: number | undefined
  total?: number | undefined
  question: string
  bodyRef: RefObject<HTMLDivElement | null>
  footer: ReactNode
  onClose: () => void
  children: ReactNode
}) => {
  const id = useId()
  const layer = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const dragStart = useRef<number | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)

  // Stay inside the rider shell so its styles and container queries apply.
  useLayoutEffect(() => {
    setHost(document.querySelector<HTMLElement>(".rider-shell") ?? document.body)
  }, [])

  useLayoutEffect(() => {
    const root = layer.current
    if (!host || !root) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const background = [...host.children].filter(
      (node): node is HTMLElement => node instanceof HTMLElement && node !== root && !node.inert,
    )
    for (const node of background) node.inert = true
    return () => {
      for (const node of background) node.inert = false
      if (previous?.isConnected && previous !== document.body) previous.focus({ preventScroll: true })
    }
  }, [host])

  useLayoutEffect(() => {
    if (!host) return
    sheet.current?.scrollTo({ top: 0 })
    bodyRef.current?.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [host, question, bodyRef])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Portaled pickers handle their own keys.
    if (!sheet.current?.contains(event.target as Node)) return
    if (event.key === "Escape") {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== "Tab") return
    const items = tabbable(sheet.current)
    const first = items[0]
    const last = items.at(-1)
    if (!first || !last) return event.preventDefault()
    const current = document.activeElement
    if (event.shiftKey && (current === first || current === heading.current || current === sheet.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && current === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleDragStart = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("button")) return
    dragStart.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const handleDragMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null || !sheet.current) return
    const distance = Math.max(0, event.clientY - dragStart.current)
    sheet.current.style.transform = `translateY(${distance}px)`
  }
  const handleDragEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null || !sheet.current) return
    const distance = event.clientY - dragStart.current
    dragStart.current = null
    sheet.current.style.transform = ""
    if (event.type === "pointerup" && distance > dismissDistance) onClose()
  }

  if (!host) return null
  const progress = step !== undefined && total !== undefined
  const headingNode = <h2 id={`${id}-title`} ref={heading} tabIndex={-1} className="ride-ask-heading">{title}</h2>
  return createPortal(
    <div className="ride-sheet-layer" ref={layer}>
      <div className="ride-sheet-backdrop" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheet}
        className="ride-sheet"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={`${id}-title`}
        aria-describedby={progress ? `${id}-progress` : undefined}
        onKeyDown={handleKeyDown}
      >
        <div
          className="ride-sheet-header"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          <span className="ride-sheet-handle" aria-hidden="true" />
          <div className="ride-sheet-topline">
            {progress ? (
              <>
                <div className="ride-sheet-steps" aria-hidden="true">
                  {Array.from({ length: total }, (_, index) => (
                    <span key={index} data-done={index < step || undefined} />
                  ))}
                </div>
                <p id={`${id}-progress`} className="ride-ask-progress">
                  <span className="sr-only">Question </span>{step} of {total}
                </p>
              </>
            ) : headingNode}
            <Button type="button" emphasis="ghost" intent="neutral" className="ride-sheet-close" aria-label="Close ride details" onClick={onClose}>
              <Icon name="close" size="md" />
            </Button>
          </div>
          {progress && headingNode}
        </div>
        <div className="ride-sheet-body" ref={bodyRef}>
          <div key={question} className="ride-ask">{children}</div>
        </div>
        <div className="ride-sheet-footer" role="group" aria-label="Ride setup">{footer}</div>
      </div>
    </div>,
    host,
  )
}
