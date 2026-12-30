import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  Globe,
  Home,
  Info,
  LocateFixed,
  Luggage,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Pencil,
  Plane,
  Plus,
  RefreshCw,
  Route,
  Search,
  SendHorizontal,
  Share2,
  Shield,
  TriangleAlert,
  UserRound,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
  type LucideProps,
} from "lucide-react"
import { clsx } from "clsx"
import { ICON_SIZE, ICON_STROKE, type IconName } from "../lib/icons"

export type { IconName }

const icons: Record<IconName, LucideIcon> = {
  route: Route,
  rides: Car,
  person: UserRound,
  users: UsersRound,
  pin: MapPin,
  calendar: Calendar,
  clock: Clock,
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
  chevronUp: ChevronUp,
  locate: LocateFixed,
  car: CarFront,
  refresh: RefreshCw,
  send: SendHorizontal,
  pencil: Pencil,
  copy: Copy,
  home: Home,
  menu: Menu,
  share: Share2,
  compass: Compass,
  luggage: Luggage,
  plane: Plane,
  info: Info,
  warning: TriangleAlert,
}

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
      className={clsx("icon", className)}
      size={ICON_SIZE[size]}
      strokeWidth={ICON_STROKE}
      aria-hidden="true"
      {...props}
    />
  );
}
