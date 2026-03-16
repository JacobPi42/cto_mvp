import { useMemo, useState } from "react";

import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { login } from "../lib/auth";

export function LoginPage({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(
    () => username.trim().length > 0 && password.length > 0 && !isSubmitting,
    [username, password, isSubmitting],
  );

  async function submit() {
    if (!canSubmit) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await login(username.trim(), password);
      onLoggedIn();
    } catch (e) {
      setError(String(e));
    } finally {
      setIsSubmitting(false);
    }
  }

  const usernameId = "login-username";
  const passwordId = "login-password";

  return (
    <div className="flex h-screen items-center justify-center bg-slate-50 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
        </CardHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <CardContent className="space-y-3">
          <div className="space-y-2">
            <label className="text-sm text-slate-700" htmlFor={usernameId}>
              Username
            </label>
            <Input
              id={usernameId}
              value={username}
              placeholder="Enter your username"
              autoComplete="username"
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-slate-700" htmlFor={passwordId}>
              Password
            </label>
            <Input
              id={passwordId}
              type="password"
              value={password}
              placeholder="Enter your password"
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error ? <div className="text-sm text-red-600">{error}</div> : null}

          <Button
            type="submit"
            className="w-full"
            disabled={!canSubmit}
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
