import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Home,
  ListChecks,
  LogOut,
  Shield,
  Mail,
  School,
  SlidersHorizontal,
  StickyNote,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { childrenQuery } from "@/lib/data";
import { childIsComplete } from "@/lib/forms";
import { getAdminStatus } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    // Every child needs a year group and class before the board, so shared events can be scoped.
    if (location.pathname !== "/welcome") {
      const children = await context.queryClient.ensureQueryData(childrenQuery);
      if (children.length === 0 || !children.every(childIsComplete)) {
        throw redirect({ to: "/welcome" });
      }
    }
    return { user: data.user };
  },
  component: Shell,
});

const nav = [
  { to: "/dashboard", label: "Today", icon: Home },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/board", label: "Board", icon: StickyNote },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/school", label: "School", icon: School },
  { to: "/children", label: "Children", icon: Users },
  { to: "/rules", label: "Rules", icon: SlidersHorizontal },
  { to: "/inbox", label: "Email", icon: Mail },
] as const;

function Shell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const adminStatus = useServerFn(getAdminStatus);
  const { data: admin } = useQuery({
    queryKey: ["admin-status"],
    queryFn: () => adminStatus(),
    staleTime: Infinity,
  });
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  if (pathname === "/welcome") {
    return (
      <main className="min-h-screen px-4 py-6 md:px-10 md:py-10">
        <Outlet />
        <div className="mx-auto max-w-lg">
          <Button variant="ghost" onClick={signOut} className="mt-4 text-muted-foreground">
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </main>
    );
  }
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b border-border bg-sidebar md:min-h-screen md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4 md:block md:py-6">
          <Link to="/dashboard" className="font-display text-2xl font-bold text-primary">
            SchoolHub
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={signOut}
            className="text-muted-foreground md:hidden"
            aria-label="Sign out"
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:px-3">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{
                className:
                  "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary",
              }}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </Link>
          ))}
          {admin?.isAdmin && (
            <Link
              to="/admin"
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{
                className:
                  "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary",
              }}
            >
              <Shield className="h-4 w-4" />
              Admin
            </Link>
          )}
          <Button
            variant="ghost"
            onClick={signOut}
            className="mt-6 hidden items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent md:flex"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </nav>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-10 md:py-10">
        <Outlet />
      </main>
    </div>
  );
}
