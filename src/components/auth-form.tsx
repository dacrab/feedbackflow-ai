"use client";

import Link from "next/link";
import { Button, Input, Muted, PageHeader } from "@/components/ui/ui";
import { authClient } from "@/lib/auth-client";
import { useAction } from "@/lib/use-action";

/** Where a signed-in user lands. A full load rather than a router push: the
 *  server components above this page read the session cookie, and a soft
 *  navigation would keep the signed-out render it was sent. */
const AFTER_AUTH_PATH = "/dashboard";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const { run, pending } = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");
    const name = String(data.get("name") ?? "");

    run(async () => {
      const { error } = isSignup
        ? await authClient.signUp.email({
            email,
            password,
            name: name || (email.split("@")[0] ?? ""),
          })
        : await authClient.signIn.email({ email, password });
      if (error) throw new Error(error.message ?? "authentication failed");
      globalThis.location.assign(AFTER_AUTH_PATH);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={isSignup ? "new user" : "authentication"} title={mode} />

      <form onSubmit={submit} className="space-y-3">
        {isSignup && (
          <label htmlFor="auth-name" className="block space-y-1">
            <Muted className="text-xs">name (optional)</Muted>
            <Input id="auth-name" name="name" autoComplete="name" placeholder="your name" />
          </label>
        )}

        <label htmlFor="auth-email" className="block space-y-1">
          <Muted className="text-xs">email</Muted>
          <Input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>

        <label htmlFor="auth-password" className="block space-y-1">
          <Muted className="text-xs">password</Muted>
          <Input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
            minLength={isSignup ? 8 : undefined}
            placeholder={isSignup ? "at least 8 characters" : "your password"}
          />
        </label>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full justify-center"
          isLoading={pending}
          loadingText={isSignup ? "creating account" : "signing in"}
        >
          {isSignup ? "create account" : "sign in"}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        {isSignup ? "have an account? " : "no account? "}
        <Link href={isSignup ? "/login" : "/signup"} className="text-foreground hover:underline">
          {isSignup ? "login" : "signup"}
        </Link>
      </p>
    </div>
  );
}
