import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase";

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

  // Create Supabase client instance (memoized to prevent recreation on every render)
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);

  // Check if user is already authenticated on mount
  // Use getUser() instead of getSession() — getUser() verifies the JWT with the
  // Supabase Auth server, whereas getSession() reads unverified data from cookies.
  React.useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // User is already logged in, redirect to returnTo or dashboard
        window.location.href = returnTo || "/dashboard";
      }
    };
    checkUser();
  }, [supabase, returnTo]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) {
        // Map common error messages to user-friendly text
        if (error.message.includes("Invalid login credentials")) {
          setLoginError("Invalid email or password. Please try again.");
        } else if (error.message.includes("Email not confirmed")) {
          setLoginError("Please confirm your email before signing in. Check your inbox for the confirmation link.");
        } else {
          setLoginError(error.message);
        }
        return;
      }

      if (data.session) {
        // Successfully logged in, redirect to returnTo or dashboard
        window.location.href = returnTo || "/dashboard";
      }
    } catch (error) {
      setLoginError("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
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
      const { data, error } = await supabase.auth.signUp({
        email: signupEmail,
        password: signupPassword,
        options: {
          // Redirect to auth callback after email confirmation
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        // Map common error messages to user-friendly text
        if (error.message.includes("already registered")) {
          setSignupError("An account with this email already exists. Please sign in instead.");
        } else if (error.message.includes("password")) {
          setSignupError("Password is too weak. Please use a stronger password.");
        } else {
          setSignupError(error.message);
        }
        return;
      }

      if (data.user) {
        // Check if email confirmation is required
        if (data.user.identities?.length === 0) {
          // User already exists but hasn't confirmed their email
          setSignupError("An account with this email already exists. Please check your email for the confirmation link.");
        } else if (!data.session) {
          // Email confirmation required
          setSignupSuccess(true);
        } else {
          // No email confirmation required (auto-confirm enabled in Supabase)
          window.location.href = "/dashboard";
        }
      }
    } catch (error) {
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
          <CardDescription>
            Sign in to your account or create a new one
          </CardDescription>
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
                      We've sent a confirmation link to <strong>{signupEmail}</strong>.
                      Please click the link in the email to activate your account.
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
                    <p className="text-xs text-muted-foreground">
                      Must be at least 8 characters
                    </p>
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
