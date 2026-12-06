import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation } from "react-router";
import { SettingsDialog } from "@/components/settings-dialog";
import { AppSidebar } from "@/components/app-sidebar";
import { ChangeProvider, useChange } from "@/components/change-dialog";
import { CommandSearch } from "@/components/command-search";
import { Notifications } from "@/components/notifications";
import { EmptyState } from "@/components/page";
import { ScopePicker } from "@/components/scope-picker";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { workspaceState } from "@/domain/effective";
import { ActivityPage } from "@/pages/activity";
import { AddShopPage } from "@/pages/add-shop";
import { AdvertisingPage } from "@/pages/advertising";
import { AlertsPage } from "@/pages/alerts";
import { ApprovalsPage } from "@/pages/approvals";
import { CategoriesPage } from "@/pages/categories";
import { FeedDetailPage } from "@/pages/feed-detail";
import { FeedsPage } from "@/pages/feeds";
import { IssuesPage } from "@/pages/issues";
import { OverviewPage } from "@/pages/overview";
import { OverridesPage } from "@/pages/overrides";
import { ProductsPage } from "@/pages/products";
import { RunsPage } from "@/pages/runs";
import { ShopSetupPage } from "@/pages/shop-setup";
import { ShopsPage } from "@/pages/shops";
import { StockSyncPage } from "@/pages/stock-sync";
import { TeamPage } from "@/pages/team";
import { useSubmissionNotices } from "@/state/channel";
import { StoreProvider, useStore } from "@/state/store";

function WorkspaceBanner() {
  const { settings } = useStore();
  const request = useChange();
  const ws = workspaceState(settings.workspace);
  if (ws.status === "on") return null;

  const suspended = settings.workspace.suspended;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paused-soft px-4 py-2.5 md:px-8">
      <p className="text-ink">
        <span className="font-medium">{suspended ? "Workspace suspended by the platform." : "Workspace paused."}</span>{" "}
        <span className="text-ink-2">
          {suspended
            ? "Contact support to lift it. Imports, feed deliveries and Janus actions are stopped."
            : "Imports, feed deliveries and Janus actions are stopped until you resume it."}
        </span>
      </p>
      {!suspended && (
        <Button
          size="sm"
          onClick={() =>
            request({
              action: { type: "workspace/setPaused", paused: false },
              title: "Resume workspace?",
              confirmLabel: "Resume workspace",
              done: "Workspace resumed",
            })
          }
        >
          Resume workspace
        </Button>
      )}
    </div>
  );
}

function Layout() {
  useSubmissionNotices();

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-paper">
        <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/80">
          <div className="flex h-14 items-center gap-2 border-b border-line px-4 md:px-8">
            <SidebarTrigger className="-ml-1.5 text-ink-2" />
            <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
            <ScopePicker />
            <div className="ml-auto flex items-center gap-1.5">
              <CommandSearch />
              <Notifications />
            </div>
          </div>
          <WorkspaceBanner />
        </div>
        <div className="mx-auto w-full max-w-[1240px] px-4 py-7 md:px-8 md:py-9">
          <Outlet />
        </div>
        <SettingsDialog />
      </SidebarInset>
    </SidebarProvider>
  );
}

/* Old /settings addresses open the popup over the overview. */
function SettingsRedirect() {
  const { hash } = useLocation();
  return <Navigate to={{ pathname: "/", hash: hash ? `#settings/${hash.slice(1)}` : "#settings" }} replace />;
}

function NotFound() {
  return (
    <EmptyState title="There's no page here">
      <Link to="/" className="text-brand underline-offset-4 hover:underline">
        Go to the overview
      </Link>
    </EmptyState>
  );
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: "shops", element: <ShopsPage /> },
      { path: "shops/new", element: <AddShopPage /> },
      { path: "shops/:shopId/setup", element: <ShopSetupPage /> },
      { path: "feeds", element: <FeedsPage /> },
      { path: "feeds/:feedId", element: <FeedDetailPage /> },
      { path: "products", element: <ProductsPage /> },
      { path: "overrides", element: <OverridesPage /> },
      { path: "issues", element: <IssuesPage /> },
      { path: "approvals", element: <ApprovalsPage /> },
      { path: "runs", element: <RunsPage /> },
      { path: "advertising", element: <AdvertisingPage /> },
      { path: "stock", element: <StockSyncPage /> },
      { path: "categories", element: <CategoriesPage /> },
      { path: "alerts", element: <AlertsPage /> },
      { path: "activity", element: <ActivityPage /> },
      { path: "team", element: <TeamPage /> },
      { path: "settings", element: <SettingsRedirect /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export function App() {
  return (
    <StoreProvider>
      <TooltipProvider delayDuration={200}>
        <ChangeProvider>
          <RouterProvider router={router} />
        </ChangeProvider>
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </StoreProvider>
  );
}
