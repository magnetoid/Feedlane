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
import { workspaceState } from "@/domain/effective";
import { usePublishedBuilds } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";
import { Logo } from "./logo";
import { NAV, PREVIEWS, WORKSPACE, type NavItem } from "./nav";
import { StatusPill } from "./status";

/*
  The sidebar is dark asphalt; the page you're on gets a dashed lane marking. Which shops are
  shown is chosen in the top bar, next to the page it changes.
*/

const ITEM =
  "nav-lane relative h-9 gap-2.5 text-asphalt-ink-2 hover:bg-asphalt-raised hover:text-asphalt-ink data-[active=true]:bg-asphalt-active data-[active=true]:font-medium data-[active=true]:text-asphalt-ink [&>svg]:text-asphalt-ink-3 data-[active=true]:[&>svg]:text-lane-mark";

export function AppSidebar() {
  const { settings, rules } = useStore();
  const { shops, feeds, feedIds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const { pathname, search } = useLocation();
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

  // Settings is a popup over the current page, so it never takes the lane marking from that page.
  const isActive = (to: string, end?: boolean) => !to.startsWith("#") && (end ? pathname === to : pathname.startsWith(to));

  const badge = (to: string) => {
    if (to === "/issues" && errorCount > 0)
      return (
        <SidebarMenuBadge className="text-asphalt-error" aria-label={`${errorCount} kinds of error`}>
          {errorCount}
        </SidebarMenuBadge>
      );
    if (to === "/runs" && heldCount > 0)
      return (
        <SidebarMenuBadge className="text-asphalt-warn" aria-label={`${heldCount} held ${heldCount === 1 ? "run" : "runs"} to review`}>
          {heldCount}
        </SidebarMenuBadge>
      );
    if (to === "/approvals" && waiting > 0)
      return (
        <SidebarMenuBadge className="text-asphalt-warn" aria-label={`${waiting} waiting for approval`}>
          {waiting}
        </SidebarMenuBadge>
      );
    return null;
  };

  const items = (list: NavItem[]) => (
    <SidebarMenu className="gap-0.5">
      {list.map((item) => (
        <SidebarMenuItem key={item.to}>
          <SidebarMenuButton asChild isActive={isActive(item.to, item.end)} className={ITEM}>
            <NavLink to={item.to.startsWith("#") ? { pathname, search, hash: item.to } : item.to} end={item.end}>
              <item.icon />
              <span>{item.label}</span>
            </NavLink>
          </SidebarMenuButton>
          {badge(item.to)}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  return (
    <Sidebar className="border-r-0">
      <SidebarHeader className="gap-3 px-4 pt-5 pb-3">
        <Logo tone="dark" />
        <div className="flex min-h-6 items-center justify-between gap-2">
          <span className="truncate font-medium text-asphalt-ink">{settings.workspace.name}</span>
          {ws.status !== "on" && <StatusPill status={ws.status} kind="workspace" />}
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-1">
        <SidebarGroup className="py-1">
          <SidebarGroupContent>{items(NAV)}</SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-1">
          <SidebarGroupLabel className="text-asphalt-ink-3">Previews</SidebarGroupLabel>
          <SidebarGroupContent>{items(PREVIEWS)}</SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-1">
          <SidebarGroupLabel className="text-asphalt-ink-3">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>{items(WORKSPACE)}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-asphalt-line px-4 py-3">
        <p className="text-xs leading-relaxed text-asphalt-ink-3">
          Sample data, saved in this browser only. Settings revision <span className="tabular">{settings.revision}</span>.
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}
