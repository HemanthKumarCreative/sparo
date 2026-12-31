"use client";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { cn } from "@/lib/utils"
import { Icon, type IconName } from "./icon"

export { Icon, type IconName, type IconSize } from "./icon"

export function EmptyState({
  icon = "route",
  heading: Heading = "h3",
  title,
  children,
  action,
  className,
}: {
  icon?: IconName;
  heading?: "h2" | "h3";
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("empty-state", className)} role="status">
      <span className="empty-symbol" aria-hidden="true">
        <Icon name={icon} size="lg" />
      </span>
      <Heading>{title}</Heading>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Disclosure({
  title,
  children,
  open = false,
  className,
}: {
  title: ReactNode
  children: ReactNode
  open?: boolean
  className?: string
}) {
  const [expanded, setExpanded] = useState(open)
  // Browsers fire `toggle` for a section that mounts open. Only a rider's
  // own toggle should move the page.
  const mountedOpen = useRef(open)
  useEffect(() => {
    if (open) setExpanded(true)
  }, [open])
  return (
    <details
      className={cn("disclosure", className)}
      open={expanded}
      onToggle={(event) => {
        const details = event.currentTarget
        setExpanded(details.open)
        if (mountedOpen.current) {
          mountedOpen.current = false
          if (details.open) return
        }
        if (!details.open || details.closest("dialog")) return
        const viewport = details.closest(".ride-workspace-panels, .rider-app-main")
        const summary = details.querySelector("summary")
        if (!viewport || !summary) return
        // Show a short section in full, or reveal the first action in a long
        // one. Keep the toggle in view so keyboard focus stays visible.
        const bounds = viewport.getBoundingClientRect()
        const label = summary.getBoundingClientRect()
        if (label.top < bounds.top || label.top >= bounds.bottom) return
        const firstControl = details.querySelector<HTMLElement>(
          ".disclosure-body :is(button, input:not([type=hidden]), select, textarea, a[href])",
        )
        const body = details.getBoundingClientRect()
        const firstBottom = firstControl?.getBoundingClientRect().bottom ?? 0
        const needed = body.height <= bounds.height
          ? body.bottom
          : Math.min(body.bottom, Math.max(label.bottom + 152, firstBottom + 8))
        if (needed > bounds.bottom) {
          viewport.scrollBy({ top: Math.min(needed - bounds.bottom, label.top - bounds.top), behavior: "instant" })
        }
      }}
    >
      <summary>
        <span className="disclosure-title">{title}</span>
        <Icon name="chevronDown" size="sm" className="disclosure-chevron" />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  )
}
export type WorkspaceItem = {
  id: string;
  label: string;
  icon: IconName;
  content: ReactNode;
};
/** One panel at a time; all stay mounted so in-progress forms survive. */
export function Workspace({
  items,
  label,
  selectedId,
  onSelect,
}: {
  items: WorkspaceItem[]
  label: string
  /** Controlled active panel id (e.g. Fare CTA → Route). */
  selectedId?: string
  onSelect?: (id: string) => void
}) {
  const [selected, setSelected] = useState(
    selectedId ?? items[0]?.id ?? "",
  )
  const id = useId()
  const tablistId = `${id}-tabs`
  const panels = useRef<HTMLDivElement>(null)
  const itemIds = items.map((item) => item.id).join("|")
  useEffect(() => {
    if (selectedId && itemIds.split("|").includes(selectedId))
      setSelected(selectedId)
  }, [selectedId, itemIds])
  const current = items.some((item) => item.id === selected)
    ? selected
    : (items[0]?.id ?? "")

  useLayoutEffect(() => {
    // All tabs share a scroller. A long form must not leave the next tab
    // halfway down its content.
    if (panels.current) panels.current.scrollTop = 0
  }, [current])

  useEffect(() => {
    onSelect?.(current)
  }, [current, onSelect])

  const selectPanel = (nextId: string) => {
    setSelected(nextId)
    onSelect?.(nextId)
  }

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (!items.length) return
    const last = items.length - 1
    let next = index
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault()
      next = index === last ? 0 : index + 1
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault()
      next = index === 0 ? last : index - 1
    } else if (event.key === "Home") {
      event.preventDefault()
      next = 0
    } else if (event.key === "End") {
      event.preventDefault()
      next = last
    } else return
    const target = items[next]
    if (!target) return
    selectPanel(target.id)
    const node = document.getElementById(`${id}-tab-${target.id}`)
    node?.focus()
  }

  return (
    <div className="ride-workspace" data-active-panel={current}>
      <footer className="ride-detail-footer">
        <div
          id={tablistId}
          role="tablist"
          className="ride-workspace-nav"
          aria-label={label}
        >
          {items.map((item, index) => {
            const active = current === item.id
            return (
              <button
                type="button"
                key={item.id}
                id={`${id}-tab-${item.id}`}
                role="tab"
                className="ride-workspace-tab"
                aria-selected={active}
                aria-controls={`${id}-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectPanel(item.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </footer>
      <div ref={panels} className="ride-workspace-panels">
        {items.map((item) => {
          const active = current === item.id
          return (
            <section
              key={item.id}
              id={`${id}-${item.id}`}
              role="tabpanel"
              tabIndex={active ? 0 : -1}
              className={cn(
                "ride-workspace-panel",
                item.id === "chat" && "ride-workspace-panel--chat",
              )}
              aria-labelledby={`${id}-tab-${item.id}`}
              hidden={!active}
            >
              {item.content}
            </section>
          )
        })}
      </div>
    </div>
  )
}
