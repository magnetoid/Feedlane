import {
  Bell,
  CircleAlert,
  FolderTree,
  History,
  LayoutGrid,
  ListChecks,
  ListTree,
  Megaphone,
  Package,
  PencilLine,
  RefreshCw,
  ScrollText,
  Settings2,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";

/* The dashboard's pages, for the sidebar and the search. */

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const NAV: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/shops", label: "Shops", icon: Store },
  { to: "/feeds", label: "Feeds", icon: ListTree },
  { to: "/products", label: "Products", icon: Package },
  { to: "/overrides", label: "Overrides", icon: PencilLine },
  { to: "/issues", label: "Issues", icon: CircleAlert },
  { to: "/approvals", label: "Approvals", icon: ListChecks },
  { to: "/runs", label: "Run history", icon: History },
  { to: "/advertising", label: "Advertising", icon: Megaphone },
];

// Features shown with sample data before they're released. Each page says so at the top.
export const PREVIEWS: NavItem[] = [
  { to: "/stock", label: "Stock and price sync", icon: RefreshCw },
  { to: "/categories", label: "Category mapping", icon: FolderTree },
  { to: "/alerts", label: "Alerts", icon: Bell },
];

export const WORKSPACE: NavItem[] = [
  { to: "/activity", label: "Activity", icon: ScrollText },
  { to: "/team", label: "Team", icon: Users },
  { to: "#settings", label: "Settings", icon: Settings2 },
];
