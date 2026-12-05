import { CircleAlert, History, LayoutGrid, ListTree, Settings2, Store } from "lucide-react";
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
import { ISSUES } from "@/data/sample";
import { effectiveShop, workspaceState } from "@/domain/effective";
import { useScoped, useStore } from "@/state/store";
import { Logo } from "./logo";
import { StatusPill } from "./status";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/shops", label: "Shops", icon: Store },
  { to: "/feeds", label: "Feeds", icon: ListTree },
  { to: "/issues", label: "Issues", icon: CircleAlert },
  { to: "/runs", label: "Run history", icon: History },
];

export function AppSidebar() {
  const { settings, scope, setScope } = useStore();
  const { feedIds } = useScoped();
  const { pathname } = useLocation();
  const ws = workspaceState(settings.workspace);
  const errorCount = ISSUES.filter((i) => i.severity === "error" && feedIds.has(i.feedId)).length;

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
                    <SidebarMenuBadge className="text-error">{errorCount}</SidebarMenuBadge>
                  )}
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
          Sample data. Switches you change are saved in this browser only.
        </p>
        <p className="tabular text-xs text-ink-3">Settings revision {settings.revision}</p>
      </SidebarFooter>
    </Sidebar>
  );
}
