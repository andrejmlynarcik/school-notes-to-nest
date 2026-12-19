import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SchoolHub — your family's school updates" },
      {
        name: "description",
        content: "Your school calendar, notices and tasks in one private family hub.",
      },
      { property: "og:title", content: "SchoolHub — your family's school updates" },
      {
        property: "og:description",
        content: "Your school calendar, notices and tasks in one private family hub.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
