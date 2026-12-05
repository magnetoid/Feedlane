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
  Settings2,
  Store,
  Users,
} from "lucide-react";
import { NavLink, useLocation } from "react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { effectiveShop, workspaceState } from "@/domain/effective";
import { usePublishedBuilds } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";
import { Logo } from "./logo";
import { StatusPill } from "./status";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/shops", label: "Shops", icon: Store },
  { to: "/feeds", label: "Feeds", icon: ListTree },
  { to: "/products", label: "Products", icon: Package },
  { to: "/issues", label: "Issues", icon: CircleAlert },
  { to: "/approvals", label: "Approvals", icon: ListChecks },
  { to: "/runs", label: "Run history", icon: History },
  { to: "/advertising", label: "Advertising", icon: Megaphone },
];

// Features shown with sample data before they're released. Each page says so at the top.
const PREVIEWS = [
  { to: "/stock", label: "Stock and price sync", icon: RefreshCw },
  { to: "/categories", label: "Category mapping", icon: FolderTree },
  { to: "/bulk-edit", label: "Bulk edit", icon: PencilLine },
  { to: "/alerts", label: "Alerts", icon: Bell },
];

export function AppSidebar() {
  const { settings, rules, scope, setScope } = useStore();
  const { shops, feeds, feedIds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const { pathname } = useLocation();
  const ws = workspaceState(settings.workspace);
  const channel = useChannelResultsMap(feeds);
  const errorCount =
    feeds.flatMap((f) => builds.get(f.id)!.issues).filter((i) => i.severity === "error").length +
    feeds.flatMap((f) => channel.get(f.id)!.groups).filter((g) => g.type.severity === "error").length;
  const heldCount = useHeldRuns(feeds).length;
  // Submitted rule changes, and new feeds from shops being set up that wait for their starting rules.
  const waiting =
    rules.rulesets.filter((r) => r.status === "pending" && feedIds.has(r.feedId)).length +
    shops.reduce((n, s) => n + (s.setup?.pendingFeeds.length ?? 0), 0);

  const isActive = (to: string, end?: boolean) => (end ? pathname === to : pathname.startsWith(to));

  return (
    <Sidebar>
      <SidebarHeader className="gap-4 px-4 pt-5 pb-3">
        <Logo />
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium text-ink">{settings.workspace.name}</span>
          {ws.status !== "on" && <StatusPill status={ws.status} kind="workspace" />}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="shop-scope" className="text-xs text-ink-2">
            Showing
          </label>
          <Select value={scope} onValueChange={setScope}>
            <SelectTrigger id="shop-scope" className="w-full bg-surface">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All shops</SelectItem>
              <SelectSeparator />
              {settings.shops.map((shop) => {
                const eff = effectiveShop(settings, shop.id);
                return (
                  <SelectItem key={shop.id} value={shop.id}>
                    {shop.name}
                    {eff.status !== "on" && <span className="text-ink-2">(paused)</span>}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild isActive={isActive(item.to, item.end)}>
                    <NavLink to={item.to} end={item.end}>
                      <item.icon />
                      <span>{item.label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                  {item.to === "/issues" && errorCount > 0 && (
                    <SidebarMenuBadge className="text-error" aria-label={`${errorCount} kinds of error`}>
                      {errorCount}
                    </SidebarMenuBadge>
                  )}
                  {item.to === "/runs" && heldCount > 0 && (
                    <SidebarMenuBadge className="text-warn" aria-label={`${heldCount} held ${heldCount === 1 ? "run" : "runs"} to review`}>
                      {heldCount}
                    </SidebarMenuBadge>
                  )}
                  {item.to === "/approvals" && waiting > 0 && (
                    <SidebarMenuBadge className="text-warn" aria-label={`${waiting} waiting for approval`}>
                      {waiting}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Previews</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {PREVIEWS.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild isActive={isActive(item.to)}>
                    <NavLink to={item.to}>
                      <item.icon />
                      <span>{item.label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/team")}>
                  <NavLink to="/team">
                    <Users />
                    <span>Team</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/settings")}>
                  <NavLink to="/settings">
                    <Settings2 />
                    <span>Settings</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="px-4 pb-4">
        <p className="text-xs leading-relaxed text-ink-2">
          Sample data. Switches and rule changes are saved in this browser only.
        </p>
        <p className="tabular text-xs text-ink-3">Settings revision {settings.revision}</p>
      </SidebarFooter>
    </Sidebar>
  );
}
