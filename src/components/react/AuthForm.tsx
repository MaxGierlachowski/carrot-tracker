import { CheckCircle2, MailCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError, errorMessage } from "@/lib/api-client";

interface AuthFormProps {
  /** An error passed in the URL, e.g. by a failed verification link. */
  errorMessage?: string;
  /** Where to go after signing in, e.g. an invitation to confirm. */
  returnTo?: string;
  /** The user just confirmed their address. */
  isVerified?: boolean;
}

type Mode = "signin" | "signup";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Notice({ tone, children }: { tone: "success" | "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "rounded-lg bg-expense-soft px-3.5 py-3 text-sm font-medium text-expense"
          : "flex items-start gap-2 rounded-lg bg-income-soft px-3.5 py-3 text-sm text-foreground"
      }
    >
      {tone === "success" && (
        <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-income" />
      )}
      <p>{children}</p>
    </div>
  );
}

/** Sign in or create an account. Accounts need a verified email before signing in. */
export default function AuthForm({ errorMessage: urlError, returnTo, isVerified }: AuthFormProps) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(urlError ?? null);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const reset = () => {
    setNotice(null);
    setFieldError(null);
  };

  const signIn = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    reset();
    setIsBusy(true);
    try {
      const { redirectTo } = await api.post<{ redirectTo?: string }>("/api/auth/login", {
        email,
        password,
        ...(returnTo ? { returnTo } : {}),
      });
      // A full navigation, so the server renders with the new session cookie.
      window.location.href = redirectTo ?? "/dashboard";
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_credentials") {
        setFieldError({
          field: "signin-password",
          message: "Email or password is wrong. Try again or create an account.",
        });
      } else {
        setNotice(errorMessage(err, "Signing in failed. Try again."));
      }
      setIsBusy(false);
    }
  };

  const signUp = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    reset();
    if (!emailPattern.test(email)) {
      return setFieldError({ field: "signup-email", message: "Enter a valid email address." });
    }
    if (password.length < 8) {
      return setFieldError({ field: "signup-password", message: "Use at least 8 characters." });
    }
    if (password !== repeat) {
      return setFieldError({ field: "signup-repeat", message: "The passwords do not match." });
    }
    setIsBusy(true);
    try {
      await api.post("/api/auth/signup", { email, password, passwordConfirm: repeat });
      // The answer is the same whether or not the address already had an account.
      setSentTo(email);
    } catch (err) {
      setNotice(errorMessage(err, "The account could not be created. Try again."));
    } finally {
      setIsBusy(false);
    }
  };

  const errorFor = (id: string) => (fieldError?.field === id ? fieldError.message : undefined);
  const inputProps = (id: string, hasHint = false) => ({
    id,
    "aria-invalid": errorFor(id) ? true : undefined,
    "aria-describedby": errorFor(id) || hasHint ? `${id}-hint` : undefined,
    disabled: isBusy,
    className: "lg:h-11 lg:text-base",
  });

  if (sentTo) {
    return (
      <section aria-labelledby="auth-title" className="flex flex-col gap-4">
        <span className="flex size-12 items-center justify-center rounded-xl bg-income-soft text-income">
          <MailCheck aria-hidden="true" className="size-[22px]" />
        </span>
        <h1 id="auth-title" className="text-3xl leading-[1.15] font-semibold tracking-[-0.02em]">
          Check your email
        </h1>
        <p className="text-sm text-muted-foreground">
          If an account can be created for <strong className="text-foreground">{sentTo}</strong>, a
          verification link is on its way. Open it, then sign in here.
        </p>
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => {
            setSentTo(null);
            setMode("signin");
            setPassword("");
            setRepeat("");
          }}
        >
          Back to sign in
        </Button>
      </section>
    );
  }

  return (
    <section aria-labelledby="auth-title" className="flex flex-col gap-4">
      <div>
        <h1 id="auth-title" className="text-3xl leading-[1.15] font-semibold tracking-[-0.02em]">
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signin"
            ? "Sign in to see your trackers."
            : "Track spending alone or together. It takes a minute."}
        </p>
      </div>

      {isVerified && !notice && (
        <Notice tone="success">Your email is confirmed. Sign in to start.</Notice>
      )}
      {notice && <Notice tone="error">{notice}</Notice>}

      <Tabs
        value={mode}
        onValueChange={(value) => {
          setMode(value as Mode);
          reset();
        }}
        className="gap-4"
      >
        <TabsList className="flex h-11 w-full lg:h-auto">
          <TabsTrigger value="signin">Sign in</TabsTrigger>
          <TabsTrigger value="signup">Create account</TabsTrigger>
        </TabsList>

        <TabsContent value="signin">
          <form onSubmit={signIn} noValidate className="flex flex-col gap-4">
            <Field id="signin-email" label="Email" error={errorFor("signin-email")}>
              <Input
                {...inputProps("signin-email")}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field id="signin-password" label="Password" error={errorFor("signin-password")}>
              <Input
                {...inputProps("signin-password")}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
              {isBusy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="signup">
          <form onSubmit={signUp} noValidate className="flex flex-col gap-4">
            <Field id="signup-email" label="Email" error={errorFor("signup-email")}>
              <Input
                {...inputProps("signup-email")}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field
              id="signup-password"
              label="Password"
              hint="At least 8 characters."
              error={errorFor("signup-password")}
            >
              <Input
                {...inputProps("signup-password", true)}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
            <Field id="signup-repeat" label="Repeat password" error={errorFor("signup-repeat")}>
              <Input
                {...inputProps("signup-repeat")}
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                required
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
              {isBusy ? "Creating account…" : "Create account"}
            </Button>
          </form>
        </TabsContent>
      </Tabs>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "signin"
          ? "New here? A verification link is sent after sign up."
          : "We send a verification link before your first sign in."}
      </p>
    </section>
  );
}
