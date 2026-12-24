import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Home,
  ListChecks,
  LogOut,
  Menu,
  Shield,
  Mail,
  School,
  SlidersHorizontal,
  StickyNote,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
const adminLink = { to: "/admin", label: "Admin", icon: Shield } as const;

/** Phones show the pages used every day in a bottom bar, and the rest under More. */
const tabs = nav.slice(0, 4);
const more = nav.slice(4);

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
  const extra = admin?.isAdmin ? [adminLink] : [];
  const inMore = ![...tabs].some((t) => pathname.startsWith(t.to));
  return (
    <div className="min-h-screen md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh p-4 pr-0 md:block">
        <div className="flex h-full flex-col overflow-y-auto rounded-[28px] border border-sidebar-border bg-sidebar p-3">
          <Link to="/dashboard" className="px-4 pt-3 pb-5 text-xl font-bold tracking-tight">
            SchoolHub
          </Link>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {[...nav, ...extra].map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="flex h-11 shrink-0 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-colors"
                activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground" }}
                inactiveProps={{ className: "text-sidebar-foreground hover:bg-sidebar-accent" }}
              >
                <n.icon className="size-5" />
                {n.label}
              </Link>
            ))}
          </nav>
          <Button
            variant="ghost"
            onClick={signOut}
            className="mt-auto shrink-0 justify-start gap-3 px-4 text-muted-foreground"
          >
            <LogOut className="size-5" /> Sign out
          </Button>
        </div>
      </aside>
      <main className="relative min-w-0 px-4 pt-6 pb-32 md:px-10 md:py-10">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md gap-1 rounded-full bg-secondary p-1.5 shadow-lg md:hidden"
      >
        {tabs.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className={tabClass}
            activeProps={{ className: tabOn }}
            inactiveProps={{ className: tabOff }}
          >
            <n.icon className="size-5 shrink-0" />
            {n.label}
          </Link>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger className={`${tabClass} cursor-pointer ${inMore ? tabOn : tabOff}`}>
            <Menu className="size-5 shrink-0" />
            More
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={14} className="w-60 p-2">
            {[...more, ...extra].map((n) => (
              <DropdownMenuItem key={n.to} asChild className="h-12 cursor-pointer text-base">
                <Link to={n.to} activeProps={{ className: "bg-lilac" }}>
                  <n.icon /> {n.label}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={signOut} className="h-12 cursor-pointer text-base">
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}

const tabClass = "flex h-14 min-w-0 items-center justify-center rounded-full font-semibold";
const tabOn =
  "flex-none gap-2 bg-primary px-4 text-sm text-primary-foreground max-[359px]:px-3 max-[359px]:[&>svg]:hidden";
const tabOff = "flex-1 flex-col gap-0.5 bg-card text-[11px] max-[359px]:text-[10px]";
