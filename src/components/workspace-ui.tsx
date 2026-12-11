"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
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
  Plus,
  Route,
  Search,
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
  | "check"
  | "globe"
  | "search"
  | "close"
  | "plus"
  | "minus"
  | "chevronDown"
  | "locate"
  | "car";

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
  check: Check,
  globe: Globe,
  search: Search,
  close: X,
  plus: Plus,
  minus: Minus,
  chevronDown: ChevronDown,
  locate: LocateFixed,
  car: CarFront,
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
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-symbol">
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
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  const [expanded, setExpanded] = useState(open);
  useEffect(() => {
    if (open) setExpanded(true);
  }, [open]);
  return (
    <details
      className="disclosure"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <span>{title}</span>
        <Icon
          name="chevronDown"
          size="sm"
          className="disclosure-chevron"
        />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}
export type WorkspaceItem = {
  id: string;
  label: string;
  icon: IconName;
  content: ReactNode;
};
/** Sections stay mounted on one page so in-progress forms survive scrolling. */
export function Workspace({
  items,
  label,
}: {
  items: WorkspaceItem[];
  label: string;
}) {
  const [selected, setSelected] = useState(items[0]?.id ?? "");
  const id = useId();
  const current = items.some((item) => item.id === selected)
    ? selected
    : items[0]?.id;
  return (
    <div className="flex flex-col gap-6">
      <nav
        className="sticky top-2 z-10 flex gap-2 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-sm"
        aria-label={label}
      >
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--color-muted)] aria-[current=page]:bg-[var(--color-primary)] aria-[current=page]:text-[var(--color-surface)]"
            aria-current={current === item.id ? "page" : undefined}
            onClick={() => {
              setSelected(item.id);
              document.getElementById(`${id}-${item.id}`)?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      {items.map((item) => (
        <section
          key={item.id}
          id={`${id}-${item.id}`}
          className="scroll-mt-24 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm"
          aria-label={item.label}
        >
          {item.content}
        </section>
      ))}
    </div>
  );
}
