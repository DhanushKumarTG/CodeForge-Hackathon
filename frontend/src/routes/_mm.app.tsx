import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { Shell } from "@/components/app/Shell";
import { AuthProvider, isUnauthorized, meQuery } from "@/lib/auth";

/** The signed-in area. Anyone without a session goes to the sign-in page. */
export const Route = createFileRoute("/_mm/app")({
  beforeLoad: async ({ context }) => {
    try {
      const me = await context.queryClient.ensureQueryData(meQuery);
      return { me };
    } catch (e) {
      if (isUnauthorized(e)) throw redirect({ to: "/login" });
      throw e;
    }
  },
  component: AppLayout,
});

function AppLayout() {
  const { me } = Route.useRouteContext();
  return (
    <AuthProvider me={me}>
      <Shell>
        <Outlet />
      </Shell>
    </AuthProvider>
  );
}
