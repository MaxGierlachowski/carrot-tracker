import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AuthFormProps {
  /** Error message from URL (e.g., from auth callback failures) */
  errorMessage?: string;
  /** URL to redirect to after successful login (e.g., invitation confirmation) */
  returnTo?: string;
}

export default function AuthForm({ errorMessage, returnTo }: AuthFormProps) {
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPassword, setLoginPassword] = React.useState("");
  const [signupEmail, setSignupEmail] = React.useState("");
  const [signupPassword, setSignupPassword] = React.useState("");
  const [signupPasswordRepeat, setSignupPasswordRepeat] = React.useState("");
  const [loginError, setLoginError] = React.useState(errorMessage || "");
  const [signupError, setSignupError] = React.useState("");
  const [signupSuccess, setSignupSuccess] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);

  const handleLogin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          ...(returnTo ? { returnTo } : {}),
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setLoginError(result.error ?? "Invalid email or password. Please try again.");
        return;
      }

      // A full navigation, so the server renders the dashboard with the
      // session cookie the login response just set.
      window.location.href = result.redirectTo ?? "/dashboard";
    } catch {
      setLoginError("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSignupError("");
    setSignupSuccess(false);

    // Client-side validation
    if (signupPassword !== signupPasswordRepeat) {
      setSignupError("Passwords do not match");
      return;
    }

    if (signupPassword.length < 8) {
      setSignupError("Password must be at least 8 characters");
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(signupEmail)) {
      setSignupError("Please enter a valid email address");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: signupEmail,
          password: signupPassword,
          passwordConfirm: signupPasswordRepeat,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setSignupError(result.error ?? "Could not create the account. Please try again.");
        return;
      }

      // The response is deliberately the same whether or not the address was
      // already taken, so this screen never reveals which.
      setSignupSuccess(true);
    } catch {
      setSignupError("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Spending Tracker</CardTitle>
          <CardDescription>Sign in to your account or create a new one</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="mt-6">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="you@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                    autoComplete="email"
                    disabled={isLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    disabled={isLoading}
                  />
                </div>
                {loginError && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                    {loginError}
                  </div>
                )}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="mt-6">
              {signupSuccess ? (
                <div className="space-y-4 text-center">
                  <div className="rounded-md bg-green-500/10 p-4">
                    <h3 className="font-semibold text-green-700 dark:text-green-400">
                      Check your email
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      We've sent a confirmation link to <strong>{signupEmail}</strong>. Please click
                      the link in the email to activate your account.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setSignupSuccess(false);
                      setSignupEmail("");
                      setSignupPassword("");
                      setSignupPasswordRepeat("");
                    }}
                  >
                    Back to Sign Up
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="you@example.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      required
                      autoComplete="email"
                      disabled={isLoading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password</Label>
                    <Input
                      id="signup-password"
                      type="password"
                      placeholder="••••••••"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                      minLength={8}
                      disabled={isLoading}
                    />
                    <p className="text-xs text-muted-foreground">Must be at least 8 characters</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password-repeat">Repeat Password</Label>
                    <Input
                      id="signup-password-repeat"
                      type="password"
                      placeholder="••••••••"
                      value={signupPasswordRepeat}
                      onChange={(e) => setSignupPasswordRepeat(e.target.value)}
                      required
                      autoComplete="new-password"
                      disabled={isLoading}
                    />
                  </div>
                  {signupError && (
                    <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                      {signupError}
                    </div>
                  )}
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading ? "Creating account..." : "Create Account"}
                  </Button>
                </form>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
