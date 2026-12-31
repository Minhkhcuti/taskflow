# Obsidian Glass II — Authentication UI

The public authentication scene uses a CSS-built pendant lamp, actual drag/tap
pull-cord interaction, and a translucent glass panel with refracted background
light, specular edges and layered input surfaces. No static photograph remains.

- The lamp is off on a fresh authentication screen. Pull the cord, tap its
  handle, or focus the native button and press Enter/Space to show the form.
- Turning the lamp off hides and disables the form without erasing values.
  The lamp is presentation only, not a security or authentication control.
- Google is initialized only after the form is first revealed; the Google
  provider's official button is still rendered with responsive width.
- Existing light/dark theme is respected once lit. On small screens the
  lamp sits above the form; reduced-motion and reduced-transparency preferences
  remain supported.
- Existing registration, Google linking, OTP, and recovery API contracts,
  database migrations and authenticated workspace are unchanged.

The visual direction is inspired by the supplied interactions and by
[Unslop](https://github.com/heydamir/unslop) and
[UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).
The pendant lamp, layout, color palette and code are original. No third-party
UI assets or skill scripts are bundled.

## Verification

Run `npm run build` in frontend. With Vite on port 5173, run:
```powershell
npm run test:e2e -- tests/auth-obsidian.spec.mjs tests/otp-ui.spec.mjs tests/password-recovery.spec.mjs
```

The tests use mocked authentication APIs and Google button rendering, not real
OAuth or SMTP. The admin and workspace E2E entry steps also pull the lamp cord
before interacting with authentication.

## V3: Crystal optics

The panel and input fields use a low-opacity tint and beveled edges. On browsers
supporting SVG backdrop filters, two size-adaptive, locally generated RG
displacement maps bend the background near the glass perimeter; text and controls
are not filtered. CSS blur and specular highlights serve as a fallback. The
reduced-transparency preference uses opaque surfaces. No external images,
dependencies, or authentication logic are introduced.

The official Google button is now below the email form and uses Google's pill
shape with the black or outlined provider theme depending on the selected mode.
The provider controls its own height and branding. No overlay or imitation button.

## Google generic button

Google's documented medium button does not render personalized account
details. TaskFlow requests the official pill-shaped medium button and
disables both One Tap and FedCM button auto-selection. Google still manages
the account chooser and sign-in/consent experience. The medium button is
shorter than the large one; no iframe manipulation is required.

Reference: https://developers.google.com/identity/gsi/web/guides/personalized-button

## V4: Sliding glass panel

Login and registration use one glass surface with a persistent, animated
switching pane on wide screens. Narrow screens retain the inline mode switch.
The lamp, verification steps and recovery routes are unchanged. Motion is
disabled when reduced motion is requested.

The Google button keeps its documented medium size to avoid account
personalization. Its embedding element uses a light color scheme to avoid a
white canvas from mismatched iframe color schemes. Uniform CSS zoom (where
supported) aligns the visible medium button with the 40px primary entry
action, using Google's outlined theme in dark mode and filled black in light
mode. Google controls its rendered branding and account selection; the
application does not overlay, crop or alter the hosted button document.
Verify the final appearance with a real Google session on the target browser.
