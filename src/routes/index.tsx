import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ListChecks, Mail, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SchoolNest — school emails, sorted for parents" },
      { name: "description", content: "Connect your Gmail and SchoolNest turns school emails into calendar events, board posts and tasks for each child." },
      { property: "og:title", content: "SchoolNest — school emails, sorted for parents" },
      { property: "og:description", content: "A family hub that reads school emails every day and keeps your calendar, board and to-dos up to date." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: Mail, title: "Reads your inbox daily", text: "Connect Gmail once. Every morning SchoolNest checks for new school mail." },
  { icon: CalendarDays, title: "Events on the calendar", text: "Trips, concerts and parent evenings land on the right day." },
  { icon: StickyNote, title: "Notices on the board", text: "Newsletters and announcements pinned, summarised in a line." },
  { icon: ListChecks, title: "Tasks you can tick off", text: "Permission slips, payments and things to bring, with due dates." },
];

function Index() {
  return (
    <div className="min-h-screen paper-grid">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl font-bold text-primary">SchoolNest</span>
        <Button asChild variant="outline"><Link to="/auth">Sign in</Link></Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-10">
        <div className="max-w-3xl">
          <p className="mb-4 inline-block -rotate-1 rounded bg-post px-3 py-1 text-sm font-semibold text-foreground">For busy parents</p>
          <h1 className="text-5xl font-bold leading-[1.05] text-primary md:text-7xl">
            School emails in. <span className="text-accent">A calm week</span> out.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            SchoolNest reads the school's emails with AI, following your rules, and turns them into calendar events, board posts and tasks — for every child.
          </p>
          <Button asChild size="lg" className="mt-8"><Link to="/auth">Create your family hub</Link></Button>
        </div>
        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => (
            <div key={f.title} className={`rounded-xl bg-card p-6 shadow-paper ${i % 2 ? "rotate-1" : "-rotate-1"}`}>
              <f.icon className="h-6 w-6 text-accent" />
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
