import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — SchoolHub" },
      { name: "description", content: "Sign in to your SchoolHub family hub." },
      { property: "og:title", content: "Sign in — SchoolHub" },
      { property: "og:description", content: "Sign in to your SchoolHub family hub." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (error) throw error;
        toast.success("Check your email for the password reset link.");
        return;
      }
      if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setSent(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    // Supabase sends the parent to Google and back to this page, which then opens the dashboard.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
    if (error) {
      toast.error(
        error.message.includes("provider is not enabled")
          ? "Google sign-in isn't turned on yet."
          : error.message,
      );
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 shadow-paper">
        <Link to="/" className="font-display text-2xl font-bold text-primary">
          SchoolHub
        </Link>
        <h1 className="mt-6 text-2xl font-semibold">
          {mode === "in"
            ? "Welcome to SchoolHub"
            : mode === "up"
              ? "Create your family hub"
              : "Reset your password"}
        </h1>
        {sent ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Check your email and click the link to confirm your account, then sign in.
          </p>
        ) : (
          <>
            {mode !== "forgot" && (
              <Button variant="outline" className="mt-6 w-full" onClick={google} disabled={busy}>
                Continue with Google
              </Button>
            )}
            {mode !== "forgot" && (
              <div className="my-4 text-center text-xs text-muted-foreground">or with email</div>
            )}
            <form onSubmit={submit} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required />
              </div>
              {mode !== "forgot" && (
                <div className="space-y-1">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" name="password" type="password" minLength={6} required />
                </div>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "in"
                    ? "Sign in"
                    : mode === "up"
                      ? "Create account"
                      : "Send reset link"}
              </Button>
            </form>
            <Button
              variant="link"
              className="mt-4 w-full text-center text-sm"
              onClick={() => setMode(mode === "in" ? "up" : "in")}
            >
              {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
            </Button>
            {mode === "in" && (
              <Button
                variant="link"
                className="w-full text-sm text-muted-foreground"
                onClick={() => setMode("forgot")}
              >
                Forgot password?
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
