/**
 * The German texts, by their English source text. Grouped by the file that
 * uses a text first; one text has one translation wherever it is shown.
 */
export const de: Record<string, string> = {
  // src/middleware.ts
  Unauthorized: "Nicht angemeldet",
  // src/components/LegalPage.astro
  Legal: "Rechtliches",
  Privacy: "Datenschutz",
  Terms: "Nutzungsbedingungen",
  "last updated {date}": "zuletzt aktualisiert am {date}",
  Contact: "Kontakt",
  "Questions or requests about this instance and your data:":
    "Fragen oder Anliegen zu dieser Instanz und deinen Daten:",
  "Questions or requests about this instance and your data go to its operator.":
    "Fragen oder Anliegen zu dieser Instanz und deinen Daten richtest du an den Betreiber.",
  // src/lib/navigation.ts
  "Ask a question or report a problem": "Stelle eine Frage oder melde ein Problem",
  Support: "Support",
  // src/lib/support.ts
  "People answer here, usually within a day. We also email you.":
    "Hier antworten Menschen, meist innerhalb eines Tages. Du bekommst dann auch eine E-Mail.",
  "Hi! How can we help? Tell us what is missing or what bothers you, too.":
    "Hallo! Wobei können wir helfen? Erzähl uns gern auch, was dir fehlt oder dich stört.",
  // src/components/react/support/SupportChat.tsx
  "Chat with support": "Chat mit dem Support",
  Message: "Nachricht",
  "Write a message": "Nachricht schreiben",
  Send: "Senden",
  // src/server/services/support.ts
  "The support chat is not set up on this server.":
    "Der Support Chat ist auf diesem Server nicht eingerichtet.",
  "Support is not reachable right now. Please try again later.":
    "Der Support ist gerade nicht erreichbar. Bitte versuche es später noch einmal.",
  "Too many messages. Please wait a few minutes.":
    "Zu viele Nachrichten. Bitte warte ein paar Minuten.",
  "New reply from Carrot Tracker support": "Neue Antwort vom Carrot Tracker Support",
  "We answered your message. You can read the reply under Support in Carrot Tracker.":
    "Wir haben auf deine Nachricht geantwortet. Du findest die Antwort in Carrot Tracker unter Support.",
  "Open the support chat": "Support Chat öffnen",
  // app/src/app/(tabs)/more.tsx
  Help: "Hilfe",
  Trips: "Reisen",
  // src/hooks/useApi.ts
  "Could not load data": "Die Daten konnten nicht geladen werden",
  // src/hooks/useCategories.ts
  "Failed to fetch categories": "Die Kategorien konnten nicht geladen werden",
  // src/hooks/useCategoryActions.ts
  "Could not apply the category": "Die Kategorie konnte nicht übernommen werden",
  "Category set to {categoryLabel}": "Kategorie auf {categoryLabel} gesetzt",
  Undo: "Rückgängig",
  "Could not undo the change": "Die Änderung konnte nicht rückgängig gemacht werden",
  "Could not confirm the category": "Die Kategorie konnte nicht bestätigt werden",
  // src/layouts/AuthLayout.astro
  "Self-hosted, your data stays on your server":
    "Selbst gehostet, deine Daten bleiben auf deinem Server",
  "About Carrot Tracker": "Über Carrot Tracker",
  "Every euro in one place, shared with the people you live with.":
    "Jeder Euro an einem Ort, geteilt mit den Menschen, mit denen du lebst.",
  "Bank sync, CSV import, recurring payments, trips and AI categories. Built for two.":
    "Bank-Sync, CSV-Import, wiederkehrende Zahlungen, Reisen und KI-Kategorien. Gemacht für zwei.",
  // src/layouts/DashboardLayout.astro
  "Skip to content": "Zum Inhalt springen",
  // src/lib/api-client.ts
  "Could not reach the server. Check your connection.":
    "Der Server ist nicht erreichbar. Prüfe deine Verbindung.",
  "Request failed ({status})": "Anfrage fehlgeschlagen ({status})",
  "Something went wrong": "Etwas ist schiefgelaufen",
  // src/lib/bankNotes.ts
  "{name}: the bank only returned bookings from {start} on, not from {wanted}":
    "{name}: Die Bank hat nur Buchungen ab {start} geliefert, nicht ab {wanted}",
  "{count} booking(s) in another currency were skipped":
    "{count} Buchung(en) in einer anderen Währung wurden übersprungen",
  "Connection is {status}": "Die Verbindung ist nicht aktiv ({status})",
  "Enable Banking answered {status}": "Enable Banking hat mit {status} geantwortet",
  "The bank returned more than {count} pages of transactions since {date}. Choose a later start date.":
    "Die Bank hat mehr als {count} Seiten mit Buchungen seit {date} geliefert. Wähle ein späteres Startdatum.",
  // src/lib/bankSync.ts
  "The sync did not finish.": "Der Sync wurde nicht abgeschlossen.",
  "{created} new": "{created} neu",
  "{matched} matched to existing": "{matched} vorhandenen zugeordnet",
  "{count} account failed": "{count} Konto fehlgeschlagen",
  "{count} accounts failed": "{count} Konten fehlgeschlagen",
  "{name}: the bank only goes back to {date}": "{name}: Die Bank reicht nur bis {date} zurück",
  "Synced: {parts}": "Synchronisiert: {parts}",
  Austria: "Österreich",
  Germany: "Deutschland",
  Switzerland: "Schweiz",
  Italy: "Italien",
  Netherlands: "Niederlande",
  France: "Frankreich",
  Spain: "Spanien",
  // src/lib/budgetView.ts
  "{amount} of {total}": "{amount} von {total}",
  "{amount} over": "{amount} drüber",
  "{amount} left": "{amount} übrig",
  "{amount} over the {total} budget": "{amount} über dem Budget von {total}",
  "{amount} of {total} left, {count} day to go": "{amount} von {total} übrig, noch {count} Tag",
  "{amount} of {total} left, {count} days to go": "{amount} von {total} übrig, noch {count} Tage",
  "Only bookings you add": "Nur Buchungen, die du hinzufügst",
  "Category {names}, plus bookings you add": "Kategorie {names} und Buchungen, die du hinzufügst",
  "Categories {names}, plus bookings you add":
    "Kategorien {names} und Buchungen, die du hinzufügst",
  "of {amount}": "von {amount}",
  Bought: "Gekauft",
  "Not bought yet": "Noch nicht gekauft",
  "Revealed on {until}": "Wird am {until} verraten",
  "{status} · surprise until {until}": "{status} · Überraschung bis {until}",
  "Part of {title}?": "Gehört das zu {title}?",
  "If it counts: {result}": "Wenn es zählt: {result}",
  "Date range": "Zeitraum",
  "Every month": "Jeden Monat",
  "Every year": "Jedes Jahr",
  "Give the budget a name.": "Gib dem Budget einen Namen.",
  "Enter the budget as an amount, e.g. 500.": "Gib das Budget als Betrag ein, z. B. 500.",
  "Pick the first and the last day of the budget.":
    "Wähle den ersten und den letzten Tag des Budgets.",
  "The budget cannot end before it starts.": "Das Budget kann nicht enden, bevor es beginnt.",
  "Say who or what it is for.": "Gib an, für wen oder was es ist.",
  "Enter the planned amount, e.g. 80.": "Gib den geplanten Betrag ein, z. B. 80.",
  // src/lib/budgets.ts
  "No dates yet": "Noch kein Datum",
  "{from} to {to}": "{from} bis {to}",
  "{dates} · not started": "{dates} · noch nicht gestartet",
  "{dates} · ended": "{dates} · beendet",
  "{dates} · {count} day left": "{dates} · noch {count} Tag",
  "{dates} · {count} days left": "{dates} · noch {count} Tage",
  // src/lib/bulk.ts
  "{count} transaction": "{count} Buchung",
  "{count} transactions": "{count} Buchungen",
  "Deleted {transactions}": "{transactions} gelöscht",
  "Category set on {transactions}": "Kategorie für {transactions} gesetzt",
  "Moved {transactions}": "{transactions} verschoben",
  "Added {transactions} to the trip": "{transactions} zur Reise hinzugefügt",
  // src/lib/categories.ts
  "Food & Dining": "Essen & Trinken",
  Transportation: "Mobilität",
  Shopping: "Einkaufen",
  "Bills & Utilities": "Rechnungen",
  Entertainment: "Unterhaltung",
  "Health & Fitness": "Gesundheit & Fitness",
  Salary: "Gehalt",
  Freelance: "Freiberuflich",
  Investment: "Geldanlage",
  "Rental Income": "Mieteinnahmen",
  Business: "Geschäftlich",
  Gift: "Geschenk",
  Refund: "Erstattung",
  Other: "Sonstiges",
  // src/lib/categoryActions.ts
  "{count} similar booking found": "{count} ähnliche Buchung gefunden",
  "{count} similar bookings found": "{count} ähnliche Buchungen gefunden",
  "Same merchant, not yet confirmed. File them under {label} too?":
    "Gleicher Händler, noch nicht bestätigt. Auch unter {label} einordnen?",
  "Apply to {count} similar": "Auf {count} ähnliche anwenden",
  "{count} more filed under {label}": "{count} weitere unter {label} eingeordnet",
  "Category confirmed": "Kategorie bestätigt",
  "{count} categories confirmed": "{count} Kategorien bestätigt",
  "{count} booking filed under {category}": "{count} Buchung unter {category} eingeordnet",
  "{count} bookings filed under {category}": "{count} Buchungen unter {category} eingeordnet",
  "{count} booking": "{count} Buchung",
  "{count} bookings": "{count} Buchungen",
  "{percent}% kept over the last 30 days, {total} bookings categorized. {corrected} changed by you, the model learns from those.":
    "{percent} % in den letzten 30 Tagen übernommen, {total} Buchungen kategorisiert. {corrected} davon von dir geändert, daraus lernt das Modell.",
  "{updated} of {processed} bookings changed": "{updated} von {processed} Buchungen geändert",
  "{needsReview} need a check": "{needsReview} zu prüfen",
  "{skipped} skipped (set by you, or transfers)":
    "{skipped} übersprungen (von dir gesetzt oder Umbuchungen)",
  "AI categorization is off, so only rules and keywords decided.":
    "Die KI-Kategorisierung ist aus, daher haben nur Regeln und Stichwörter entschieden.",
  "No AI provider is set up, so only rules and keywords decided.":
    "Es ist kein KI-Anbieter eingerichtet, daher haben nur Regeln und Stichwörter entschieden.",
  "The AI was unreachable, so rules and keywords decided.":
    "Die KI war nicht erreichbar, daher haben Regeln und Stichwörter entschieden.",
  "The AI answered only some rows; keywords decided the rest.":
    "Die KI hat nur einen Teil beantwortet, beim Rest haben Stichwörter entschieden.",
  // src/lib/categoryDetail.ts
  "No account": "Kein Konto",
  "No description": "Keine Beschreibung",
  // src/lib/changeType.ts
  "Change to income?": "In Einnahme ändern?",
  "{description} becomes an income. Its category resets to Other, since categories belong to one direction.":
    "{description} wird zur Einnahme. Die Kategorie wird auf Sonstiges zurückgesetzt, weil Kategorien immer nur für Ausgaben oder Einnahmen gelten.",
  "Change to income": "In Einnahme ändern",
  "Changed to income": "In Einnahme geändert",
  "Change to expense?": "In Ausgabe ändern?",
  "{description} becomes an expense. Its category resets to Other, since categories belong to one direction.":
    "{description} wird zur Ausgabe. Die Kategorie wird auf Sonstiges zurückgesetzt, weil Kategorien immer nur für Ausgaben oder Einnahmen gelten.",
  "Change to expense": "In Ausgabe ändern",
  "Changed to expense": "In Ausgabe geändert",
  // src/lib/filters.ts
  "All time": "Gesamt",
  "This month": "Dieser Monat",
  "Last month": "Letzter Monat",
  "Last 3 months": "Letzte 3 Monate",
  "Last 6 months": "Letzte 6 Monate",
  "This year": "Dieses Jahr",
  // src/lib/navigation.ts
  Overview: "Übersicht",
  "Balance, spending and what is coming up": "Saldo, Ausgaben und was demnächst ansteht",
  Transactions: "Buchungen",
  "Every booking, searchable": "Alle Buchungen, durchsuchbar",
  Statistics: "Statistik",
  "Where the money goes": "Wohin das Geld geht",
  Recurring: "Wiederkehrend",
  "Subscriptions and regular payments": "Abos und regelmäßige Zahlungen",
  "What each journey cost": "Was jede Reise gekostet hat",
  Budgets: "Budgets",
  "Limits for a goal or a season, with a gift list":
    "Limits für ein Ziel oder eine Saison, mit Geschenkeliste",
  "Import CSV": "CSV importieren",
  "Add bookings from a bank statement": "Buchungen aus einem Kontoauszug hinzufügen",
  "Bank sync": "Bank-Sync",
  "Connected banks and accounts": "Verbundene Banken und Konten",
  General: "Allgemein",
  "Name of the tracker, switching and leaving": "Name des Trackers, wechseln und verlassen",
  Members: "Mitglieder",
  "Who has access, invitations": "Wer Zugriff hat, Einladungen",
  Accounts: "Konten",
  "Where bookings are kept": "Wo Buchungen geführt werden",
  "AI categorization": "KI-Kategorisierung",
  "Provider, model and learned rules": "Anbieter, Modell und gelernte Regeln",
  "Connect Claude (MCP)": "Claude verbinden (MCP)",
  "Tokens for the MCP connector": "Token für die MCP-Verbindung",
  "Admin and data": "Verwaltung und Daten",
  "Merchant logos, deleting data": "Händlerlogos, Daten löschen",
  // src/lib/relativeDay.ts
  today: "heute",
  yesterday: "gestern",
  "{days} days ago": "vor {days} Tagen",
  "on {date}": "am {date}",
  // src/lib/rowDisplay.ts
  "Unknown account": "Unbekanntes Konto",
  "A gift, revealed on {until}": "Ein Geschenk, wird am {until} verraten",
  "{name} · surprise until {until}": "{name} · Überraschung bis {until}",
  "No merchant found": "Kein Händler gefunden",
  // src/lib/signUp.ts
  "Enter a valid email address.": "Gib eine gültige E-Mail-Adresse ein.",
  "Use at least 8 characters.": "Verwende mindestens 8 Zeichen.",
  "The passwords do not match.": "Die Passwörter stimmen nicht überein.",
  "If an account can be created for {email}, a verification link is on its way. Open it, then sign in here.":
    "Falls für {email} ein Konto erstellt werden kann, ist ein Bestätigungslink unterwegs. Öffne ihn und melde dich dann hier an.",
  // src/lib/spendingBars.ts
  "{count} more": "{count} weitere",
  // src/lib/statementImport.ts
  "Date (required)": "Datum (Pflichtfeld)",
  "Description (required)": "Beschreibung (Pflichtfeld)",
  Amount: "Betrag",
  "One signed column. Or use debit and credit.":
    "Eine Spalte mit Vorzeichen. Oder nutze Soll und Haben.",
  "Debit (money out)": "Soll (Geld raus)",
  "Credit (money in)": "Haben (Geld rein)",
  "Payee or payer": "Empfänger oder Auftraggeber",
  "Preferred over the description.": "Hat Vorrang vor der Beschreibung.",
  "Debit/credit marker": "Soll/Haben-Kennzeichen",
  "S/H column for unsigned amounts.": "S/H-Spalte für Beträge ohne Vorzeichen.",
  // src/lib/statistics.ts
  "{count} month": "{count} Monat",
  "{count} months": "{count} Monate",
  "{count} day": "{count} Tag",
  "{count} days": "{count} Tage",
  // src/lib/surprise.ts
  Surprise: "Überraschung",
  // src/lib/transactionDisplay.ts
  "Today, {date}": "Heute, {date}",
  "Yesterday, {date}": "Gestern, {date}",
  Today: "Heute",
  Tomorrow: "Morgen",
  daily: "täglich",
  "every {interval} days": "alle {interval} Tage",
  weekly: "wöchentlich",
  "every {interval} weeks": "alle {interval} Wochen",
  monthly: "monatlich",
  "every {interval} months": "alle {interval} Monate",
  yearly: "jährlich",
  "every {interval} years": "alle {interval} Jahre",
  // src/lib/transactionDraft.ts
  "Enter an amount above zero, e.g. 42,90.": "Gib einen Betrag über null ein, z. B. 42,90.",
  "Add a description.": "Füge eine Beschreibung hinzu.",
  "Choose an account.": "Wähle ein Konto.",
  "Repeat every 1 to 52 periods.": "Der Abstand muss zwischen 1 und 52 liegen.",
  "The end cannot be before the start.": "Das Ende kann nicht vor dem Beginn liegen.",
  // src/lib/transferPair.ts
  "Out: {description}, {date}, from {account}": "Ausgang: {description}, {date}, von {account}",
  "unknown account": "unbekanntes Konto",
  "In: {description}, {date}, to {account}": "Eingang: {description}, {date}, auf {account}",
  "{amount} · match confidence {confidence}%": "{amount} · Sicherheit {confidence} %",
  "Auto-detected. Save it to keep it linked across refreshes.":
    "Automatisch erkannt. Speichere die Verknüpfung, damit sie dauerhaft bleibt.",
  // src/lib/trips.ts
  "{dates} · {count} day": "{dates} · {count} Tag",
  "{dates} · {count} days": "{dates} · {count} Tage",
  // src/pages/index.astro
  "Sign in": "Anmelden",
  "Sign in or create an account to track spending alone or together with the people you live with.":
    "Melde dich an oder erstelle ein Konto, um Ausgaben allein oder mit den Menschen zu verfolgen, mit denen du lebst.",
  // src/pages/privacy.astro
  "Privacy Policy": "Datenschutzerklärung",
  "What data Carrot Tracker stores, where it comes from, who it is shared with and how to delete it.":
    "Welche Daten Carrot Tracker speichert, woher sie kommen, mit wem sie geteilt werden und wie du sie löschst.",
  // src/pages/terms.astro
  "Terms of Use": "Nutzungsbedingungen",
  "The terms for using this private Carrot Tracker instance, including connected bank accounts.":
    "Die Bedingungen für die Nutzung dieser privaten Carrot Tracker Instanz, einschließlich verbundener Bankkonten.",
  // src/server/auth.ts
  "No tracker selected": "Kein Tracker ausgewählt",
  "Invalid tracker selection": "Ungültige Tracker-Auswahl",
  "You do not have access to this tracker": "Du hast keinen Zugriff auf diesen Tracker",
  "Only the tracker owner can do this": "Das kann nur der Besitzer des Trackers",
  // src/server/http.ts
  "Access denied": "Zugriff verweigert",
  "Not found": "Nicht gefunden",
  "Invalid JSON body": "Ungültiger JSON-Inhalt",
  "Invalid input": "Ungültige Eingabe",
  "That record already exists": "Dieser Eintrag existiert bereits",
  // src/server/loaders.ts
  "Transaction not found": "Buchung nicht gefunden",
  "Trip not found": "Reise nicht gefunden",
  "Budget not found": "Budget nicht gefunden",
  "Account not found": "Konto nicht gefunden",
  "Recurring series not found": "Serie nicht gefunden",
  // src/shared/schemas.ts
  "Invalid id": "Ungültige ID",
  "Not a real date": "Dieses Datum gibt es nicht",
  "Date must be YYYY-MM-DD": "Das Datum muss das Format JJJJ-MM-TT haben",
  "Amount is too large": "Der Betrag ist zu groß",
  "Amount must be greater than zero": "Der Betrag muss größer als null sein",
  "Amount can have at most 2 decimal places": "Der Betrag darf höchstens 2 Nachkommastellen haben",
  "Description is required": "Eine Beschreibung ist erforderlich",
  "Category is required": "Eine Kategorie ist erforderlich",
  "Enter a valid email address": "Gib eine gültige E-Mail-Adresse ein",
  "Password must be at least 8 characters": "Das Passwort muss mindestens 8 Zeichen haben",
  "Invalid redirect": "Ungültige Weiterleitung",
  "Password is required": "Ein Passwort ist erforderlich",
  "Passwords do not match": "Die Passwörter stimmen nicht überein",
  "Use an http or https URL": "Verwende eine http- oder https-URL",
  "Give the token a name": "Gib dem Token einen Namen",
  "Use a two-letter country code": "Verwende einen Ländercode aus zwei Buchstaben",
  "Pick an existing account or a new name, not both":
    "Wähle ein vorhandenes Konto oder einen neuen Namen, nicht beides",
  // src/components/forms/TransactionForm.tsx
  "Recurring expense added": "Wiederkehrende Ausgabe hinzugefügt",
  "Recurring income added": "Wiederkehrende Einnahme hinzugefügt",
  "Expense saved": "Ausgabe gespeichert",
  "Income saved": "Einnahme gespeichert",
  "Could not save the expense": "Die Ausgabe konnte nicht gespeichert werden",
  "Could not save the income": "Die Einnahme konnte nicht gespeichert werden",
  "Save expense": "Ausgabe speichern",
  "Save income": "Einnahme speichern",
  "Not saved yet": "Noch nicht gespeichert",
  Description: "Beschreibung",
  "Shown in lists and used to find the merchant.":
    "Erscheint in Listen und hilft, den Händler zu finden.",
  "e.g. REWE Markt": "z. B. REWE Markt",
  "e.g. Salary December": "z. B. Gehalt Dezember",
  Date: "Datum",
  Account: "Konto",
  Category: "Kategorie",
  "Leave empty to have one picked automatically after saving.":
    "Leer lassen, dann wird nach dem Speichern automatisch eine gewählt.",
  "Pick automatically": "Automatisch wählen",
  Cancel: "Abbrechen",
  "Save and add another": "Speichern und weitere hinzufügen",
  // src/components/react/AccountSwitcher.tsx
  "Account: {name}": "Konto: {name}",
  "All accounts": "Alle Konten",
  "Accounts unavailable": "Konten nicht verfügbar",
  // src/components/react/AccountsManager.tsx
  "Account created": "Konto erstellt",
  "Account saved": "Konto gespeichert",
  "Could not save the account": "Das Konto konnte nicht gespeichert werden",
  "Delete {name}?": "{name} löschen?",
  "Only an account without transactions can be deleted.":
    "Nur ein Konto ohne Buchungen kann gelöscht werden.",
  "Delete account": "Konto löschen",
  "Account deleted": "Konto gelöscht",
  "Could not delete the account": "Das Konto konnte nicht gelöscht werden",
  "Bank accounts in this tracker. The IBAN is used to match statement imports.":
    "Bankkonten in diesem Tracker. Über die IBAN werden importierte Kontoauszüge zugeordnet.",
  "New account": "Neues Konto",
  "Loading accounts": "Konten werden geladen",
  "No accounts yet": "Noch keine Konten",
  "Add one to book transactions into it.": "Füge eines hinzu, um Buchungen darauf zu erfassen.",
  "No IBAN": "Keine IBAN",
  "Edit {name}": "{name} bearbeiten",
  "Delete {name}": "{name} löschen",
  "Edit account": "Konto bearbeiten",
  "Track a bank account's transactions separately.":
    "Führe die Buchungen eines Bankkontos getrennt.",
  Name: "Name",
  "e.g. N26 Main": "z. B. N26 Hauptkonto",
  "IBAN (optional)": "IBAN (optional)",
  "Used to match bank statement imports.": "Damit werden importierte Kontoauszüge zugeordnet.",
  "DE00 0000 0000 0000 0000 00": "DE00 0000 0000 0000 0000 00",
  "Not saved": "Nicht gespeichert",
  "Create account": "Konto erstellen",
  "Save changes": "Änderungen speichern",
  // src/components/react/AccuracyTrendChart.tsx
  "Accuracy trend": "Verlauf der Trefferquote",
  "Share of AI categories you kept, per day.":
    "Anteil der KI-Kategorien, die du übernommen hast, pro Tag.",
  Period: "Zeitraum",
  "Last {p} days": "Letzte {p} Tage",
  "Loading accuracy": "Trefferquote wird geladen",
  "No AI categorizations yet": "Noch keine KI-Kategorisierungen",
  "The trend appears once the model has categorized bookings.":
    "Der Verlauf erscheint, sobald das Modell Buchungen kategorisiert hat.",
  Categorized: "Kategorisiert",
  "Changed by you": "Von dir geändert",
  Kept: "Übernommen",
  "Avg. confidence": "Ø Sicherheit",
  "Kept {percent}% over the last {days} days": "{percent} % in den letzten {days} Tagen übernommen",
  // src/components/react/AuthForm.tsx
  "Email or password is wrong. Try again or create an account.":
    "E-Mail oder Passwort ist falsch. Versuche es erneut oder erstelle ein Konto.",
  "Signing in failed. Try again.": "Die Anmeldung ist fehlgeschlagen. Versuche es erneut.",
  "The account could not be created. Try again.":
    "Das Konto konnte nicht erstellt werden. Versuche es erneut.",
  "Check your email": "Prüfe deine E-Mails",
  "Back to sign in": "Zurück zur Anmeldung",
  "Welcome back": "Willkommen zurück",
  "Create your account": "Konto erstellen",
  "Sign in to see your trackers.": "Melde dich an, um deine Tracker zu sehen.",
  "Track spending alone or together. It takes a minute.":
    "Verfolge Ausgaben allein oder gemeinsam. Es dauert nur eine Minute.",
  "Your email is confirmed. Sign in to start.":
    "Deine E-Mail-Adresse ist bestätigt. Melde dich an, um loszulegen.",
  Email: "E-Mail",
  "you@example.com": "du@example.com",
  Password: "Passwort",
  "Signing in…": "Anmeldung läuft…",
  "At least 8 characters.": "Mindestens 8 Zeichen.",
  "Repeat password": "Passwort wiederholen",
  "Creating account…": "Konto wird erstellt…",
  "New here? A verification link is sent after sign up.":
    "Neu hier? Nach der Registrierung bekommst du einen Bestätigungslink.",
  "We send a verification link before your first sign in.":
    "Vor der ersten Anmeldung schicken wir dir einen Bestätigungslink.",
  // src/components/react/BankStatementUpload.tsx
  "The file could not be read.": "Die Datei konnte nicht gelesen werden.",
  "The import failed. Nothing was lost; try again.":
    "Der Import ist fehlgeschlagen. Es ist nichts verloren, versuche es erneut.",
  "Upload file": "Datei hochladen",
  "{rowCount} rows": "{rowCount} Zeilen",
  "CSV, up to 5 MB": "CSV, bis 5 MB",
  "Map columns": "Spalten zuordnen",
  "Pick date, description and amount": "Datum, Beschreibung und Betrag wählen",
  "Mapped by hand": "Von Hand zugeordnet",
  "Detected automatically": "Automatisch erkannt",
  "Review and import": "Prüfen und importieren",
  "Into account {accountName}": "In das Konto {accountName}",
  "Into no account": "In kein Konto",
  "Not read": "Nicht gelesen",
  // src/components/react/CategorySwitcher.tsx
  "Failed to update category": "Die Kategorie konnte nicht geändert werden",
  "Failed to create category": "Die Kategorie konnte nicht erstellt werden",
  "Search categories...": "Kategorien suchen...",
  "Search categories": "Kategorien suchen",
  "No categories found": "Keine Kategorien gefunden",
  "Create “{search}”": "„{search}“ erstellen",
  Navigate: "Navigieren",
  Select: "Auswählen",
  Esc: "Esc",
  Close: "Schließen",
  // src/components/react/ClaudeConnectPanel.tsx
  "Could not copy. Select the text and copy it by hand.":
    "Kopieren nicht möglich. Markiere den Text und kopiere ihn von Hand.",
  "Copy {label}": "{label} kopieren",
  Copied: "Kopiert",
  Copy: "Kopieren",
  "The token could not be created.": "Das Token konnte nicht erstellt werden.",
  "Revoke “{name}”?": "„{name}“ widerrufen?",
  "Claude clients using it ({prefix}…) stop working right away.":
    "Claude-Clients mit diesem Token ({prefix}…) funktionieren dann sofort nicht mehr.",
  Revoke: "Widerrufen",
  "Token revoked": "Token widerrufen",
  "Let Claude read and add bookings in {trackerName}. Each token acts as you and can be revoked any time.":
    "Lass Claude Buchungen in {trackerName} lesen und hinzufügen. Jedes Token handelt in deinem Namen und kann jederzeit widerrufen werden.",
  "New token": "Neues Token",
  "Token created. Copy it now, it is shown only once.":
    "Token erstellt. Kopiere es jetzt, es wird nur einmal angezeigt.",
  Token: "Token",
  "claude.ai or Claude Desktop: custom connector URL":
    "claude.ai oder Claude Desktop: URL für den eigenen Connector",
  "The connector URL contains the token: treat the whole URL like a password.":
    "Die Connector-URL enthält das Token: Behandle die ganze URL wie ein Passwort.",
  "Loading tokens": "Token werden geladen",
  "No tokens yet": "Noch keine Token",
  "Create one to connect Claude Desktop, claude.ai or Claude Code.":
    "Erstelle eines, um Claude Desktop, claude.ai oder Claude Code zu verbinden.",
  "Other tracker": "Anderer Tracker",
  "Created {date} · {detail}": "Erstellt am {date} · {detail}",
  "last used {date}": "zuletzt genutzt am {date}",
  "never used": "nie genutzt",
  "Revoke {name}": "{name} widerrufen",
  "The token works in {trackerName}. Name it after the client that uses it.":
    "Das Token funktioniert in {trackerName}. Benenne es nach dem Client, der es nutzt.",
  "Creating…": "Wird erstellt…",
  "Create token": "Token erstellen",
  // src/components/react/DeleteRecurringDialog.tsx
  "Delete recurring expense": "Wiederkehrende Ausgabe löschen",
  "Delete recurring income": "Wiederkehrende Einnahme löschen",
  "This booking belongs to a series. What should be deleted?":
    "Diese Buchung gehört zu einer Serie. Was soll gelöscht werden?",
  Delete: "Löschen",
  "Only this booking": "Nur diese Buchung",
  "The series goes on.": "Die Serie läuft weiter.",
  "This and all later bookings": "Diese und alle späteren Buchungen",
  "The series ends before this booking.": "Die Serie endet vor dieser Buchung.",
  "Every booking of the series": "Alle Buchungen der Serie",
  "The series and all its bookings are removed.":
    "Die Serie und alle ihre Buchungen werden entfernt.",
  // src/components/react/InvitationNotifications.tsx
  "Invitations, {count} new": "Einladungen, {count} neu",
  Invitations: "Einladungen",
  "Invitation declined": "Einladung abgelehnt",
  "Could not accept the invitation": "Die Einladung konnte nicht angenommen werden",
  "Could not decline the invitation": "Die Einladung konnte nicht abgelehnt werden",
  "You are invited to a tracker.": "Du bist zu einem Tracker eingeladen.",
  "You are invited to {count} trackers.": "Du bist zu {count} Trackern eingeladen.",
  "No invitations": "Keine Einladungen",
  "When someone shares a tracker with you, it shows up here.":
    "Wenn jemand einen Tracker mit dir teilt, erscheint er hier.",
  "Expires {date}": "Läuft am {date} ab",
  Decline: "Ablehnen",
  Accept: "Annehmen",
  // src/components/react/MerchantBackfillPanel.tsx
  "The backfill stopped.": "Der Abgleich wurde abgebrochen.",
  "Merchant backfill": "Händlerabgleich",
  "Match merchants and logos for older bookings that were imported before merchant detection.":
    "Ordne Händler und Logos älteren Buchungen zu, die vor der Händlererkennung importiert wurden.",
  "Bookings with a merchant": "Buchungen mit Händler",
  "{done} of {total}": "{done} von {total}",
  "bookings have a merchant": "Buchungen haben einen Händler",
  "Running…": "Läuft…",
  "Run backfill": "Abgleich starten",
  "Run again": "Erneut starten",
  "Every booking has its merchant.": "Jede Buchung hat ihren Händler.",
  "Last run": "Letzter Lauf",
  "{processed} bookings checked, {updated} linked to a merchant.":
    "{processed} Buchungen geprüft, {updated} einem Händler zugeordnet.",
  Merchants: "Händler",
  "Bookings with a brand": "Buchungen mit Marke",
  "Bookings with a logo": "Buchungen mit Logo",
  "Asked the AI": "KI gefragt",
  "New merchants": "Neue Händler",
  "Logos fetched": "Geladene Logos",
  Failed: "Fehlgeschlagen",
  // src/components/react/MerchantIcon.tsx
  "{name} merchant icon": "Händlersymbol von {name}",
  "{name} logo": "Logo von {name}",
  // src/components/react/RecurringConversionModal.tsx
  "Could not look for similar bookings": "Die Suche nach ähnlichen Buchungen ist fehlgeschlagen",
  "Give the series a name.": "Gib der Serie einen Namen.",
  "Choose a start date.": "Wähle ein Startdatum.",
  "Could not create the recurring series": "Die Serie konnte nicht erstellt werden",
  "Make recurring": "In Serie umwandeln",
  "Create a series from this booking and link the earlier ones.":
    "Erstelle aus dieser Buchung eine Serie und verknüpfe die früheren.",
  "Create series": "Serie erstellen",
  "Series name": "Name der Serie",
  Repeats: "Wiederholt sich",
  Starts: "Beginnt",
  "Ends (optional)": "Endet (optional)",
  // src/components/react/TrackerSwitcher.tsx
  "You own this tracker": "Dieser Tracker gehört dir",
  "Shared with you": "Mit dir geteilt",
  "Could not switch tracker": "Der Tracker konnte nicht gewechselt werden",
  "Could not create the tracker": "Der Tracker konnte nicht erstellt werden",
  Trackers: "Tracker",
  Current: "Aktuell",
  "New tracker": "Neuer Tracker",
  "Tracker settings": "Tracker-Einstellungen",
  "Invite members": "Mitglieder einladen",
  "A tracker keeps its own accounts, categories and transactions. You can invite others to it later.":
    "Ein Tracker hat eigene Konten, Kategorien und Buchungen. Andere kannst du später einladen.",
  "e.g. Household": "z. B. Haushalt",
  "Not created": "Nicht erstellt",
  "Create tracker": "Tracker erstellen",
  "Trackers unavailable. Retry": "Tracker nicht verfügbar. Erneut versuchen",
  ", switch tracker": ", Tracker wechseln",
  "Switch tracker": "Tracker wechseln",
  "Pick the tracker to work in.": "Wähle den Tracker, in dem du arbeiten möchtest.",
  // src/components/react/TransferDetailDialog.tsx
  "Transfer: {route}": "Umbuchung: {route}",
  "Consolidated transfer of {amount}": "Zusammengefasste Umbuchung über {amount}",
  Expense: "Ausgaben",
  "From: {account}": "Von: {account}",
  Income: "Einnahmen",
  "To: {account}": "An: {account}",
  "Match confidence: {confidence}%": "Sicherheit der Zuordnung: {confidence} %",
  "Unlink transactions": "Verknüpfung aufheben",
  "Auto-detected transfer. Save it to keep it linked across refreshes.":
    "Automatisch erkannte Umbuchung. Speichere die Verknüpfung, damit sie dauerhaft bleibt.",
  // src/components/settings/GeneralSection.astro
  Tracker: "Tracker",
  "The tracker you are working in right now.": "Der Tracker, in dem du gerade arbeitest.",
  "Your role": "Deine Rolle",
  Owner: "Besitzer",
  Member: "Mitglied",
  "As the owner you invite members, connect banks, set up AI categorization and manage the data of this tracker. Renaming and deleting a tracker are not available yet.":
    "Als Besitzer lädst du Mitglieder ein, verbindest Banken, richtest die KI-Kategorisierung ein und verwaltest die Daten dieses Trackers. Umbenennen und Löschen eines Trackers sind noch nicht möglich.",
  "As a member you can see, add and edit every booking in this tracker. The owner manages members, AI and data.":
    "Als Mitglied kannst du jede Buchung in diesem Tracker sehen, hinzufügen und bearbeiten. Mitglieder, KI und Daten verwaltet der Besitzer.",
  // src/components/settings/SettingsNav.astro
  Settings: "Einstellungen",
  // src/components/settings/SettingsPage.astro
  "Manage your tracker settings, members, accounts and integrations.":
    "Verwalte Einstellungen, Mitglieder, Konten und Verbindungen deines Trackers.",
  "you are the owner": "du bist der Besitzer",
  "you are a member": "du bist Mitglied",
  "Only the owner of {name} can change this section.":
    "Nur der Besitzer von {name} kann diesen Bereich ändern.",
  // src/components/ui/confirm-dialog.tsx
  Confirm: "Bestätigen",
  "Working...": "Einen Moment...",
  // src/lib/i18n/index.ts
  System: "System",
  English: "English",
  Deutsch: "Deutsch",
  // src/lib/parsers/csvParser.ts
  "The file is empty.": "Die Datei ist leer.",
  "Could not auto-detect column mapping. Please map columns manually.":
    "Die Spalten konnten nicht automatisch erkannt werden. Bitte ordne sie von Hand zu.",
  "Missing date": "Datum fehlt",
  "Invalid date format: {value}": "Ungültiges Datumsformat: {value}",
  "Missing description": "Beschreibung fehlt",
  "Invalid or missing amount": "Betrag fehlt oder ist ungültig",
  // src/lib/recurring/draft.ts
  "Enter an amount greater than zero.": "Gib einen Betrag größer als null ein.",
  "Choose a category.": "Wähle eine Kategorie.",
  "The end date cannot be before the start date.":
    "Das Enddatum kann nicht vor dem Startdatum liegen.",
  "The day must be between 1 and 31.": "Der Tag muss zwischen 1 und 31 liegen.",
  "Days early or late must be a whole number from 0 to 15.":
    "Tage zu früh oder zu spät müssen eine ganze Zahl von 0 bis 15 sein.",
  "The amount difference must be zero or more.":
    "Die Abweichung beim Betrag muss null oder größer sein.",
  // src/lib/recurring/summary.ts
  Daily: "Täglich",
  Weekly: "Wöchentlich",
  Monthly: "Monatlich",
  Yearly: "Jährlich",
  Quarterly: "Vierteljährlich",
  "Every {n} days": "Alle {n} Tage",
  "Every {n} weeks": "Alle {n} Wochen",
  "Every {n} months": "Alle {n} Monate",
  "Every {n} years": "Alle {n} Jahre",
  // src/pages/api/categories.ts
  "That category already exists": "Diese Kategorie existiert bereits",
  // src/pages/auth/verify.astro
  "Email confirmed": "E-Mail-Adresse bestätigt",
  "Link expired": "Link abgelaufen",
  "Confirm the email address of your Carrot Tracker account.":
    "Bestätige die E-Mail-Adresse deines Carrot Tracker Kontos.",
  "Your account is ready. Sign in to set up your first tracker.":
    "Dein Konto ist bereit. Melde dich an, um deinen ersten Tracker einzurichten.",
  "This link does not work": "Dieser Link funktioniert nicht",
  "The verification link is invalid or has expired. Sign up again with the same address and a fresh link is sent.":
    "Der Bestätigungslink ist ungültig oder abgelaufen. Registriere dich erneut mit derselben Adresse, dann bekommst du einen neuen Link.",
  // src/pages/dashboard/add-expense.astro
  "Add Expense": "Ausgabe hinzufügen",
  "Add a new one-time or recurring expense to Carrot Tracker.":
    "Füge in Carrot Tracker eine einmalige oder wiederkehrende Ausgabe hinzu.",
  // src/pages/dashboard/add-income.astro
  "Add Income": "Einnahme hinzufügen",
  "Add a new one-time or recurring income to Carrot Tracker.":
    "Füge in Carrot Tracker eine einmalige oder wiederkehrende Einnahme hinzu.",
  // src/pages/dashboard/budgets.astro
  "Set a spending limit for a goal or a season and see how much is left after every purchase.":
    "Setze ein Limit für ein Ziel oder eine Saison und sieh nach jedem Einkauf, wie viel noch übrig ist.",
  // src/pages/dashboard/recurring.astro
  "Manage your recurring expenses and income series. View linked transactions and update series details.":
    "Verwalte wiederkehrende Ausgaben und Einnahmen. Sieh verknüpfte Buchungen an und bearbeite die Serien.",
  // src/pages/dashboard/statistics.astro
  "View your spending patterns over time with detailed statistics and charts.":
    "Sieh mit Statistiken und Diagrammen, wie sich deine Ausgaben entwickeln.",
  "Fixed costs come from series, flexible costs are one-time bookings.":
    "Fixkosten stammen aus Serien, flexible Kosten sind einmalige Buchungen.",
  // src/pages/dashboard/tracker.astro
  "Track and manage your personal finances with ease. Monitor your spending and income, categorize transactions, and upload bank statements for automatic expense matching.":
    "Behalte deine Finanzen einfach im Blick. Verfolge Ausgaben und Einnahmen, ordne Buchungen Kategorien zu und lade Kontoauszüge hoch, die automatisch abgeglichen werden.",
  // src/pages/dashboard/transactions.astro
  "View and manage all your transactions. Convert similar transactions to recurring series for better expense tracking.":
    "Sieh und verwalte alle deine Buchungen. Wandle ähnliche Buchungen in wiederkehrende Serien um.",
  // src/pages/dashboard/trips.astro
  "Create and manage your trips. Track expenses and income for each trip with visualizations and spending insights.":
    "Erstelle und verwalte deine Reisen. Verfolge Ausgaben und Einnahmen jeder Reise mit Diagrammen und Auswertungen.",
  // src/pages/dashboard/upload-statement.astro
  "Import Bank Statement": "Kontoauszug importieren",
  "Upload a bank statement CSV to match and discover expenses automatically.":
    "Lade einen Kontoauszug als CSV hoch, um Ausgaben automatisch abzugleichen und zu finden.",
  "Import bank statement": "Kontoauszug importieren",
  "CSV from N26, Erste or any bank, up to 5 MB. Duplicates are detected for you.":
    "CSV von N26, Erste oder jeder anderen Bank, bis 5 MB. Duplikate werden für dich erkannt.",
  // src/pages/invitations/confirm.astro
  "My Tracker": "Mein Tracker",
  "Join tracker": "Tracker beitreten",
  "Confirm a Carrot Tracker invitation.": "Bestätige eine Einladung zu Carrot Tracker.",
  "Join {name}?": "{name} beitreten?",
  "You were invited to share the tracker {name}. You will see and edit its bookings together with its members.":
    "Du wurdest eingeladen, den Tracker {name} zu teilen. Du siehst und bearbeitest seine Buchungen gemeinsam mit den anderen Mitgliedern.",
  "Accept invitation": "Einladung annehmen",
  "Not now": "Nicht jetzt",
  // src/pages/invitations/result.astro
  "You joined the tracker": "Du bist dem Tracker beigetreten",
  "You have successfully joined the tracker. You can now start tracking expenses together.":
    "Du bist dem Tracker beigetreten. Ab jetzt könnt ihr Ausgaben gemeinsam verfolgen.",
  "Open the tracker": "Tracker öffnen",
  "Already a member": "Bereits Mitglied",
  "You are already a member of this tracker. No changes were made.":
    "Du bist bereits Mitglied dieses Trackers. Es wurde nichts geändert.",
  "Go to the dashboard": "Zur Übersicht",
  "Invitation expired": "Einladung abgelaufen",
  "This invitation has expired. Please ask the tracker owner to send a new invitation.":
    "Diese Einladung ist abgelaufen. Bitte den Besitzer des Trackers um eine neue Einladung.",
  "Wrong email address": "Falsche E-Mail-Adresse",
  "This invitation was sent to a different email address. Please sign in with the correct email or ask the tracker owner to invite your current email address.":
    "Diese Einladung ging an eine andere E-Mail-Adresse. Melde dich mit der richtigen Adresse an oder bitte den Besitzer des Trackers, deine aktuelle Adresse einzuladen.",
  "Sign out": "Abmelden",
  "We couldn't process your invitation. Please try again or ask the tracker owner for a new invitation.":
    "Deine Einladung konnte nicht verarbeitet werden. Versuche es erneut oder bitte den Besitzer des Trackers um eine neue Einladung.",
  "Try again": "Erneut versuchen",
  "The result of a Carrot Tracker invitation.": "Das Ergebnis einer Einladung zu Carrot Tracker.",
  // src/server/services/email.ts
  "Tracker Invitation": "Einladung zum Tracker",
  "You've been invited!": "Du wurdest eingeladen!",
  "Hi there,": "Hallo,",
  "{inviter} ({email}) has invited you to join the tracker {tracker} on Carrot Tracker.":
    "{inviter} ({email}) hat dich eingeladen, dem Tracker {tracker} auf Carrot Tracker beizutreten.",
  "Click the button below to accept the invitation and start collaborating:":
    "Klicke auf den Button, um die Einladung anzunehmen und gemeinsam loszulegen:",
  "Or copy and paste this link into your browser:": "Oder kopiere diesen Link in deinen Browser:",
  "Expires on {date}": "Läuft am {date} ab",
  "This invitation will expire in 7 days. Don't miss out!":
    "Diese Einladung läuft in 7 Tagen ab. Verpasse sie nicht!",
  "If you didn't expect this invitation, you can safely ignore this email.":
    "Falls du diese Einladung nicht erwartet hast, kannst du diese E-Mail einfach ignorieren.",
  "Personal finance made simple": "Persönliche Finanzen, ganz einfach",
  "You've been invited to join {tracker} on Carrot Tracker":
    "Du wurdest eingeladen, {tracker} auf Carrot Tracker beizutreten",
  // src/server/services/invitations.ts
  "Too many invitations sent for this tracker. Try again later.":
    "Für diesen Tracker wurden zu viele Einladungen verschickt. Versuche es später erneut.",
  "That invitation was sent to a different address": "Diese Einladung ging an eine andere Adresse",
  "That invitation has expired": "Diese Einladung ist abgelaufen",
  "That invitation has already been answered": "Diese Einladung wurde bereits beantwortet",
  // src/server/services/recurring.ts
  "Income cannot join a series of expenses":
    "Eine Einnahme kann keiner Ausgabenserie hinzugefügt werden",
  "An expense cannot join a series of income":
    "Eine Ausgabe kann keiner Einnahmenserie hinzugefügt werden",
  "{name} already has a booking on {date}": "{name} hat am {date} bereits eine Buchung",
  "Pick two different series": "Wähle zwei verschiedene Serien",
  "Only series of the same direction merge":
    "Ausgaben- und Einnahmenserien lassen sich nicht zusammenführen",
  "Some bookings could not be moved; nothing was deleted":
    "Einige Buchungen konnten nicht verschoben werden, es wurde nichts gelöscht",
  // src/components/forms/fields/AccountSelect.tsx
  "Loading…": "Lädt…",
  "Choose an account": "Konto wählen",
  // src/components/forms/fields/CategoryChips.tsx
  "More categories": "Weitere Kategorien",
  "More…": "Mehr…",
  // src/components/forms/fields/CategorySelect.tsx
  "Choose a category": "Kategorie wählen",
  // src/components/forms/fields/RecurrenceFields.tsx
  days: "Tage",
  "1 means every day; 2 every other one.": "1 heißt jeden Tag, 2 jeden zweiten.",
  weeks: "Wochen",
  "1 means every week; 2 every other one.": "1 heißt jede Woche, 2 jede zweite.",
  months: "Monate",
  "1 means every month; 2 every other one.": "1 heißt jeden Monat, 2 jeden zweiten.",
  years: "Jahre",
  "1 means every year; 2 every other one.": "1 heißt jedes Jahr, 2 jedes zweite.",
  "Creates a recurring series and books future dates automatically.":
    "Erstellt eine Serie und bucht künftige Termine automatisch.",
  Frequency: "Häufigkeit",
  "Repeat every": "Wiederholen alle",
  "Leave empty for no end date.": "Leer lassen, wenn es kein Enddatum gibt.",
  // src/components/react/budgets/BudgetBookings.tsx
  "Counted bookings": "Gezählte Buchungen",
  "Newest first. Money you got back is taken off.":
    "Neueste zuerst. Geld, das du zurückbekommen hast, wird abgezogen.",
  "Add bookings": "Buchungen hinzufügen",
  "Nothing counted yet. Bookings in the chosen categories appear here on their own. Others can be added, and so can money you got back, like friends paying their share.":
    "Noch nichts gezählt. Buchungen in den gewählten Kategorien erscheinen hier von selbst. Andere kannst du hinzufügen, auch Geld, das du zurückbekommen hast, etwa wenn Freunde ihren Anteil zahlen.",
  "Money back": "Geld zurück",
  "Count only part of {description}": "Nur einen Teil von {description} zählen",
  "Take {description} out of this budget": "{description} aus diesem Budget nehmen",
  // src/components/react/budgets/BudgetCheckCard.tsx
  "Could not update the budget": "Das Budget konnte nicht geändert werden",
  "Budget check": "Budget-Check",
  "New bookings and what they mean for your budgets":
    "Neue Buchungen und was sie für deine Budgets bedeuten",
  "If it counts": "Wenn es zählt",
  "Not this time": "Diesmal nicht",
  "Count it": "Zählen",
  "Counted in {budget}": "In {budget} gezählt",
  "Got it": "Verstanden",
  // src/components/react/budgets/BudgetDetail.tsx
  "Loading budget": "Budget wird geladen",
  "All budgets": "Alle Budgets",
  "Take {description} out of the budget?": "{description} aus dem Budget nehmen?",
  "The booking itself is kept. It no longer counts here, even if its category matches.":
    "Die Buchung selbst bleibt erhalten. Sie zählt hier nicht mehr, auch wenn ihre Kategorie passt.",
  "Take out": "Herausnehmen",
  "Taken out of the budget": "Aus dem Budget genommen",
  "Could not take that out of the budget": "Das konnte nicht aus dem Budget genommen werden",
  "Edit budget": "Budget bearbeiten",
  "Add to budget": "Zum Budget hinzufügen",
  "{amount} per day": "{amount} pro Tag",
  Totals: "Summen",
  Budget: "Budget",
  Spent: "Ausgegeben",
  "Still planned": "Noch geplant",
  "{count} item not bought yet": "{count} Eintrag noch nicht gekauft",
  "{count} items not bought yet": "{count} Einträge noch nicht gekauft",
  "No items yet": "Noch keine Einträge",
  "Free after plan": "Frei nach Plan",
  "Over, once the plan is bought": "Drüber, sobald alles gekauft ist",
  "Left minus still planned": "Übrig minus noch geplant",
  "Taken off what was spent": "Von den Ausgaben abgezogen",
  Over: "Drüber",
  Left: "Übrig",
  // src/components/react/budgets/BudgetFormDialog.tsx
  "Budget saved": "Budget gespeichert",
  "{title} created": "{title} erstellt",
  "Could not save the budget": "Das Budget konnte nicht gespeichert werden",
  "Delete {title}?": "{title} löschen?",
  "Its bookings are kept; the budget and its list are removed for everyone.":
    "Die Buchungen bleiben erhalten. Das Budget und seine Liste werden für alle entfernt.",
  "Delete budget": "Budget löschen",
  "{title} deleted": "{title} gelöscht",
  "Could not delete the budget": "Das Budget konnte nicht gelöscht werden",
  "New budget": "Neues Budget",
  "A limit for a goal or a season. Everyone in this tracker sees it.":
    "Ein Limit für ein Ziel oder eine Saison. Alle in diesem Tracker sehen es.",
  "Create budget": "Budget erstellen",
  "Check the budget": "Prüfe das Budget",
  Icon: "Symbol",
  "e.g. Christmas gifts 2027": "z. B. Weihnachtsgeschenke 2027",
  From: "Von",
  To: "Bis",
  "What counts": "Was zählt",
  Categories: "Kategorien",
  "Every expense in these categories and dates counts automatically. You can add other bookings by hand.":
    "Jede Ausgabe in diesen Kategorien und diesem Zeitraum zählt automatisch. Andere Buchungen kannst du von Hand hinzufügen.",
  "Suggest matching bookings": "Passende Buchungen vorschlagen",
  "When a booking from a shop already in the budget comes in, we ask instead of guessing.":
    "Kommt eine Buchung von einem Händler, der schon im Budget ist, fragen wir nach, statt zu raten.",
  "Item list": "Liste",
  "Plan what you want to buy with an amount each, like gifts per person.":
    "Plane, was du kaufen möchtest, jeweils mit einem Betrag, etwa Geschenke pro Person.",
  Reminders: "Erinnerungen",
  "After every booking": "Nach jeder Buchung",
  'For example "88 € of 500 € left, 14 days to go"':
    "Zum Beispiel „88 € von 500 € übrig, noch 14 Tage“",
  "Warn at": "Warnen ab",
  "Turns amber from this share": "Ab diesem Anteil wird es gelb",
  // src/components/react/budgets/BudgetItemDialog.tsx
  "Item saved": "Eintrag gespeichert",
  "{title} added": "{title} hinzugefügt",
  "Could not save the item": "Der Eintrag konnte nicht gespeichert werden",
  "{title} removed from the list": "{title} von der Liste entfernt",
  "Could not remove the item": "Der Eintrag konnte nicht entfernt werden",
  "Edit item": "Eintrag bearbeiten",
  "Add to the list": "Zur Liste hinzufügen",
  "Plan an amount, then link the booking once it is bought.":
    "Plane einen Betrag und verknüpfe die Buchung, sobald es gekauft ist.",
  Remove: "Entfernen",
  Save: "Speichern",
  "Add item": "Eintrag hinzufügen",
  "Check the item": "Prüfe den Eintrag",
  For: "Für",
  "e.g. Mum": "z. B. Mama",
  Planned: "Geplant",
  "Idea (optional)": "Idee (optional)",
  "e.g. Cookbook and apron": "z. B. Kochbuch und Schürze",
  "Paid with": "Bezahlt mit",
  "No counted booking is free to link yet. Add the booking to the budget first.":
    "Noch keine gezählte Buchung ist frei. Füge die Buchung zuerst zum Budget hinzu.",
  // src/components/react/budgets/BudgetMeter.tsx
  "Budget used": "Budget verbraucht",
  // src/components/react/budgets/BudgetsContent.tsx
  "Set a limit for a goal or a season and see how much is left before you buy.":
    "Setze ein Limit für ein Ziel oder eine Saison und sieh vor dem Kauf, wie viel noch übrig ist.",
  "Loading budgets": "Budgets werden geladen",
  "No budgets yet": "Noch keine Budgets",
  "Set a limit, for example 500 € for Christmas gifts, and see what is left after every purchase.":
    "Setze ein Limit, zum Beispiel 500 € für Weihnachtsgeschenke, und sieh nach jedem Einkauf, was übrig ist.",
  "Show budgets": "Budgets anzeigen",
  "All {count}": "Alle {count}",
  "Active {count}": "Aktiv {count}",
  "Past {count}": "Vergangen {count}",
  "The line shows where you would be today if the budget were spent evenly. Amber from 80 %, red once it is used up.":
    "Die Linie zeigt, wo du heute wärst, wenn das Budget gleichmäßig ausgegeben würde. Gelb ab 80 %, rot, sobald es aufgebraucht ist.",
  // src/components/react/budgets/CountPartDialog.tsx
  "The whole booking counts": "Die ganze Buchung zählt",
  "Only part of it counts now": "Jetzt zählt nur ein Teil davon",
  "Could not change what counts": "Der gezählte Betrag konnte nicht geändert werden",
  "Enter an amount above zero, e.g. 100.": "Gib einen Betrag über null ein, z. B. 100.",
  "It can be at most the booking, {amount}.": "Höchstens der Betrag der Buchung, {amount}.",
  "Count only part of it": "Nur einen Teil zählen",
  "{description}, {amount}. For example your share when you paid for the whole group.":
    "{description}, {amount}. Zum Beispiel dein Anteil, wenn du für alle bezahlt hast.",
  "Count all of it": "Alles zählen",
  "Counts for {title}": "Zählt für {title}",
  // src/components/react/budgets/ItemList.tsx
  Items: "Einträge",
  "Planned {amount} · bought {bought} of {count}":
    "{amount} geplant · {bought} von {count} gekauft",
  "Plan what you want to buy": "Plane, was du kaufen möchtest",
  "Add who or what you are buying for, with a planned amount. Tick items off by linking the booking that paid for them.":
    "Füge hinzu, für wen oder was du einkaufst, mit einem geplanten Betrag. Hake Einträge ab, indem du die Buchung verknüpfst, mit der du bezahlt hast.",
  "Not on the list": "Nicht auf der Liste",
  "Other counted bookings": "Andere gezählte Buchungen",
  // src/components/react/budgets/NewBudgetCard.tsx
  "Plan a new budget": "Neues Budget planen",
  "For example Christmas, a renovation or a monthly limit":
    "Zum Beispiel Weihnachten, eine Renovierung oder ein monatliches Limit",
  // src/components/react/budgets/budgetReminders.ts
  "Counted in the budget": "Im Budget gezählt",
  "Could not add it to the budget": "Die Buchung konnte nicht zum Budget hinzugefügt werden",
  // src/components/react/import/DoneStep.tsx
  "{created} added": "{created} hinzugefügt",
  "{merged} merged into existing bookings": "{merged} mit vorhandenen Buchungen zusammengeführt",
  "{skipped} already in the account, skipped": "{skipped} schon im Konto, übersprungen",
  "Import finished": "Import abgeschlossen",
  "Import another file": "Weitere Datei importieren",
  "View transactions": "Buchungen ansehen",
  // src/components/react/import/ImportStepper.tsx
  "Import steps": "Schritte des Imports",
  "(done)": "(erledigt)",
  // src/components/react/import/MappingStep.tsx
  "The columns of this file could not be detected. Tell us which one is which.":
    "Die Spalten dieser Datei konnten nicht erkannt werden. Sag uns, welche welche ist.",
  "{count} row was rejected": "{count} Zeile wurde abgelehnt",
  "{count} rows were rejected": "{count} Zeilen wurden abgelehnt",
  "Row {row}": "Zeile {row}",
  "Not in this file": "Nicht in dieser Datei",
  "Preview of the first three rows": "Vorschau der ersten drei Zeilen",
  "Pick a date, a description and an amount (or debit and credit).":
    "Wähle ein Datum, eine Beschreibung und einen Betrag (oder Soll und Haben).",
  Back: "Zurück",
  "Reading…": "Wird gelesen…",
  Continue: "Weiter",
  // src/components/react/import/ResultBadge.tsx
  New: "Neu",
  "Series {description}, {percent}%": "Serie {description}, {percent} %",
  "Updates booking of {date}": "Aktualisiert Buchung vom {date}",
  "Duplicate, skipped": "Duplikat, übersprungen",
  // src/components/react/import/ReviewCategory.tsx
  Selected: "Ausgewählt",
  Check: "Prüfen",
  // src/components/react/import/ReviewStep.tsx
  All: "Alle",
  "Matches existing": "Passt zu vorhandener",
  "Series matches": "Passt zu Serie",
  "Duplicates, skipped": "Duplikate, übersprungen",
  "AI categorization is unavailable right now.":
    "Die KI-Kategorisierung ist gerade nicht verfügbar.",
  "AI categorized only some rows.": "Die KI hat nur einen Teil der Zeilen kategorisiert.",
  "The others got a category from your rules and keywords. Rows marked “check” are worth a look.":
    "Die anderen haben eine Kategorie aus deinen Regeln und Stichwörtern bekommen. Zeilen mit „Prüfen“ solltest du dir ansehen.",
  "{count} row could not be read and will be left out":
    "{count} Zeile konnte nicht gelesen werden und wird ausgelassen",
  "{count} rows could not be read and will be left out":
    "{count} Zeilen konnten nicht gelesen werden und werden ausgelassen",
  "Rows to import": "Zeilen für den Import",
  "Show rows": "Zeilen anzeigen",
  "Nothing here": "Hier ist nichts",
  "No row of this file falls in this group.": "Keine Zeile dieser Datei fällt in diese Gruppe.",
  "{chosen} of {count} row selected.": "{chosen} von {count} Zeile ausgewählt.",
  "{chosen} of {count} rows selected.": "{chosen} von {count} Zeilen ausgewählt.",
  "{new} new, {match} update existing bookings, {series} join a series.":
    "{new} neu, {match} aktualisieren vorhandene Buchungen, {series} kommen in eine Serie.",
  "Importing…": "Wird importiert…",
  "Import {count} row": "{count} Zeile importieren",
  "Import {count} rows": "{count} Zeilen importieren",
  // src/components/react/import/ReviewTable.tsx
  "Already imported by bank sync": "Schon vom Bank-Sync importiert",
  "Already imported": "Schon importiert",
  "was {amount}": "war {amount}",
  "Import {description} on {date}": "{description} vom {date} importieren",
  "Statement rows to import": "Zeilen des Kontoauszugs für den Import",
  "Select all rows shown": "Alle angezeigten Zeilen auswählen",
  Result: "Ergebnis",
  // src/components/react/import/UploadStep.tsx
  "That is not a CSV file. Export the statement as CSV.":
    "Das ist keine CSV-Datei. Exportiere den Kontoauszug als CSV.",
  "The file is larger than 5 MB.": "Die Datei ist größer als 5 MB.",
  "Choose the account the bookings belong to, then add the CSV export.":
    "Wähle das Konto, zu dem die Buchungen gehören, und füge dann den CSV-Export hinzu.",
  "Import into account": "In Konto importieren",
  "Loading accounts…": "Konten werden geladen…",
  "Reading your statement…": "Dein Kontoauszug wird gelesen…",
  "Drop a CSV file here": "CSV-Datei hier ablegen",
  "N26, Erste, George, Sparkasse and most other banks. Up to 5 MB.":
    "N26, Erste, George, Sparkasse und die meisten anderen Banken. Bis 5 MB.",
  "Choose file": "Datei auswählen",
  // src/components/react/overview/ComingUpCard.tsx
  "Coming up": "Demnächst",
  "Recurring bookings in the next {days} days":
    "Wiederkehrende Buchungen in den nächsten {days} Tagen",
  "All series": "Alle Serien",
  "Loading upcoming payments": "Anstehende Zahlungen werden geladen",
  "Nothing due in the next {days} days.": "In den nächsten {days} Tagen ist nichts fällig.",
  "{count} recurring payment found in your history":
    "{count} wiederkehrende Zahlung in deinem Verlauf gefunden",
  "{count} recurring payments found in your history":
    "{count} wiederkehrende Zahlungen in deinem Verlauf gefunden",
  Review: "Ansehen",
  // src/components/react/overview/KpiRow.tsx
  "Income minus spending in {period}": "Einnahmen minus Ausgaben, {period}",
  "Income minus spending across all time": "Einnahmen minus Ausgaben im gesamten Zeitraum",
  "vs. {amount} in {period}": "ggü. {amount}, {period}",
  Summary: "Zusammenfassung",
  Balance: "Saldo",
  "{percent}% less": "{percent} % weniger",
  "{percent}% more": "{percent} % mehr",
  "{percent}% less than {period}": "{percent} % weniger als {period}",
  "{percent}% more than {period}": "{percent} % mehr als {period}",
  Transferred: "Umgebucht",
  "Between your own accounts, not counted": "Zwischen deinen eigenen Konten, nicht mitgezählt",
  "Own accounts, not counted": "Eigene Konten, nicht mitgezählt",
  // src/components/react/overview/RecentTransactions.tsx
  "Search transactions": "Buchungen suchen",
  "View all {total} transactions": "Alle {total} Buchungen ansehen",
  "Recent transactions": "Letzte Buchungen",
  // src/components/react/overview/SpendingCard.tsx
  "Where the money went": "Wohin das Geld ging",
  "Top categories this period": "Top-Kategorien in diesem Zeitraum",
  "Open statistics": "Statistik öffnen",
  "No spending in this period.": "Keine Ausgaben in diesem Zeitraum.",
  // src/components/react/overview/SuggestionsDialog.tsx
  "{description} is now a series": "{description} ist jetzt eine Serie",
  "That did not work": "Das hat nicht geklappt",
  "Recurring payments found": "Wiederkehrende Zahlungen gefunden",
  "These came back regularly. Add one as a series to see it coming and to group its bookings.":
    "Diese Zahlungen kamen regelmäßig. Füge eine als Serie hinzu, um sie kommen zu sehen und ihre Buchungen zu bündeln.",
  "next {date}": "nächste {date}",
  Dismiss: "Verwerfen",
  "Add series": "Serie hinzufügen",
  // src/components/react/recurring/ConversionCandidates.tsx
  "Search failed": "Suche fehlgeschlagen",
  "Earlier bookings of the same payment": "Frühere Buchungen derselben Zahlung",
  "Select none": "Keine auswählen",
  "Select all": "Alle auswählen",
  "Looking for similar bookings…": "Ähnliche Buchungen werden gesucht…",
  "None found. Only this booking starts the series, or search for more below.":
    "Keine gefunden. Nur diese Buchung startet die Serie, oder suche unten nach weiteren.",
  "Search more bookings": "Weitere Buchungen suchen",
  "Search more bookings by name": "Weitere Buchungen nach Namen suchen",
  Search: "Suchen",
  "Search results": "Suchergebnisse",
  "No other bookings match.": "Keine weiteren Buchungen gefunden.",
  "Add {description} from {date}": "{description} vom {date} hinzufügen",
  // src/components/react/recurring/EndSeriesDialog.tsx
  "{description} ends today": "{description} endet heute",
  "{description} deleted, its bookings are kept": "{description} gelöscht, die Buchungen bleiben",
  "Could not change the series": "Die Serie konnte nicht geändert werden",
  "End it today": "Heute beenden",
  "No new bookings from tomorrow. It stays in the list under Ended.":
    "Ab morgen keine neuen Buchungen. Sie bleibt in der Liste unter Beendet.",
  "Delete the series": "Serie löschen",
  "The bookings it already created are kept as single bookings.":
    "Die bereits erstellten Buchungen bleiben als einzelne Buchungen erhalten.",
  "End or delete {description}?": "{description} beenden oder löschen?",
  "Delete series": "Serie löschen",
  "End series": "Serie beenden",
  "What to do": "Was soll passieren?",
  // src/components/react/recurring/MatchingFields.tsx
  "Keep the date": "Datum beibehalten",
  "Move to the Friday before": "Auf den Freitag davor legen",
  "Move to the Monday after": "Auf den Montag danach legen",
  "Matching bank bookings": "Abgleich mit Bankbuchungen",
  "Weekends, late payments and price changes":
    "Wochenenden, verspätete Zahlungen und Preisänderungen",
  "When the date falls on a weekend": "Wenn das Datum auf ein Wochenende fällt",
  "Days early or late": "Tage zu früh oder zu spät",
  "Empty: up to 5 days.": "Leer: bis zu 5 Tage.",
  Automatic: "Automatisch",
  "Amount may differ by (€)": "Betrag darf abweichen um (€)",
  "Empty: learned from past bookings.": "Leer: aus früheren Buchungen gelernt.",
  // src/components/react/recurring/RecurringContent.tsx
  "Subscriptions, rent and salary. Future bookings are created automatically.":
    "Abos, Miete und Gehalt. Künftige Buchungen werden automatisch erstellt.",
  "New series": "Neue Serie",
  "Loading series": "Serien werden geladen",
  "No series match": "Keine passende Serie",
  "No recurring series yet": "Noch keine Serien",
  "Try another search or filter.": "Versuche eine andere Suche oder einen anderen Filter.",
  "Add rent, subscriptions or salary once and every booking follows on its own.":
    "Trage Miete, Abos oder Gehalt einmal ein, dann folgt jede Buchung von selbst.",
  Series: "Serien",
  Expenses: "Ausgaben",
  "Merge {description} into…": "{description} zusammenführen mit…",
  "Its bookings move to the series you pick and it is removed. A payment both series counted stays once, and bookings under its name are recognised from now on.":
    "Die Buchungen ziehen in die gewählte Serie um, und diese hier wird entfernt. Eine Zahlung, die beide Serien gezählt haben, bleibt einmal erhalten. Buchungen unter diesem Namen werden ab jetzt erkannt.",
  Merge: "Zusammenführen",
  "the series": "der Serie",
  "Merged into {target}: {count} booking moved":
    "Mit {target} zusammengeführt: {count} Buchung verschoben",
  "Merged into {target}: {count} bookings moved":
    "Mit {target} zusammengeführt: {count} Buchungen verschoben",
  "{count} duplicate removed": "{count} Duplikat entfernt",
  "{count} duplicates removed": "{count} Duplikate entfernt",
  // src/components/react/recurring/RecurringKpis.tsx
  "Fixed costs per month": "Fixkosten pro Monat",
  "{count} active expense series": "{count} aktive Ausgabenserien",
  "Recurring income per month": "Regelmäßige Einnahmen pro Monat",
  "No income series yet": "Noch keine Einnahmenserien",
  "Next 14 days": "Nächste 14 Tage",
  "{count} payment due": "{count} Zahlung fällig",
  "{count} payments due": "{count} Zahlungen fällig",
  "{count} income expected": "{count} Einnahme erwartet",
  "{count} incomes expected": "{count} Einnahmen erwartet",
  // src/components/react/recurring/ScheduleFields.tsx
  "On day (optional)": "Am Tag (optional)",
  "Empty: the start date's day. 31 means the month's last day.":
    "Leer: der Tag des Startdatums. 31 heißt der letzte Tag des Monats.",
  "e.g. {example}": "z. B. {example}",
  // src/components/react/recurring/SeriesFormDialog.tsx
  "Series saved": "Serie gespeichert",
  "Could not save the series": "Die Serie konnte nicht gespeichert werden",
  "Edit series": "Serie bearbeiten",
  "Changes also apply to the bookings this series already created.":
    "Änderungen gelten auch für die Buchungen, die diese Serie schon erstellt hat.",
  "Bookings are created from this series on their due dates.":
    "Aus dieser Serie werden an den Fälligkeitstagen Buchungen erstellt.",
  "Check the series": "Prüfe die Serie",
  Type: "Art",
  "e.g. Netflix or Rent": "z. B. Netflix oder Miete",
  "Amount (€)": "Betrag (€)",
  // src/components/react/recurring/SeriesGroup.tsx
  "{amount} / month": "{amount} / Monat",
  // src/components/react/recurring/SeriesOccurrences.tsx
  "Loading bookings…": "Buchungen werden geladen…",
  "No bookings yet.": "Noch keine Buchungen.",
  "Bookings of {description}": "Buchungen von {description}",
  "· price change from here": "· Preisänderung ab hier",
  "Show fewer": "Weniger anzeigen",
  "Show all {count}": "Alle {count} anzeigen",
  "End or delete series": "Serie beenden oder löschen",
  // src/components/react/recurring/SeriesPickerDialog.tsx
  "The change did not go through": "Die Änderung wurde nicht übernommen",
  "Choose a series": "Serie wählen",
  "No other series of this kind yet.": "Noch keine andere Serie dieser Art.",
  // src/components/react/recurring/SeriesRow.tsx
  "Ended {date}": "Beendet am {date}",
  "Ends {date}": "Endet am {date}",
  "Since {date}, no end": "Seit {date}, ohne Ende",
  "Next {date}": "Nächste: {date}",
  "No more": "Keine weiteren",
  "Collapse {description}": "{description} einklappen",
  "Actions for {description}": "Aktionen für {description}",
  "Merge into another series": "Mit anderer Serie zusammenführen",
  // src/components/react/recurring/SeriesToolbar.tsx
  "Search series": "Serien suchen",
  "Search by name, e.g. Netflix": "Nach Namen suchen, z. B. Netflix",
  "Show series": "Serien anzeigen",
  Active: "Aktiv",
  Ended: "Beendet",
  // src/components/react/recurring/SuggestionItem.tsx
  "{name} is now a series": "{name} ist jetzt eine Serie",
  "We won't suggest {description} again": "{description} wird nicht mehr vorgeschlagen",
  "That did not work. Try again.": "Das hat nicht geklappt. Versuche es erneut.",
  "{count} booking since {date}": "{count} Buchung seit {date}",
  "{count} bookings since {date}": "{count} Buchungen seit {date}",
  "Add as series": "Als Serie hinzufügen",
  "Edit first": "Erst bearbeiten",
  "Not recurring": "Nicht wiederkehrend",
  // src/components/react/recurring/SuggestionsBanner.tsx
  "We found {count} recurring payment": "Wir haben {count} wiederkehrende Zahlung gefunden",
  "We found {count} recurring payments": "Wir haben {count} wiederkehrende Zahlungen gefunden",
  "{name} repeats regularly. Turn it into a series to plan ahead.":
    "{name} wiederholt sich regelmäßig. Mach daraus eine Serie, um vorauszuplanen.",
  "{names} repeat regularly. Turn them into a series to plan ahead.":
    "{names} wiederholen sich regelmäßig. Mach daraus Serien, um vorauszuplanen.",
  // src/components/react/recurring/SuggestionsDialog.tsx
  "Recurring payments we found": "Gefundene wiederkehrende Zahlungen",
  "Found in your bookings. Nothing changes until you add one.":
    "In deinen Buchungen gefunden. Es ändert sich nichts, bis du eine hinzufügst.",
  Done: "Fertig",
  "All done. New patterns show up here as bookings come in.":
    "Alles erledigt. Neue Muster erscheinen hier, sobald weitere Buchungen dazukommen.",
  // src/components/react/recurring/UpcomingPayments.tsx
  "Expected in the next 30 days. They count once booked.":
    "Erwartet in den nächsten 30 Tagen. Sie zählen erst, wenn sie gebucht sind.",
  "Nothing due in the next 30 days": "In den nächsten 30 Tagen ist nichts fällig",
  // src/components/react/settings/DangerZone.tsx
  "{bookings} bookings and {series} series deleted from {trackerName}":
    "{bookings} Buchungen und {series} Serien aus {trackerName} gelöscht",
  "Nothing was deleted.": "Es wurde nichts gelöscht.",
  "Danger zone": "Gefahrenbereich",
  "These actions cannot be undone. You will be asked to type the tracker name.":
    "Diese Aktionen lassen sich nicht rückgängig machen. Du musst zur Bestätigung den Namen des Trackers eingeben.",
  "Delete all transactions": "Alle Buchungen löschen",
  "Removes {count} bookings and all recurring series in {trackerName}. Accounts and categories stay.":
    "Entfernt {count} Buchungen und alle Serien in {trackerName}. Konten und Kategorien bleiben.",
  "Removes every booking and all recurring series in {trackerName}. Accounts and categories stay.":
    "Entfernt alle Buchungen und alle Serien in {trackerName}. Konten und Kategorien bleiben.",
  "Delete transactions…": "Buchungen löschen…",
  "Leave tracker": "Tracker verlassen",
  "The owner cannot leave. Remove the other members first, or keep the tracker.":
    "Der Besitzer kann den Tracker nicht verlassen. Entferne zuerst die anderen Mitglieder oder behalte den Tracker.",
  "Leave {trackerName}": "{trackerName} verlassen",
  "Delete all transactions?": "Alle Buchungen löschen?",
  "Every booking and recurring series in {trackerName} is deleted for every member. This cannot be undone.":
    "Alle Buchungen und Serien in {trackerName} werden für alle Mitglieder gelöscht. Das lässt sich nicht rückgängig machen.",
  "Type “{trackerName}” to confirm": "Gib zur Bestätigung „{trackerName}“ ein",
  "Deleting…": "Wird gelöscht…",
  "Delete transactions": "Buchungen löschen",
  // src/components/react/settings/InviteCard.tsx
  "Enter an email address.": "Gib eine E-Mail-Adresse ein.",
  "The invitation could not be sent.": "Die Einladung konnte nicht gesendet werden.",
  "Invite someone": "Jemanden einladen",
  "They get an email and can accept from the bell in the sidebar.":
    "Die Person bekommt eine E-Mail und kann über die Glocke in der Seitenleiste annehmen.",
  "Email address": "E-Mail-Adresse",
  "Invitation sent to {sentTo}.": "Einladung an {sentTo} gesendet.",
  "name@example.com": "name@example.com",
  "Sending…": "Wird gesendet…",
  "Send invite": "Einladung senden",
  // src/components/react/settings/LeaveTrackerCard.tsx
  "Leave {trackerName}?": "{trackerName} verlassen?",
  "You lose access to its transactions. The owner can invite you again.":
    "Du verlierst den Zugriff auf die Buchungen. Der Besitzer kann dich wieder einladen.",
  "You could not leave this tracker.": "Du konntest diesen Tracker nicht verlassen.",
  "Stop sharing {trackerName}. Your own bookings in it stay with the tracker.":
    "{trackerName} nicht mehr teilen. Deine eigenen Buchungen bleiben im Tracker.",
  "Leaving…": "Wird verlassen…",
  // src/components/react/settings/MemberRows.tsx
  you: "du",
  "joined {date}": "dabei seit {date}",
  "Remove {name}": "{name} entfernen",
  "Expired {date}, resend to renew it": "Am {date} abgelaufen, zum Erneuern noch einmal senden",
  "Invited {date}, not accepted yet": "Am {date} eingeladen, noch nicht angenommen",
  "Invited, not accepted yet": "Eingeladen, noch nicht angenommen",
  Expired: "Abgelaufen",
  Pending: "Ausstehend",
  "Resend invitation to {email}": "Einladung an {email} noch einmal senden",
  Resend: "Erneut senden",
  "Revoke invitation to {email}": "Einladung an {email} zurückziehen",
  // src/components/react/settings/MembersSettings.tsx
  "Remove {name}?": "{name} entfernen?",
  "They lose access to {trackerName}. Their transactions stay.":
    "Die Person verliert den Zugriff auf {trackerName}. Ihre Buchungen bleiben.",
  "Remove member": "Mitglied entfernen",
  "{name} was removed": "{name} wurde entfernt",
  "The member could not be removed.": "Das Mitglied konnte nicht entfernt werden.",
  "Invitation sent again to {email}": "Einladung noch einmal an {email} gesendet",
  "Revoke this invitation?": "Diese Einladung zurückziehen?",
  "The link sent to {email} stops working.":
    "Der an {email} gesendete Link funktioniert dann nicht mehr.",
  "The invitation could not be revoked.": "Die Einladung konnte nicht zurückgezogen werden.",
  "{count} person can see and edit this tracker":
    "{count} Person kann diesen Tracker sehen und bearbeiten",
  "{count} people can see and edit this tracker":
    "{count} Personen können diesen Tracker sehen und bearbeiten",
  "Who can see this tracker": "Wer diesen Tracker sehen kann",
  "Loading members": "Mitglieder werden geladen",
  // src/components/react/shared/Amount.tsx
  Transfer: "Umbuchung",
  // src/components/react/shared/CategoryChip.tsx
  "Category: {name}. Change category": "Kategorie: {name}. Kategorie ändern",
  "Add category": "Kategorie hinzufügen",
  Merchant: "Händler",
  // src/components/react/shared/ConfidenceChip.tsx
  "AI {percent}%": "KI {percent} %",
  "AI {percent}%, check": "KI {percent} %, prüfen",
  // src/components/react/shared/FilterBar.tsx
  "Previous period": "Vorheriger Zeitraum",
  "Period:": "Zeitraum:",
  "Next period": "Nächster Zeitraum",
  // src/components/react/shared/LoadingSkeleton.tsx
  Loading: "Lädt",
  // src/components/react/shared/SurpriseField.tsx
  "Keep it a surprise": "Als Überraschung behalten",
  "Others in this tracker see the amount, but not what it was, until the reveal day.":
    "Andere in diesem Tracker sehen bis zum gewählten Tag den Betrag, aber nicht, was es war.",
  "Reveal on": "Verraten am",
  // src/components/react/shell/AddTransactionPage.tsx
  "Back to transactions": "Zurück zu den Buchungen",
  "Add transaction": "Buchung hinzufügen",
  "Saved to {name}. Everyone in it sees it right away.":
    "Wird in {name} gespeichert. Alle Mitglieder sehen es sofort.",
  "Record a one-time or recurring booking.": "Erfasse eine einmalige oder wiederkehrende Buchung.",
  "Transaction type": "Art der Buchung",
  "Tip: press {key} anywhere to add a transaction.":
    "Tipp: Drücke überall {key}, um eine Buchung hinzuzufügen.",
  // src/components/react/shell/AppSidebar.tsx
  "New transaction": "Neue Buchung",
  Main: "Hauptmenü",
  Data: "Daten",
  // src/components/react/shell/MobileChrome.tsx
  More: "Mehr",
  "More sections and your account.": "Weitere Bereiche und dein Konto.",
  "More sections": "Weitere Bereiche",
  // src/components/react/shell/NewTransactionSheet.tsx
  "Record an expense or an income.": "Erfasse eine Ausgabe oder eine Einnahme.",
  // src/components/react/shell/UserMenu.tsx
  Light: "Hell",
  Dark: "Dunkel",
  "theme, language and sign out": "Design, Sprache und Abmelden",
  Theme: "Design",
  Language: "Sprache",
  // src/components/react/statistics/AiAccuracyCard.tsx
  "AI accuracy": "Trefferquote der KI",
  "How often you kept the AI's category": "Wie oft du die Kategorie der KI übernommen hast",
  "Loading AI accuracy": "Trefferquote der KI wird geladen",
  "No AI categories yet": "Noch keine KI-Kategorien",
  "Turn on AI categorization in {settings} to see how well it does.":
    "Schalte die KI-Kategorisierung in den {settings} ein, um zu sehen, wie gut sie ist.",
  "{change} pts since {month}": "{change} Punkte seit {month}",
  "AI accuracy by month: {months}": "Trefferquote der KI nach Monat: {months}",
  // src/components/react/statistics/BucketDetail.tsx
  "{title} (so far)": "{title} (bisher)",
  "Previous month": "Vorheriger Monat",
  "Previous day": "Vorheriger Tag",
  "Next month": "Nächster Monat",
  "Next day": "Nächster Tag",
  Fixed: "Fix",
  Flexible: "Flexibel",
  "View bookings": "Buchungen ansehen",
  // src/components/react/statistics/CategoryBreakdown.tsx
  "By category": "Nach Kategorie",
  "Share of all expenses. Pick one for details.":
    "Anteil an allen Ausgaben. Wähle eine für Details.",
  "Loading categories": "Kategorien werden geladen",
  "No spending in this period": "Keine Ausgaben in diesem Zeitraum",
  "Pick another period or account.": "Wähle einen anderen Zeitraum oder ein anderes Konto.",
  "Show {label} categories": "Kategorien anzeigen: {label}",
  "{label}: {amount}, show details": "{label}: {amount}, Details anzeigen",
  // src/components/react/statistics/CategoryDetailDialog.tsx
  "Loading category": "Kategorie wird geladen",
  Bookings: "Buchungen",
  Share: "Anteil",
  "Top merchants": "Top-Händler",
  "Top accounts": "Top-Konten",
  "Bookings, largest first": "Buchungen, größte zuerst",
  "No bookings in this period.": "Keine Buchungen in diesem Zeitraum.",
  // src/components/react/statistics/ChartTooltip.tsx
  Total: "Gesamt",
  // src/components/react/statistics/ExpensesOverTime.tsx
  "{label}: fixed {fixed}, flexible {flexible}": "{label}: fix {fixed}, flexibel {flexible}",
  "Expenses over time": "Ausgaben im Zeitverlauf",
  "Stacked by fixed and flexible. Select a bar to see its bookings.":
    "Gestapelt nach fix und flexibel. Wähle einen Balken, um seine Buchungen zu sehen.",
  "Group by": "Gruppieren nach",
  Days: "Tage",
  Months: "Monate",
  "Expenses by day. {summary}": "Ausgaben pro Tag. {summary}",
  "Expenses by month. {summary}": "Ausgaben pro Monat. {summary}",
  "{label} (so far)": "{label} (bisher)",
  // src/components/react/statistics/StatisticsContent.tsx
  "last {count} months": "letzte {count} Monate",
  "Loading statistics": "Statistik wird geladen",
  // src/components/react/statistics/StatisticsKpis.tsx
  "Fixed expenses": "Fixe Ausgaben",
  "Recurring, {period}": "Wiederkehrend, {period}",
  "Flexible expenses": "Flexible Ausgaben",
  "One-time, {period}": "Einmalig, {period}",
  "Fixed income": "Fixe Einnahmen",
  "Flexible income": "Flexible Einnahmen",
  // src/components/react/transactions/AssignSeriesDialog.tsx
  "Add {description} to a series": "{description} zu einer Serie hinzufügen",
  "The booking counts as that series' payment for its date, and bookings under this name are recognised from now on.":
    "Die Buchung zählt als Zahlung dieser Serie für ihr Datum, und Buchungen unter diesem Namen werden ab jetzt erkannt.",
  "Add to series": "Zur Serie hinzufügen",
  "Added to {name}": "Zu {name} hinzugefügt",
  // src/components/react/transactions/BulkBar.tsx
  "{count} selected": "{count} ausgewählt",
  "Set category": "Kategorie setzen",
  "Set account": "Konto setzen",
  "Assign to trip": "Reise zuordnen",
  "Clear selection": "Auswahl aufheben",
  // src/components/react/transactions/BulkValueDialog.tsx
  "Move to account": "In Konto verschieben",
  Move: "Verschieben",
  Trip: "Reise",
  Assign: "Zuordnen",
  "Choose a trip": "Reise wählen",
  "Applies to {transactions}.": "Gilt für {transactions}.",
  "No trips yet. Create one under {trips} first.":
    "Noch keine Reisen. Erstelle zuerst eine unter {trips}.",
  // src/components/react/transactions/CategoryCell.tsx
  "Needs review": "Zu prüfen",
  "Confirm {category} for {description}": "{category} für {description} bestätigen",
  "Confirm category": "Kategorie bestätigen",
  // src/components/react/transactions/DesktopTable.tsx
  "Select all on this page": "Alle auf dieser Seite auswählen",
  "Out {spent} · In {income}": "Raus {spent} · Rein {income}",
  // src/components/react/transactions/EditTransactionDialog.tsx
  "Changes saved": "Änderungen gespeichert",
  "Could not save the changes": "Die Änderungen konnten nicht gespeichert werden",
  "Edit {description}": "{description} bearbeiten",
  "Part of the series {description}, {frequency} since {date}":
    "Teil der Serie {description}, {frequency} seit {date}",
  "Delete…": "Löschen…",
  "Someone in this tracker keeps this booking a surprise until {date}. Only they can change it before then.":
    "Jemand in diesem Tracker hält diese Buchung bis {date} als Überraschung geheim. Bis dahin kann nur diese Person sie ändern.",
  "Use digits and a decimal comma, e.g. 15,99.":
    "Verwende Ziffern und ein Dezimalkomma, z. B. 15,99.",
  "Was {amount}": "Vorher {amount}",
  "Only a single booking can move to another day.":
    "Nur eine einzelne Buchung kann auf einen anderen Tag gelegt werden.",
  // src/components/react/transactions/ListToolbar.tsx
  "Newest first": "Neueste zuerst",
  "Oldest first": "Älteste zuerst",
  "Highest amount": "Höchster Betrag",
  "Lowest amount": "Niedrigster Betrag",
  "Description A to Z": "Beschreibung A bis Z",
  "Least sure AI first": "Unsicherste KI zuerst",
  "Search description, merchant or amount": "Beschreibung, Händler oder Betrag suchen",
  "All categories": "Alle Kategorien",
  "Categorized by AI": "Von der KI kategorisiert",
  "Sort by": "Sortieren nach",
  // src/components/react/transactions/Pagination.tsx
  Pages: "Seiten",
  "Showing {first} to {last} of {total}": "{first} bis {last} von {total}",
  Previous: "Zurück",
  Next: "Weiter",
  // src/components/react/transactions/ReviewBanner.tsx
  "Let the AI sort your bookings": "Lass die KI deine Buchungen sortieren",
  "Turn on AI categorization and new bookings get a category on their own.":
    "Schalte die KI-Kategorisierung ein, dann bekommen neue Buchungen von selbst eine Kategorie.",
  "Open AI settings": "KI-Einstellungen öffnen",
  "AI unavailable": "KI nicht verfügbar",
  "{count} sorted by rules and keywords instead. They stay marked for review.":
    "{count} stattdessen nach Regeln und Stichwörtern sortiert. Sie bleiben zum Prüfen markiert.",
  "Categorized {count}": "{count} kategorisiert",
  "{count} still need a check.": "{count} müssen noch geprüft werden.",
  "Categorization failed": "Kategorisierung fehlgeschlagen",
  "{count} transaction needs a category check": "Bei {count} Buchung ist die Kategorie zu prüfen",
  "{count} transactions need a category check": "Bei {count} Buchungen ist die Kategorie zu prüfen",
  "The AI was unsure. Let it try again, or {link}. You can change any of them afterwards.":
    "Die KI war unsicher. Lass sie es noch einmal versuchen, oder {link}. Du kannst danach alles ändern.",
  "check them yourself": "prüfe sie selbst",
  "The AI was unsure. Let it try again. You can change any of them afterwards.":
    "Die KI war unsicher. Lass sie es noch einmal versuchen. Du kannst danach alles ändern.",
  "Categorize {count}": "{count} kategorisieren",
  // src/components/react/transactions/RowMenu.tsx
  "Actions for {rowName}": "Aktionen für {rowName}",
  "Show transfer details": "Details der Umbuchung anzeigen",
  Edit: "Bearbeiten",
  "Convert to recurring": "In Serie umwandeln",
  "Move to another series": "In andere Serie verschieben",
  "Add to existing series": "Zu vorhandener Serie hinzufügen",
  // src/components/react/transactions/SeriesScopeFieldset.tsx
  bookings: "Buchungen",
  "{day} stays an exception, the series is unchanged.":
    "{day} bleibt eine Ausnahme, die Serie ändert sich nicht.",
  "This and all future bookings": "Diese und alle künftigen Buchungen",
  "From {day} on. No past bookings change.": "Ab {day}. Frühere Buchungen ändern sich nicht.",
  "From {day} on. {bookings} before it keep {amount}.":
    "Ab {day}. Davor bleibt es bei {amount} ({bookings}).",
  "All bookings in the series": "Alle Buchungen der Serie",
  "Changes all {bookings}, including past ones.": "Ändert alle {bookings}, auch vergangene.",
  "Apply changes to": "Änderungen anwenden auf",
  // src/components/react/transactions/TransactionList.tsx
  "No transactions found": "Keine Buchungen gefunden",
  "Try another period or filter, or add a transaction.":
    "Versuche einen anderen Zeitraum oder Filter, oder füge eine Buchung hinzu.",
  "Loading transactions": "Buchungen werden geladen",
  // src/components/react/transactions/TransactionsPage.tsx
  "{count} categorized without it and marked for review.":
    "{count} ohne sie kategorisiert und zum Prüfen markiert.",
  "Categorized {count} on this page": "{count} auf dieser Seite kategorisiert",
  "{byModel} by AI, {count} from rules, history or keywords.":
    "{byModel} von der KI, {count} aus Regeln, Verlauf oder Stichwörtern.",
  "Re-categorization failed": "Die neue Kategorisierung ist fehlgeschlagen",
  "{count} bookings · {spent} spent, {income} income":
    "{count} Buchungen · {spent} Ausgaben, {income} Einnahmen",
  "Every booking in the selected period.": "Alle Buchungen im gewählten Zeitraum.",
  "Re-categorize with AI": "Mit KI neu kategorisieren",
  // src/components/react/transactions/TxRow.tsx
  "Select {rowName}": "{rowName} auswählen",
  // src/components/react/transactions/TypeTabs.tsx
  Transfers: "Umbuchungen",
  Show: "Anzeigen",
  // src/components/react/transactions/rowInfo.ts
  "trip {title}": "Reise {title}",
  "series {description}, {frequency}": "Serie {description}, {frequency}",
  recurring: "wiederkehrend",
  transaction: "Buchung",
  // src/components/react/transactions/useTransactionActions.ts
  "Delete {description}?": "{description} löschen?",
  "The transaction is removed for everyone in this tracker.":
    "Die Buchung wird für alle in diesem Tracker entfernt.",
  "Transaction deleted": "Buchung gelöscht",
  "Could not delete the transaction": "Die Buchung konnte nicht gelöscht werden",
  "Booking deleted": "Buchung gelöscht",
  "Bookings deleted": "Buchungen gelöscht",
  "Could not delete the booking": "Die Buchung konnte nicht gelöscht werden",
  "Could not change the type": "Die Art konnte nicht geändert werden",
  "Delete {count} transaction?": "{count} Buchung löschen?",
  "Delete {count} transactions?": "{count} Buchungen löschen?",
  "They are removed for everyone in this tracker. Bookings of a series are removed as single exceptions; the series keeps running.":
    "Sie werden für alle in diesem Tracker entfernt. Buchungen einer Serie werden als einzelne Ausnahmen entfernt, die Serie läuft weiter.",
  // src/components/react/trips/LinkBookingsDialog.tsx
  "{count} booking added": "{count} Buchung hinzugefügt",
  "{count} bookings added": "{count} Buchungen hinzugefügt",
  "Could not add those bookings": "Die Buchungen konnten nicht hinzugefügt werden",
  "Pick the bookings that belong to {title}.": "Wähle die Buchungen, die zu {title} gehören.",
  "Add {count} booking": "{count} Buchung hinzufügen",
  "Add {count} bookings": "{count} Buchungen hinzufügen",
  "Search bookings": "Buchungen suchen",
  "Search by name, e.g. Deutsche Bahn": "Nach Namen suchen, z. B. Deutsche Bahn",
  "Booking type": "Art der Buchung",
  "Only {date}": "Nur {date}",
  "No bookings in these dates match. Untick the date filter to search all.":
    "Keine passenden Buchungen in diesem Zeitraum. Schalte den Datumsfilter aus, um alle zu durchsuchen.",
  "No bookings match.": "Keine passenden Buchungen.",
  "Showing the newest {perPage} of {total}. Search to narrow it down.":
    "Die neuesten {perPage} von {total}. Suche, um sie einzugrenzen.",
  // src/components/react/trips/LinkedBookings.tsx
  "Linked bookings": "Verknüpfte Buchungen",
  "Expenses {expenses} · Income {count}": "Ausgaben {expenses} · Einnahmen {count}",
  "Nothing linked yet. Add the bookings of this trip to see what it cost.":
    "Noch nichts verknüpft. Füge die Buchungen dieser Reise hinzu, um zu sehen, was sie gekostet hat.",
  "Remove {description} from this trip": "{description} aus dieser Reise entfernen",
  // src/components/react/trips/NewTripCard.tsx
  "Plan a new trip": "Neue Reise planen",
  "Bookings in its dates can be assigned in one go":
    "Buchungen in ihrem Zeitraum lassen sich auf einmal zuordnen",
  // src/components/react/trips/SpendingByDay.tsx
  "Spending by day": "Ausgaben pro Tag",
  "No spending linked yet.": "Noch keine Ausgaben verknüpft.",
  "By category: {categories}": "Nach Kategorie: {categories}",
  // src/components/react/trips/TripCard.tsx
  "Happening now": "Läuft gerade",
  // src/components/react/trips/TripDetail.tsx
  "Loading trip": "Reise wird geladen",
  "All trips": "Alle Reisen",
  "Remove {description} from the trip?": "{description} aus der Reise entfernen?",
  "The booking itself is kept, only its link to this trip goes.":
    "Die Buchung selbst bleibt, nur die Verknüpfung mit dieser Reise wird gelöst.",
  "Removed from the trip": "Aus der Reise entfernt",
  "Could not remove that from the trip": "Das konnte nicht aus der Reise entfernt werden",
  "Spent on this trip": "Für diese Reise ausgegeben",
  "None linked": "Keine verknüpft",
  "Net cost": "Nettokosten",
  "Spent minus income": "Ausgaben minus Einnahmen",
  // src/components/react/trips/TripFormDialog.tsx
  "Give the trip a name.": "Gib der Reise einen Namen.",
  "The trip cannot end before it starts.": "Die Reise kann nicht enden, bevor sie beginnt.",
  "Trip saved": "Reise gespeichert",
  "Could not save the trip": "Die Reise konnte nicht gespeichert werden",
  "Its bookings are kept; only the trip is removed for everyone in the tracker.":
    "Die Buchungen bleiben erhalten, nur die Reise wird für alle in diesem Tracker entfernt.",
  "Delete trip": "Reise löschen",
  "Could not delete the trip": "Die Reise konnte nicht gelöscht werden",
  "Edit trip": "Reise bearbeiten",
  "New trip": "Neue Reise",
  "Everyone in this tracker sees the trip and its bookings.":
    "Alle in diesem Tracker sehen die Reise und ihre Buchungen.",
  "Create trip": "Reise erstellen",
  "Check the trip": "Prüfe die Reise",
  "e.g. Berlin Weekend": "z. B. Wochenende in Berlin",
  Ends: "Endet",
  "Note (optional)": "Notiz (optional)",
  "e.g. Christmas markets and the Philharmonie": "z. B. Weihnachtsmärkte und die Philharmonie",
  "Cover photo link (optional)": "Link zum Titelbild (optional)",
  "A link to an image, shown on the trip card.":
    "Ein Link zu einem Bild, das auf der Reisekarte erscheint.",
  "https://": "https://",
  // src/components/react/trips/TripsContent.tsx
  "Group bookings by trip to see what a holiday really cost.":
    "Bündle Buchungen nach Reise und sieh, was ein Urlaub wirklich gekostet hat.",
  "Loading trips": "Reisen werden geladen",
  "No trips yet": "Noch keine Reisen",
  "Create a trip, then add its bookings to see what it really cost.":
    "Erstelle eine Reise und füge ihre Buchungen hinzu, um zu sehen, was sie wirklich gekostet hat.",
  "Show trips": "Reisen anzeigen",
  "Upcoming {count}": "Anstehend {count}",
  // src/pages/api/accounts/[id].ts
  "An account with that name already exists": "Ein Konto mit diesem Namen existiert bereits",
  // src/pages/api/ai/test-connection.ts
  "Connected. {count} model available.": "Verbunden. {count} Modell verfügbar.",
  "Connected. {count} models available.": "Verbunden. {count} Modelle verfügbar.",
  'Connected, but the provider does not list the model "{model}".':
    "Verbunden, aber der Anbieter führt das Modell „{model}“ nicht auf.",
  // src/pages/api/api-tokens/[id].ts
  "Token not found": "Token nicht gefunden",
  // src/pages/api/api-tokens/index.ts
  "You already have {count} tokens. Revoke one first.":
    "Du hast bereits {count} Token. Widerrufe zuerst eines.",
  // src/pages/api/auth/login.ts
  "Please confirm your email address first. Check your inbox for the verification link.":
    "Bitte bestätige zuerst deine E-Mail-Adresse. Den Bestätigungslink findest du in deinem Posteingang.",
  "Invalid email or password.": "E-Mail oder Passwort ist ungültig.",
  // src/pages/api/auth/signup.ts
  "Check your email. If an account can be created for that address, a verification link is on its way.":
    "Prüfe deine E-Mails. Falls für diese Adresse ein Konto erstellt werden kann, ist ein Bestätigungslink unterwegs.",
  // src/pages/api/bank/banks.ts
  "Bank sync is not configured": "Bank-Sync ist nicht eingerichtet",
  // src/pages/api/invitations/confirm.ts
  "This invitation link is invalid.": "Dieser Einladungslink ist ungültig.",
  "This invitation has already been answered.": "Diese Einladung wurde bereits beantwortet.",
  // src/pages/api/recurring/[id].ts
  "Series id is required": "Die ID der Serie fehlt",
  // src/pages/api/recurring/convert.ts
  "That transaction is already part of a series": "Diese Buchung gehört bereits zu einer Serie",
  // src/pages/api/statements/accept-matches.ts
  "One or more transactions were not found": "Eine oder mehrere Buchungen wurden nicht gefunden",
  // src/pages/api/statements/upload.ts
  "No file provided": "Keine Datei übergeben",
  "File size exceeds the 5MB limit": "Die Datei ist größer als 5 MB",
  "Invalid file type. Please upload a CSV file.":
    "Ungültiger Dateityp. Bitte lade eine CSV-Datei hoch.",
  // src/pages/api/transactions/[id].ts
  "This booking is a surprise. Only its booker can change it.":
    "Diese Buchung ist eine Überraschung. Nur wer sie erfasst hat, kann sie ändern.",
  "Only the person who booked it can make it a surprise.":
    "Nur wer die Buchung erfasst hat, kann sie zur Überraschung machen.",
  "This booking is a surprise. Only its booker can delete it.":
    "Diese Buchung ist eine Überraschung. Nur wer sie erfasst hat, kann sie löschen.",
  // src/pages/api/transfer-links/[id].ts
  "Transfer link not found": "Verknüpfung der Umbuchung nicht gefunden",
  // src/pages/dashboard/budgets/[id].astro
  "See how much of a budget is used, plan purchases on its list and check the bookings that count.":
    "Sieh, wie viel von einem Budget verbraucht ist, plane Einkäufe auf seiner Liste und prüfe, welche Buchungen zählen.",
  // src/pages/dashboard/trips/[id].astro
  "Trip Details": "Reisedetails",
  "View and manage trip details, track expenses and income, and visualize spending patterns.":
    "Sieh und verwalte die Details einer Reise, ihre Ausgaben und Einnahmen und wofür das Geld ausgegeben wurde.",
  // src/server/services/ai/endpoint.ts
  "The base URL is not a URL.": "Die Basis-URL ist keine URL.",
  "The base URL must use https.": "Die Basis-URL muss https verwenden.",
  "The base URL must not contain credentials.": "Die Basis-URL darf keine Zugangsdaten enthalten.",
  "The base URL points at this server.": "Die Basis-URL zeigt auf diesen Server.",
  "The base URL is not a public host name.": "Die Basis-URL ist kein öffentlicher Hostname.",
  "The base URL points at a private address.": "Die Basis-URL zeigt auf eine private Adresse.",
  // src/server/services/ai/models.ts
  "No TypeSafe Jev API key is set.": "Es ist kein API-Schlüssel für TypeSafe Jev hinterlegt.",
  "A custom base URL needs its own API key.":
    "Eine eigene Basis-URL braucht einen eigenen API-Schlüssel.",
  "No LiteLLM endpoint is configured. Enter a base URL and an API key.":
    "Es ist kein LiteLLM-Endpunkt eingerichtet. Gib eine Basis-URL und einen API-Schlüssel ein.",
  "The API key was rejected.": "Der API-Schlüssel wurde abgelehnt.",
  "No models endpoint at this URL.": "Unter dieser URL gibt es keinen Modell-Endpunkt.",
  "Rate limited by the provider. Try again shortly.":
    "Der Anbieter begrenzt gerade die Anfragen. Versuche es gleich noch einmal.",
  "The provider answered with HTTP {status}.": "Der Anbieter hat mit HTTP {status} geantwortet.",
  "The provider sent an unexpected answer.": "Der Anbieter hat eine unerwartete Antwort geschickt.",
  "The provider did not answer in time.": "Der Anbieter hat nicht rechtzeitig geantwortet.",
  "Could not reach the provider.": "Der Anbieter ist nicht erreichbar.",
  // src/server/services/ai/pipeline.ts
  "Turn on AI categorization before re-categorizing everything":
    "Schalte die KI-Kategorisierung ein, bevor du alles neu kategorisierst",
  // src/server/services/banking/enableBanking.ts
  "Bank sync is not configured on this server":
    "Bank-Sync ist auf diesem Server nicht eingerichtet",
  "Could not reach Enable Banking": "Enable Banking ist nicht erreichbar",
  // src/server/services/banking/finishConnection.ts
  "Could not finish connecting": "Die Verbindung konnte nicht abgeschlossen werden",
  // src/server/services/banking/normalize.ts
  "Account …{digits}": "Konto …{digits}",
  "Bank account": "Bankkonto",
  "Current account": "Girokonto",
  Savings: "Sparkonto",
  "Card account": "Kartenkonto",
  Loan: "Kredit",
  "Money market": "Geldmarkt",
  "Cash trading": "Wertpapierhandel",
  // src/server/services/banking/sync.ts
  "The bank consent has expired. Reconnect to keep syncing.":
    "Die Zustimmung bei der Bank ist abgelaufen. Verbinde sie neu, damit der Sync weiterläuft.",
  "The person who connected this bank no longer has access to the tracker.":
    "Die Person, die diese Bank verbunden hat, hat keinen Zugriff mehr auf den Tracker.",
  "Owner left the tracker": "Die verbindende Person hat den Tracker verlassen",
  "The bank ended the consent. Reconnect to keep syncing.":
    "Die Bank hat die Zustimmung beendet. Verbinde sie neu, damit der Sync weiterläuft.",
  "Some accounts failed to sync": "Einige Konten konnten nicht synchronisiert werden",
  // src/components/react/settings/ai/AiModelCard.tsx
  Auto: "Auto",
  LiteLLM: "LiteLLM",
  "TypeSafe Jev": "TypeSafe Jev",
  "A custom base URL must start with https://.":
    "Eine eigene Basis-URL muss mit https:// beginnen.",
  "A custom base URL needs its own API key. The server's key is never sent elsewhere.":
    "Eine eigene Basis-URL braucht einen eigenen API-Schlüssel. Der Schlüssel des Servers wird nie an andere gesendet.",
  "TypeSafe Jev needs an API key: the server has none.":
    "TypeSafe Jev braucht einen API-Schlüssel, der Server hat keinen.",
  "No provider can run with these settings. Add an API key below.":
    "Mit diesen Einstellungen läuft kein Anbieter. Füge unten einen API-Schlüssel hinzu.",
  "your key": "dein Schlüssel",
  "server default key": "Standardschlüssel des Servers",
  "Would use": "Verwendet würde",
  "LiteLLM answers when Jev cannot.": "LiteLLM antwortet, wenn Jev nicht kann.",
  "Could not list models: {error} You can still type a model id.":
    "Die Modelle konnten nicht geladen werden: {error} Du kannst trotzdem eine Modell-ID eingeben.",
  "Pick from the list or type any model id.":
    "Wähle aus der Liste oder gib eine beliebige Modell-ID ein.",
  "The AI settings were not saved.": "Die KI-Einstellungen wurden nicht gespeichert.",
  "AI settings saved": "KI-Einstellungen gespeichert",
  "AI categorization on": "KI-Kategorisierung an",
  "AI categorization off": "KI-Kategorisierung aus",
  "Fallback for Jev": "Ersatz für Jev",
  "New bookings without a category get one from the provider below.":
    "Neue Buchungen ohne Kategorie bekommen eine vom Anbieter unten.",
  "Enable AI categorization": "KI-Kategorisierung einschalten",
  "Loading AI settings": "KI-Einstellungen werden geladen",
  "Not loaded": "Nicht geladen",
  Provider: "Anbieter",
  "Auto uses TypeSafe Jev when a Jev key is set (yours or the server's), otherwise LiteLLM. With Jev, LiteLLM answers the rows Jev cannot.":
    "Auto nutzt TypeSafe Jev, wenn ein Jev-Schlüssel hinterlegt ist (deiner oder der des Servers), sonst LiteLLM. Mit Jev beantwortet LiteLLM die Zeilen, die Jev nicht kann.",
  Model: "Modell",
  "Server default ({model})": "Standard des Servers ({model})",
  "Jev API key": "API-Schlüssel für Jev",
  "the server's key is used": "der Schlüssel des Servers wird genutzt",
  "the server has none": "der Server hat keinen",
  "Jev key removed": "Jev-Schlüssel entfernt",
  "Server default": "Standard des Servers",
  "LiteLLM API key": "API-Schlüssel für LiteLLM",
  "the server's key is used with the server's base URL":
    "der Schlüssel des Servers wird mit der Basis-URL des Servers genutzt",
  "LiteLLM key removed": "LiteLLM-Schlüssel entfernt",
  "Base URL (optional)": "Basis-URL (optional)",
  "An OpenAI-compatible endpoint over https, e.g. https://litellm.example.org/v1. Empty: the server's own.":
    "Ein OpenAI-kompatibler Endpunkt über https, z. B. https://litellm.example.org/v1. Leer: der des Servers.",
  "Saving…": "Wird gespeichert…",
  "Save AI settings": "KI-Einstellungen speichern",
  // src/components/react/settings/ai/CategorizeAllStrip.tsx
  "Re-categorizing failed.": "Die neue Kategorisierung ist fehlgeschlagen.",
  "No AI categorizations in the last 30 days yet.":
    "In den letzten 30 Tagen gab es noch keine KI-Kategorisierungen.",
  "Turn on AI categorization above to re-categorize with the AI.":
    "Schalte oben die KI-Kategorisierung ein, um mit der KI neu zu kategorisieren.",
  "Re-categorizing all bookings…": "Alle Buchungen werden neu kategorisiert…",
  "Working…": "Einen Moment…",
  "Re-categorize all": "Alle neu kategorisieren",
  "Start fresh": "Von vorn beginnen",
  "Re-categorize everything from scratch?": "Alles von Grund auf neu kategorisieren?",
  "The AI decides every booking again, including the categories you set yourself and those set by learned rules. Your learned rules stay saved and still apply to new bookings. Rows the AI is unsure about are marked for review.":
    "Die KI entscheidet jede Buchung neu, auch die Kategorien, die du selbst gesetzt hast, und die aus gelernten Regeln. Deine gelernten Regeln bleiben gespeichert und gelten weiter für neue Buchungen. Zeilen, bei denen die KI unsicher ist, werden zum Prüfen markiert.",
  // src/components/react/settings/ai/ConnectionTest.tsx
  "The test failed.": "Der Test ist fehlgeschlagen.",
  "Testing…": "Wird getestet…",
  "Test connection": "Verbindung testen",
  "({latencyMs} ms)": "({latencyMs} ms)",
  // src/components/react/settings/ai/KeyField.tsx
  "Your key {storedHint} is stored encrypted. Leave empty to keep it.":
    "Dein Schlüssel {storedHint} ist verschlüsselt gespeichert. Leer lassen, um ihn zu behalten.",
  "Not set: {fallback}.": "Nicht gesetzt: {fallback}.",
  "{storedHint} (stored)": "{storedHint} (gespeichert)",
  "Paste a key": "Schlüssel einfügen",
  "Hide {label}": "{label} verbergen",
  "Show {label}": "{label} anzeigen",
  "Remove key": "Schlüssel entfernen",
  // src/components/react/settings/ai/LearnedRulesCard.tsx
  "Forget the rule for {merchantKey}?": "Die Regel für {merchantKey} vergessen?",
  "Bookings it already categorized keep their category.":
    "Bereits kategorisierte Buchungen behalten ihre Kategorie.",
  "Forget rule": "Regel vergessen",
  "Rule forgotten": "Regel vergessen",
  "The rule could not be removed.": "Die Regel konnte nicht entfernt werden.",
  "Learned rules": "Gelernte Regeln",
  "When you change a category, the merchant gets that category from then on.":
    "Wenn du eine Kategorie änderst, bekommt der Händler ab dann diese Kategorie.",
  "Loading rules": "Regeln werden geladen",
  "No rules yet": "Noch keine Regeln",
  "Correct a category on a booking and a rule appears here.":
    "Korrigiere die Kategorie einer Buchung, dann erscheint hier eine Regel.",
  "Learned {date}": "Gelernt am {date}",
  "Forget the rule for {merchantKey}": "Die Regel für {merchantKey} vergessen",
  // src/components/react/settings/ai/ModelCombobox.tsx
  "Search or type a model id": "Modell-ID suchen oder eingeben",
  Models: "Modelle",
  "Loading models…": "Modelle werden geladen…",
  "Use “{query}”": "„{query}“ verwenden",
  "Refresh model list": "Modellliste aktualisieren",
  // src/components/react/settings/ai/OpenGroupsCard.tsx
  "The group could not be filed.": "Die Gruppe konnte nicht eingeordnet werden.",
  "Category for {name}": "Kategorie für {name}",
  "Pick a category": "Kategorie wählen",
  Apply: "Anwenden",
  "Sort out open bookings": "Offene Buchungen einordnen",
  "Bookings in Other or marked for review, grouped by similar merchant. Pick a category once per group.":
    "Buchungen in Sonstiges oder zum Prüfen markiert, nach ähnlichem Händler gruppiert. Wähle einmal pro Gruppe eine Kategorie.",
  "Loading open bookings": "Offene Buchungen werden geladen",
  "Nothing left to sort out": "Nichts mehr einzuordnen",
  "Every booking has a category you or the AI are sure about.":
    "Jede Buchung hat eine Kategorie, bei der du oder die KI sicher seid.",
  // src/components/react/settings/bank/BankAccountRow.tsx
  Error: "Fehler",
  Skipped: "Ausgelassen",
  Paused: "Pausiert",
  "Not synced yet": "Noch nicht synchronisiert",
  "Synced {date}": "Synchronisiert {date}",
  Saved: "Gespeichert",
  "balance {amount}": "Saldo {amount}",
  "Account name": "Name des Kontos",
  "Rename {name}": "{name} umbenennen",
  Rename: "Umbenennen",
  "Book into": "Buchen auf",
  "Don’t import": "Nicht importieren",
  "New account…": "Neues Konto…",
  "Import from": "Importieren ab",
  "Books into {name}": "Wird auf {name} gebucht",
  "Not imported": "Wird nicht importiert",
  "Auto-sync": "Automatischer Sync",
  "New account name": "Name des neuen Kontos",
  "Create and import": "Erstellen und importieren",
  // src/components/react/settings/bank/BankConnectionCard.tsx
  "last sync {date}": "letzter Sync {date}",
  "not synced yet": "noch nicht synchronisiert",
  "Consent expired, renew it to keep syncing":
    "Zustimmung abgelaufen, erneuere sie für den weiteren Sync",
  "Waiting for the bank to confirm": "Warten auf die Bestätigung der Bank",
  "Consent expires in {count} day, renew to keep syncing":
    "Zustimmung läuft in {count} Tag ab, erneuere sie für den weiteren Sync",
  "Consent expires in {count} days, renew to keep syncing":
    "Zustimmung läuft in {count} Tagen ab, erneuere sie für den weiteren Sync",
  "Consent valid until {date} · {sync}": "Zustimmung gültig bis {date} · {sync}",
  "Renew soon": "Bald erneuern",
  Connected: "Verbunden",
  "Syncing…": "Synchronisiert…",
  "Sync now": "Jetzt synchronisieren",
  "Renew consent": "Zustimmung erneuern",
  "More for {bankName}": "Mehr zu {bankName}",
  Disconnect: "Trennen",
  "The bank shared no accounts.": "Die Bank hat keine Konten freigegeben.",
  // src/components/react/settings/bank/BankPicker.tsx
  "Connect a bank": "Bank verbinden",
  "You log in at your bank and approve read access. Carrot Tracker never sees your banking password.":
    "Du meldest dich bei deiner Bank an und gibst den Lesezugriff frei. Carrot Tracker sieht dein Banking-Passwort nie.",
  Country: "Land",
  Bank: "Bank",
  "Search, e.g. N26, Erste": "Suchen, z. B. N26, Erste",
  "Loading banks": "Banken werden geladen",
  "No bank found": "Keine Bank gefunden",
  "Try another name or country.": "Versuche einen anderen Namen oder ein anderes Land.",
  Banks: "Banken",
  "Opening…": "Wird geöffnet…",
  // src/components/react/settings/bank/BankSyncSettings.tsx
  "Bank connected. Choose which account each bank account books into.":
    "Bank verbunden. Wähle, auf welches Konto jedes Bankkonto gebucht wird.",
  "Bank connection cancelled.": "Bankverbindung abgebrochen.",
  "That bank link was not valid. Start again from here.":
    "Dieser Banklink war ungültig. Beginne hier noch einmal.",
  "The bank connection could not be completed. Try again.":
    "Die Bankverbindung konnte nicht abgeschlossen werden. Versuche es erneut.",
  "Disconnect {bankName}?": "{bankName} trennen?",
  "The bank consent ends and syncing stops. Transactions already imported stay in the tracker.":
    "Die Zustimmung bei der Bank endet und der Sync stoppt. Bereits importierte Buchungen bleiben im Tracker.",
  "Bank disconnected": "Bank getrennt",
  "Loading bank sync": "Bank-Sync wird geladen",
  "Booked transactions sync about every 6 hours through Enable Banking (PSD2). Banks allow about 4 automatic fetches a day.":
    "Gebuchte Umsätze werden etwa alle 6 Stunden über Enable Banking (PSD2) synchronisiert. Banken erlauben rund 4 automatische Abrufe am Tag.",
  "Bank sync is not set up on this server yet. The operator sets ENABLE_BANKING_APP_ID and ENABLE_BANKING_PRIVATE_KEY (see docs/BANK_SYNC.md).":
    "Bank-Sync ist auf diesem Server noch nicht eingerichtet. Der Betreiber setzt ENABLE_BANKING_APP_ID und ENABLE_BANKING_PRIVATE_KEY (siehe docs/BANK_SYNC.md).",
  "No bank connected yet.": "Noch keine Bank verbunden.",
  // src/pages/api/ai/rules/[id].ts
  "Rule not found": "Regel nicht gefunden",
  // src/pages/api/bank/accounts/[id].ts
  "Bank account not found": "Bankkonto nicht gefunden",
  // src/pages/api/bank/connections/index.ts
  'Unknown bank "{name}" in {country}': "Unbekannte Bank „{name}“ in {country}",
  // src/pages/api/invitations/[id]/accept.ts
  "Invitation not found": "Einladung nicht gefunden",
  // src/pages/api/invitations/[id]/resend.ts
  "Only a pending invitation can be resent":
    "Nur eine ausstehende Einladung kann noch einmal gesendet werden",
  "This invitation was just sent. Try again in {wait} seconds.":
    "Diese Einladung wurde gerade erst gesendet. Versuche es in {wait} Sekunden erneut.",
  // src/pages/api/recurring/suggestions/accept.ts
  "That suggestion is no longer available": "Dieser Vorschlag ist nicht mehr verfügbar",
  // src/pages/api/trackers/[id]/invite.ts
  "You are already a member of this tracker": "Du bist bereits Mitglied dieses Trackers",
  "Tracker not found": "Tracker nicht gefunden",
  "An invitation is already pending for that address":
    "Für diese Adresse steht bereits eine Einladung aus",
  // src/pages/api/trackers/[id]/leave.ts
  "The owner cannot leave while other members remain. Remove them first.":
    "Der Besitzer kann den Tracker nicht verlassen, solange es andere Mitglieder gibt. Entferne sie zuerst.",
  "The owner cannot leave their own tracker.":
    "Der Besitzer kann den eigenen Tracker nicht verlassen.",
  // src/pages/api/trackers/[id]/members.ts
  "That person is not a member of this tracker": "Diese Person ist kein Mitglied dieses Trackers",
  "The tracker owner cannot be removed": "Der Besitzer des Trackers kann nicht entfernt werden",
  // src/pages/api/trackers/[id]/switch.ts
  "Tracker id is required": "Die ID des Trackers fehlt",
  // src/pages/api/bank/connections/[id]/index.ts
  "Bank connection not found": "Bankverbindung nicht gefunden",
  // src/pages/api/budgets/[id]/items/[itemId].ts
  "Item not found": "Eintrag nicht gefunden",
  "This item is a surprise. Only the person who planned it can change it.":
    "Dieser Eintrag ist eine Überraschung. Nur wer ihn geplant hat, kann ihn ändern.",
  // app/src/app/_layout.tsx
  "General and members": "Allgemein und Mitglieder",
  Transaction: "Buchung",
  // app/src/app/add.tsx
  "Amount in euros": "Betrag in Euro",
  "Leave it on automatic to have one picked after saving.":
    "Lass es auf automatisch, dann wird nach dem Speichern eine gewählt.",
  "Creates a recurring series and books future dates.":
    "Erstellt eine Serie und bucht künftige Termine.",
  Every: "Alle",
  "2 with weekly is every other week.": "2 bei wöchentlich heißt jede zweite Woche.",
  "Save series": "Serie speichern",
  // app/src/app/bank-callback.tsx
  "Finishing the bank connection…": "Bankverbindung wird abgeschlossen…",
  // app/src/app/bank.tsx
  "Waiting for the bank": "Warten auf die Bank",
  "Consent expired": "Zustimmung abgelaufen",
  Revoked: "Widerrufen",
  "Booked transactions sync about every 6 hours through Enable Banking (PSD2).":
    "Gebuchte Umsätze werden etwa alle 6 Stunden über Enable Banking (PSD2) synchronisiert.",
  "Bank sync is not set up on this server yet.":
    "Bank-Sync ist auf diesem Server noch nicht eingerichtet.",
  "No bank connected yet": "Noch keine Bank verbunden",
  "consent until {date}": "Zustimmung bis {date}",
  "synced {date}": "synchronisiert {date}",
  Renew: "Erneuern",
  "Search banks": "Banken suchen",
  "No bank found. Try another name or country.":
    "Keine Bank gefunden. Versuche einen anderen Namen oder ein anderes Land.",
  // app/src/app/import.tsx
  "Series payment": "Zahlung einer Serie",
  "Could not read the file": "Die Datei konnte nicht gelesen werden",
  "Could not import": "Der Import ist fehlgeschlagen",
  "Import a statement": "Kontoauszug importieren",
  "A CSV export from your bank. Nothing is saved until you have checked the rows.":
    "Ein CSV-Export deiner Bank. Es wird nichts gespeichert, bevor du die Zeilen geprüft hast.",
  "Rows are added to this account and matched against it.":
    "Die Zeilen kommen in dieses Konto und werden damit abgeglichen.",
  "Choose CSV file": "CSV-Datei auswählen",
  "Not in file": "Nicht in der Datei",
  "Which column is which?": "Welche Spalte ist welche?",
  "The columns of this file could not be recognised. Pick them once.":
    "Die Spalten dieser Datei konnten nicht erkannt werden. Wähle sie einmal aus.",
  "{new} new, {match} matching existing bookings, {duplicate} already imported. Tap a row to leave it out.":
    "{new} neu, {match} passen zu vorhandenen Buchungen, {duplicate} schon importiert. Tippe auf eine Zeile, um sie auszulassen.",
  "Import {count}": "{count} importieren",
  // app/src/app/sign-in.tsx
  "The server did not start a session. Check the address.":
    "Der Server hat keine Sitzung gestartet. Prüfe die Adresse.",
  "Could not sign in": "Die Anmeldung ist fehlgeschlagen",
  "Sign in with your Carrot Tracker account.": "Melde dich mit deinem Carrot Tracker Konto an.",
  "Sign in or create an account": "Anmelden oder Konto erstellen",
  Server: "Server",
  "The address you open Carrot Tracker at in the browser.":
    "Die Adresse, unter der du Carrot Tracker im Browser öffnest.",
  "Server address": "Serveradresse",
  "Server: {serverUrl}. Change": "Server: {serverUrl}. Ändern",
  // app/src/components/BankAccountRow.tsx
  "Account for {name}": "Konto für {name}",
  "Sync automatically": "Automatisch synchronisieren",
  "Sync {name} automatically": "{name} automatisch synchronisieren",
  "Import {name} from a date": "{name} ab einem Datum importieren",
  "Everything the bank offers · set a date": "Alles, was die Bank liefert · Datum festlegen",
  "Import {name} from": "{name} importieren ab",
  Clear: "Leeren",
  // app/src/components/BudgetItemForm.tsx
  "Remove {title}?": "{title} entfernen?",
  // app/src/components/CategoryPicker.tsx
  "+ New category": "+ Neue Kategorie",
  "Category name": "Name der Kategorie",
  "New category name": "Name der neuen Kategorie",
  Add: "Hinzufügen",
  // app/src/components/DateField.tsx
  "{label}: {date}. Change": "{label}: {date}. Ändern",
  "{label}: pick a date": "{label}: Datum wählen",
  "Pick a date": "Datum wählen",
  // app/src/components/ExpensesChart.tsx
  "Fixed from series, flexible one-off": "Fix aus Serien, flexibel einmalig",
  "{period}: {total}, fixed {fixed}": "{period}: {total}, fix {fixed}",
  // app/src/components/FilterBar.tsx
  "Period: {period}. Change": "Zeitraum: {period}. Ändern",
  "Account: {name}. Change": "Konto: {name}. Ändern",
  "Custom range": "Eigener Zeitraum",
  to: "bis",
  "Show this range": "Diesen Zeitraum anzeigen",
  // app/src/components/LinkBookings.tsx
  "Search all bookings": "Alle Buchungen durchsuchen",
  "Showing bookings within these dates. Tap one to add it.":
    "Buchungen in diesem Zeitraum. Tippe auf eine, um sie hinzuzufügen.",
  "No bookings to add.": "Keine Buchungen zum Hinzufügen.",
  // app/src/components/ReviewBar.tsx
  "AI unavailable. Sorted by rules instead; they stay marked for review.":
    "KI nicht verfügbar. Stattdessen nach Regeln sortiert, sie bleiben zum Prüfen markiert.",
  "Categorized {count}, {unsure} still need a check.":
    "{count} kategorisiert, {unsure} müssen noch geprüft werden.",
  "Categorized {count}.": "{count} kategorisiert.",
  "Needs review · {count}": "Zu prüfen · {count}",
  "Let the AI try again": "KI noch einmal versuchen lassen",
  // app/src/components/SelectionBar.tsx
  "Add to trip": "Zur Reise hinzufügen",
  "They are removed for everyone in this tracker.":
    "Sie werden für alle in diesem Tracker entfernt.",
  "Tap bookings to select them": "Tippe auf Buchungen, um sie auszuwählen",
  // app/src/components/SeriesForm.tsx
  "Friday before": "Freitag davor",
  "Monday after": "Montag danach",
  "On day": "Am Tag",
  Weekend: "Wochenende",
  "Amount may differ by": "Betrag darf abweichen um",
  // app/src/components/States.tsx
  "Could not load this.": "Das konnte nicht geladen werden.",
  // app/src/components/TrackerBar.tsx
  "Tracker {name}. Switch or create a tracker": "Tracker {name}. Tracker wechseln oder erstellen",
  "New tracker name": "Name des neuen Trackers",
  Create: "Erstellen",
  "You joined {trackerName}": "Du bist {trackerName} beigetreten",
  "You are invited to {tracker}": "Du bist zu {tracker} eingeladen",
  Join: "Beitreten",
  // app/src/components/TransactionActions.tsx
  "Add to a series": "Zu einer Serie hinzufügen",
  "Added to {title}": "Zu {title} hinzugefügt",
  "Added to {description}": "Zu {description} hinzugefügt",
  "No series of this type yet": "Noch keine Serie dieser Art",
  // app/src/components/TripForm.tsx
  Title: "Titel",
  "Lisbon weekend": "Wochenende in Lissabon",
  Note: "Notiz",
  Optional: "Optional",
  Dates: "Zeitraum",
  // app/src/lib/transfers.ts
  "Unlink these bookings?": "Verknüpfung dieser Buchungen aufheben?",
  "They count again as an expense and an income.": "Sie zählen wieder als Ausgabe und Einnahme.",
  Unlink: "Aufheben",
  "Transfer unlinked": "Umbuchung aufgehoben",
  "Could not unlink the transfer": "Die Umbuchung konnte nicht aufgehoben werden",
  "Open outgoing": "Ausgang öffnen",
  "Open incoming": "Eingang öffnen",
  // app/src/app/(tabs)/index.tsx
  "No transactions in this period": "Keine Buchungen in diesem Zeitraum",
  "Add one with the plus button, or pick another period.":
    "Füge mit der Plus-Taste eine hinzu oder wähle einen anderen Zeitraum.",
  "Recurring bookings in the next 14 days": "Wiederkehrende Buchungen in den nächsten 14 Tagen",
  "Nothing due in the next two weeks.": "In den nächsten zwei Wochen ist nichts fällig.",
  // app/src/app/(tabs)/more.tsx
  Money: "Geld",
  "Signed in": "Angemeldet",
  Appearance: "Darstellung",
  "Open the web app": "Web-App öffnen",
  // app/src/app/(tabs)/statistics.tsx
  "Spending by category": "Ausgaben nach Kategorie",
  "Largest first": "Größte zuerst",
  "{label}, {amount}. Open": "{label}, {amount}. Öffnen",
  // app/src/app/(tabs)/transactions.tsx
  "{total} in total": "{total} insgesamt",
  "Search description or merchant": "Beschreibung oder Händler suchen",
  "Nothing matches": "Nichts gefunden",
  "Try another word.": "Versuche ein anderes Wort.",
  "Pick another period or add one with the plus button.":
    "Wähle einen anderen Zeitraum oder füge mit der Plus-Taste eine hinzu.",
  // app/src/app/budgets/[id].tsx
  Open: "Öffnen",
  "Take out of the budget": "Aus dem Budget nehmen",
  bought: "gekauft",
  "not bought yet": "noch nicht gekauft",
  // app/src/app/recurring/[id].tsx
  "Bookings it already made stay as single bookings.":
    "Bereits erstellte Buchungen bleiben als einzelne Buchungen erhalten.",
  "Series deleted": "Serie gelöscht",
  "Merge into {description}?": "Mit {description} zusammenführen?",
  "The bookings of {description} move to it and this series is removed.":
    "Die Buchungen von {description} ziehen dorthin um, und diese Serie wird entfernt.",
  "Merged into {description}": "Mit {description} zusammengeführt",
  "For a subscription that changed its name or price and now runs twice.":
    "Für ein Abo, das Namen oder Preis geändert hat und jetzt doppelt läuft.",
  "Merge into": "Zusammenführen mit",
  "End today": "Heute beenden",
  // app/src/app/recurring/index.tsx
  "Income per month": "Einnahmen pro Monat",
  "Found in your bookings": "In deinen Buchungen gefunden",
  Status: "Status",
  "Nothing due in the next 30 days.": "In den nächsten 30 Tagen ist nichts fällig.",
  "since {date}": "seit {date}",
  "ended {date}": "beendet am {date}",
  // app/src/app/settings/accounts.tsx
  "Main account": "Hauptkonto",
  IBAN: "IBAN",
  "Optional. Bank sync and imports use it to match the account.":
    "Optional. Bank-Sync und Importe ordnen das Konto darüber zu.",
  "AT61 ...": "AT61 ...",
  "Its bookings stay in the tracker without an account.":
    "Die Buchungen bleiben ohne Konto im Tracker.",
  "Bank accounts, cards or cash. Bookings can be filtered by account.":
    "Bankkonten, Karten oder Bargeld. Buchungen lassen sich nach Konto filtern.",
  "No accounts yet.": "Noch keine Konten.",
  "Add account": "Konto hinzufügen",
  // app/src/app/settings/admin.tsx
  "Merchants updated on {updated} bookings": "Händler bei {updated} Buchungen aktualisiert",
  "Deleted {bookings} bookings and {series} series":
    "{bookings} Buchungen und {series} Serien gelöscht",
  "Merchants and logos": "Händler und Logos",
  "Finds the merchant and its logo for bookings that have none yet.":
    "Findet den Händler und sein Logo für Buchungen, die noch keinen haben.",
  "{done} of {total} bookings done, {remaining} left.":
    "{done} von {total} Buchungen erledigt, {remaining} übrig.",
  "Checking…": "Wird geprüft…",
  "All done": "Alles erledigt",
  "Find merchants": "Händler finden",
  "Delete all bookings": "Alle Buchungen löschen",
  "Removes every booking and recurring series of this tracker. This cannot be undone.":
    "Entfernt alle Buchungen und Serien dieses Trackers. Das lässt sich nicht rückgängig machen.",
  "Type “{name}” to confirm": "Gib zur Bestätigung „{name}“ ein",
  "Delete everything": "Alles löschen",
  // app/src/app/settings/ai.tsx
  Jev: "Jev",
  "Start fresh?": "Von vorn beginnen?",
  "Every automatic category is decided again, including ones you confirmed earlier. Your own rules stay.":
    "Jede automatische Kategorie wird neu entschieden, auch früher bestätigte. Deine eigenen Regeln bleiben.",
  "Categorize with AI": "Mit KI kategorisieren",
  "default model": "Standardmodell",
  "LiteLLM as fallback": "LiteLLM als Ersatz",
  "No provider can run. Pick Jev or LiteLLM below and add its key.":
    "Kein Anbieter kann laufen. Wähle unten Jev oder LiteLLM und füge den Schlüssel hinzu.",
  "Works · {latencyMs} ms": "Funktioniert · {latencyMs} ms",
  "Categorize all bookings": "Alle Buchungen kategorisieren",
  "Runs the rules and the AI over every booking you have not confirmed.":
    "Wendet Regeln und KI auf jede Buchung an, die du nicht bestätigt hast.",
  "Run now": "Jetzt starten",
  "Made when you correct a category. They win over the AI.":
    "Entstehen, wenn du eine Kategorie korrigierst. Sie haben Vorrang vor der KI.",
  "No rules yet.": "Noch keine Regeln.",
  "Delete rule for {merchantKey}": "Regel für {merchantKey} löschen",
  "Which AI answers first, and how.": "Welche KI zuerst antwortet und wie.",
  "Empty uses the server's default ({model}).": "Leer nutzt den Standard des Servers ({model}).",
  none: "keiner",
  "API key": "API-Schlüssel",
  "Stored key ends in {storedKey}. Leave empty to keep it.":
    "Der gespeicherte Schlüssel endet auf {storedKey}. Leer lassen, um ihn zu behalten.",
  "Empty uses the server's key.": "Leer nutzt den Schlüssel des Servers.",
  "Extra instructions": "Zusätzliche Anweisungen",
  "Added to the prompt, e.g. how to file supermarkets.":
    "Kommen zum Prompt dazu, z. B. wie Supermärkte einzuordnen sind.",
  "Available models": "Verfügbare Modelle",
  // app/src/app/settings/claude.tsx
  "{label} copied": "{label} kopiert",
  "Revoke {name}?": "{name} widerrufen?",
  "Anything using this token loses access right away.":
    "Alles, was dieses Token nutzt, verliert sofort den Zugriff.",
  "Connect Claude": "Claude verbinden",
  "Add Carrot Tracker as a custom connector in Claude with this address and a token. Claude can then read and add bookings in {name}.":
    "Füge Carrot Tracker in Claude mit dieser Adresse und einem Token als eigenen Connector hinzu. Claude kann dann Buchungen in {name} lesen und hinzufügen.",
  "this tracker": "diesem Tracker",
  "Copy the token now. It is not shown again.":
    "Kopiere das Token jetzt. Es wird nicht noch einmal angezeigt.",
  "Token name": "Name des Tokens",
  "Your tokens": "Deine Token",
  "No tokens yet.": "Noch keine Token.",
  // app/src/app/settings/tracker.tsx
  "Invitation sent to {email}": "Einladung an {email} gesendet",
  "They lose access to this tracker. Their bookings stay.":
    "Die Person verliert den Zugriff auf diesen Tracker. Ihre Buchungen bleiben.",
  "Member removed": "Mitglied entfernt",
  "Cancel the invitation to {email}?": "Einladung an {email} zurückziehen?",
  "Cancel invitation": "Einladung zurückziehen",
  "Invitation cancelled": "Einladung zurückgezogen",
  "Leave {name}?": "{name} verlassen?",
  "You lose access until the owner invites you again.":
    "Du verlierst den Zugriff, bis der Besitzer dich wieder einlädt.",
  Leave: "Verlassen",
  "You are the owner": "Du bist der Besitzer",
  "You are a member": "Du bist Mitglied",
  "As the owner you invite members, connect banks, set up AI categorization and manage the data of this tracker.":
    "Als Besitzer lädst du Mitglieder ein, verbindest Banken, richtest die KI-Kategorisierung ein und verwaltest die Daten dieses Trackers.",
  "{count} with access": "{count} mit Zugriff",
  "They get an email and join once they accept.":
    "Die Person bekommt eine E-Mail und ist dabei, sobald sie annimmt.",
  "Send invitation": "Einladung senden",
  "Pending · expires {date}": "Ausstehend · läuft am {date} ab",
  "Invitation sent again": "Einladung noch einmal gesendet",
  "Leave this tracker": "Diesen Tracker verlassen",
  // app/src/app/transaction/[id].tsx
  "This one": "Nur diese",
  Future: "Künftige",
  "Delete this transaction?": "Diese Buchung löschen?",
  "Someone in this tracker keeps this booking a surprise until {date}. Only they can change it until then.":
    "Jemand in diesem Tracker hält diese Buchung bis {date} als Überraschung geheim. Bis dahin kann nur diese Person sie ändern.",
  "Merchant: {name}": "Händler: {name}",
  "Needs review: the AI was not sure about this one.":
    "Zu prüfen: Die KI war sich hier nicht sicher.",
  "Apply to": "Anwenden auf",
  "This booking belongs to a recurring series.": "Diese Buchung gehört zu einer Serie.",
  "Bank text": "Text der Bank",
  // app/src/app/transaction/convert.tsx
  "Earlier bookings of it": "Frühere Buchungen davon",
  "No similar bookings found.": "Keine ähnlichen Buchungen gefunden.",
  "Link {description} on {date}": "{description} vom {date} verknüpfen",
  "Search other bookings": "Andere Buchungen suchen",
  "Find another booking": "Andere Buchung finden",
  "Nothing else found.": "Sonst nichts gefunden.",
  // app/src/app/trips/[id].tsx
  "The bookings stay in the tracker, only the trip goes.":
    "Die Buchungen bleiben im Tracker, nur die Reise wird gelöscht.",
  "Remove from trip": "Aus der Reise entfernen",
  "Nothing linked yet. Add the bookings of this trip.":
    "Noch nichts verknüpft. Füge die Buchungen dieser Reise hinzu.",
  // app/src/app/trips/index.tsx
  "Group the bookings of a journey to see what it cost.":
    "Bündle die Buchungen einer Reise, um zu sehen, was sie gekostet hat.",
  now: "jetzt",
  // src/lib/accountDeletion.ts
  "{name} is deleted with all its bookings.": "{name} wird mit allen Buchungen gelöscht.",
  "{name} stays, including your bookings. {newOwner} becomes the owner.":
    "{name} bleibt, auch mit deinen Buchungen. {newOwner} wird Besitzer.",
  "{name} stays for the other members, including your bookings.":
    "{name} bleibt für die anderen Mitglieder, auch mit deinen Buchungen.",
  // src/lib/navigation.ts, your account
  "Your account": "Dein Konto",
  "Deleting your account": "Dein Konto löschen",
  // src/pages/api/account/deletion.ts
  "That password is not right.": "Das Passwort stimmt nicht.",
  // src/components/react/settings/AccountSettings.tsx
  "Deletes the account {email} for good, with its bank connections and access tokens.":
    "Löscht das Konto {email} endgültig, mit seinen Bankverbindungen und Zugriffstoken.",
  "Delete account…": "Konto löschen…",
  "Delete your account?": "Dein Konto löschen?",
  "This cannot be undone. Enter your password to confirm.":
    "Das lässt sich nicht rückgängig machen. Gib zur Bestätigung dein Passwort ein.",
  // src/pages/delete-account.astro
  "Delete your account": "Dein Konto löschen",
  "How to delete your Carrot Tracker account, what is deleted with it and what stays.":
    "Wie du dein Konto bei Carrot Tracker löschst, was dabei gelöscht wird und was bleibt.",
  // app/src/app/settings/account.tsx
  "This cannot be undone.": "Das lässt sich nicht rückgängig machen.",
  "Your account is deleted.": "Dein Konto ist gelöscht.",
  "Enter your password to confirm.": "Gib zur Bestätigung dein Passwort ein.",
  "A tracker must keep at least one account": "Ein Tracker braucht mindestens ein Konto",
  // Demo mode, web and app
  "Try the demo": "Demo ansehen",
  "Sample data, no account needed.": "Beispieldaten, ganz ohne Konto.",
  "End demo": "Demo beenden",
  "Sample data": "Beispieldaten",
  "Sample data. Nothing you do here leaves this device.":
    "Beispieldaten. Nichts, was du hier tust, verlässt dieses Gerät.",
  "Not available in the demo. It works with your own account.":
    "In der Demo nicht verfügbar. Mit einem eigenen Konto geht das.",
  "This is the demo, so your message stays on this device.":
    "Das ist die Demo, deine Nachricht bleibt also auf diesem Gerät.",
  "Use the sample statement": "Beispielauszug verwenden",
  "Sample statement": "Beispielauszug",
  "The demo brings its own statement": "Die Demo bringt einen eigenen Auszug mit",
  // app/src/components/AnalyticsConsent.tsx and the More screen
  "Help improve Carrot Tracker?": "Hilfst du, Carrot Tracker besser zu machen?",
  "May we see which screens and features you use, for example that a bank was connected or a budget created? The data runs under a random number, stays on our own server and is never sold. Amounts, categories, merchants, banks, account names and your email are never included.":
    "Dürfen wir sehen, welche Seiten und Funktionen du nutzt, zum Beispiel dass eine Bank verbunden oder ein Budget angelegt wurde? Die Daten laufen unter einer Zufallsnummer, liegen nur auf unserem eigenen Server und werden nie verkauft. Beträge, Kategorien, Händler, Banken, Kontonamen und deine E-Mail-Adresse sind nie dabei.",
  "You can change this under More at any time.": "Du kannst das jederzeit unter Mehr ändern.",
  "No, thanks": "Nein, danke",
  "Yes, sure": "Ja, gern",
  "Share usage data": "Nutzungsdaten teilen",
  "Helps improve Carrot Tracker. Never amounts, names or banks.":
    "Hilft, Carrot Tracker besser zu machen. Nie Beträge, Namen oder Banken.",
  // app/src/components/AppUpdates.tsx
  "Update available": "Update verfügbar",
  "A new version of Carrot Tracker is ready.": "Eine neue Version von Carrot Tracker ist da.",
  Update: "Aktualisieren",
  Later: "Später",
  "Update ready": "Update bereit",
  "Downloading update": "Update wird geladen",
  "Installing update": "Update wird installiert",
  "Update failed": "Update fehlgeschlagen",
  Install: "Installieren",
};
