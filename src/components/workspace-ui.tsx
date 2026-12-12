"use client";
import {
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  CarFront,
  Check,
  ChevronDown,
  Globe,
  LocateFixed,
  MapPin,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Route,
  Search,
  SendHorizontal,
  Shield,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ICON_SIZE, ICON_STROKE } from "../lib/icons";

export type IconName =
  | "route"
  | "rides"
  | "person"
  | "pin"
  | "calendar"
  | "chat"
  | "shield"
  | "wallet"
  | "arrow"
  | "arrowLeft"
  | "check"
  | "globe"
  | "search"
  | "close"
  | "plus"
  | "minus"
  | "chevronDown"
  | "locate"
  | "car"
  | "refresh"
  | "send"
  | "pencil";

const icons: Record<IconName, LucideIcon> = {
  route: Route,
  rides: Car,
  person: UserRound,
  pin: MapPin,
  calendar: Calendar,
  chat: MessageCircle,
  shield: Shield,
  wallet: Wallet,
  arrow: ArrowRight,
  arrowLeft: ArrowLeft,
  check: Check,
  globe: Globe,
  search: Search,
  close: X,
  plus: Plus,
  minus: Minus,
  chevronDown: ChevronDown,
  locate: LocateFixed,
  car: CarFront,
  refresh: RefreshCw,
  send: SendHorizontal,
  pencil: Pencil,
};

export type IconSize = keyof typeof ICON_SIZE;

export function Icon({
  name,
  size = "md",
  className,
  ...props
}: {
  name: IconName;
  size?: IconSize;
  className?: string;
} & Omit<LucideProps, "size" | "strokeWidth" | "ref">) {
  const Mark = icons[name];
  return (
    <Mark
      className={cn("icon", className)}
      size={ICON_SIZE[size]}
      strokeWidth={ICON_STROKE}
      aria-hidden="true"
      {...props}
    />
  );
}
export function EmptyState({
  icon = "route",
  title,
  children,
  action,
  className,
}: {
  icon?: IconName;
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
      <h3>{title}</h3>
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
  useEffect(() => {
    if (open) setExpanded(true)
  }, [open])
  return (
    <details
      className={cn("disclosure", className)}
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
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
  const itemIds = items.map((item) => item.id).join("|")
  useEffect(() => {
    if (selectedId && itemIds.split("|").includes(selectedId))
      setSelected(selectedId)
  }, [selectedId, itemIds])
  const current = items.some((item) => item.id === selected)
    ? selected
    : (items[0]?.id ?? "")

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
      <div className="ride-workspace-panels">
        {items.map((item) => {
          const active = current === item.id
          return (
            <section
              key={item.id}
              id={`${id}-${item.id}`}
              role="tabpanel"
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
    </div>
  )
}
