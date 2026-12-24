import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — SchoolHub" },
      { name: "description", content: "Choose a new password for your SchoolHub account." },
      { property: "og:title", content: "Reset password — SchoolHub" },
      { property: "og:description", content: "Choose a new password for your SchoolHub account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});
function Reset() {
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    if (recovery) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <div className="flex bg-muted min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-[36px] bg-card p-8">
        <h1 className="text-2xl font-bold">Reset your password</h1>
        {done ? (
          <>
            <p className="mt-4">Your password has been updated.</p>
            <Button className="mt-4" asChild>
              <Link to="/dashboard">Go to SchoolHub</Link>
            </Button>
          </>
        ) : ready ? (
          <form
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy(true);
              const { error } = await supabase.auth.updateUser({
                password: String(f.get("password")),
              });
              setBusy(false);
              if (error) setError(error.message);
              else setDone(true);
            }}
          >
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" name="password" type="password" minLength={6} required />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button disabled={busy} type="submit">
              Save password
            </Button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Open the password reset link from your email.{" "}
            <Link className="underline" to="/auth">
              Back to sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
