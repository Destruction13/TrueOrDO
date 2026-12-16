# Account modal

Routes: `/login` and `/register` when opened over a background route. Primary files: `src/AuthModalRoute.jsx`, `components/auth/AuthScreen.jsx`, `AuthScreenLight.css`, `AuthModalRoute.css`. Mode: Operate.

The user requested the same light PartyChaos styling for account modals on the home and games pages, with Google and Discord sign-in visible. Preserve the actual existing OAuth implementation.

The shared modal passes `appearance="light"`: warm-white card, navy text/action, mint inputs and tab track, lilac Discord control, original coral mark and self-hosted Dela/Nunito fonts. Desktop width is at most 460px. The panel scrolls within short screens and has 12px phone gutters. Existing standalone legacy authentication retains its default appearance.

Google and Discord appear above the email fields in login and registration. Provider links use the same configured API origin as other authentication requests. Unknown/pending configuration no longer hides both links; an explicit server `false` leaves the provider visible and disabled. Server-side OAuth availability and state/session validation remain authoritative.

The modal has an accessible heading, heading focus on open, Tab wrapping, Escape/outside/close dismissal and focus restoration. No account is created by opening or switching the form.

Validation: browser checks on home/catalogue, login/registration at desktop and phone sizes, provider hrefs, Tab/Shift+Tab wrapping, Escape dismissal/focus restoration; existing OAuth tests pass (11 tests with mocked upstream providers). Live Google/Discord account login is not verified: local `/api/auth/config` currently returns HTTP 500, and local server environment lacks enabled provider credentials. No secrets were changed.

Evidence is saved under `.impeccable/review/auth/`.
