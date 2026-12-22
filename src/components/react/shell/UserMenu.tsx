import { ChevronsUpDown, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLanguagePreference } from "@/hooks/useLanguagePreference";
import { languageOptions, type LanguagePreference, type Message, msg, t } from "@/lib/i18n";
import { getThemePreference, setThemePreference, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface ShellUser {
  email: string;
  name: string | null;
  isDemo?: boolean;
}

const themes: { value: ThemePreference; label: Message; icon: typeof Sun }[] = [
  { value: "light", label: msg("Light"), icon: Sun },
  { value: "dark", label: msg("Dark"), icon: Moon },
  { value: "system", label: msg("System"), icon: Monitor },
];

function useThemePreference() {
  const [theme, setTheme] = useState<ThemePreference>("system");
  useEffect(() => setTheme(getThemePreference()), []);
  const change = (next: ThemePreference) => {
    setTheme(next);
    setThemePreference(next);
  };
  return [theme, change] as const;
}

export function displayName(user: ShellUser): string {
  return user.name?.trim() || user.email.split("@")[0] || user.email;
}

const signOutLabel = (user: ShellUser) => (user.isDemo ? t("End demo") : t("Sign out"));

function UserAvatar({ user }: { user: ShellUser }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
    >
      {displayName(user).charAt(0).toUpperCase()}
    </span>
  );
}

/** Sign out is a POST, so CSRF origin checks apply and a prefetch cannot trigger it. */
function SignOutForm({ formRef }: { formRef: React.RefObject<HTMLFormElement | null> }) {
  return <form ref={formRef} action="/auth/signout" method="POST" className="hidden" />;
}

/** The sidebar's user row: a menu with the theme, the language and Sign out. */
export function UserMenu({ user }: { user: ShellUser }) {
  const [theme, setTheme] = useThemePreference();
  const [language, setLanguage] = useLanguagePreference();
  const signOut = useRef<HTMLFormElement>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <UserAvatar user={user} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{displayName(user)}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
            <span className="sr-only">{`, ${t("theme, language and sign out")}`}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-60">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t("Theme")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => setTheme(value as ThemePreference)}
          >
            {themes.map(({ value, label, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} className="min-h-9">
                <Icon />
                {t(label)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t("Language")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={language}
            onValueChange={(value) => setLanguage(value as LanguagePreference)}
          >
            {languageOptions.map(({ value, label }) => (
              <DropdownMenuRadioItem key={value} value={value} className="min-h-9">
                {t(label)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-9" onSelect={() => signOut.current?.requestSubmit()}>
            <LogOut />
            {signOutLabel(user)}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SignOutForm formRef={signOut} />
    </>
  );
}

/** The same choices laid out flat, for the mobile More sheet. */
export function UserPanel({ user, className }: { user: ShellUser; className?: string }) {
  const [theme, setTheme] = useThemePreference();
  const [language, setLanguage] = useLanguagePreference();
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-col gap-2">
        <span id="theme-label" className="text-sm font-medium">
          {t("Theme")}
        </span>
        <ToggleGroup
          type="single"
          aria-labelledby="theme-label"
          value={theme}
          onValueChange={(value) => value && setTheme(value as ThemePreference)}
          className="w-full"
        >
          {themes.map(({ value, label, icon: Icon }) => (
            <ToggleGroupItem key={value} value={value}>
              <Icon />
              {t(label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex flex-col gap-2">
        <span id="language-label" className="text-sm font-medium">
          {t("Language")}
        </span>
        <ToggleGroup
          type="single"
          aria-labelledby="language-label"
          value={language}
          onValueChange={(value) => value && setLanguage(value as LanguagePreference)}
          className="w-full"
        >
          {languageOptions.map(({ value, label }) => (
            <ToggleGroupItem key={value} value={value}>
              {t(label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex items-center gap-3">
        <UserAvatar user={user} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{displayName(user)}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </span>
        <form action="/auth/signout" method="POST">
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <LogOut className="size-4" />
            {signOutLabel(user)}
          </button>
        </form>
      </div>
    </div>
  );
}
