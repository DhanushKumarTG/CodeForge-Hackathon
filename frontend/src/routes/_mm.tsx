import { Outlet, createFileRoute } from "@tanstack/react-router";
import { ToastProvider } from "@/components/app/ui";
import { AppThemeProvider } from "@/theme/AppThemeProvider";

/** Everything that uses MUI sits under this route: one theme, client-rendered, one toast host. */
export const Route = createFileRoute("/_mm")({
  ssr: false,
  component: () => (
    <AppThemeProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    </AppThemeProvider>
  ),
});
