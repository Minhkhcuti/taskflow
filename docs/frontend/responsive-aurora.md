# Responsive & Aurora Glass

- Theme button: day/night celestial switch with short transform animation; supports keyboard, aria-pressed, saved theme and initial OS preference. Dark mode extends the existing glass palette with restrained teal/violet gradients. No external images, packages, or continuous animation.
- The existing mobile navigation dialog becomes a side drawer below 1021px; native dialog focus and Escape behaviour remain intact.
- Header wraps on phones; active time tracking has a dedicated row. Project views use compact two-column navigation, and Kanban scrolls within its own region. Wide calendars, reports, spreadsheets and tables retain their internal scroll.
- The login lamp remains unchanged; its theme and quality controls are spaced apart. Document toolbar wraps while preserving the white page and separate viewer.
- Smooth/Detail preference and reduced-motion support are preserved. No API, authorization, migration or production environment changes.

## Local validation

Start the frontend, then run:
```powershell
npm run build
npx playwright test tests/dashboard.spec.mjs tests/admin-experience.spec.mjs tests/auth-obsidian.spec.mjs tests/documents.spec.mjs
```

In DevTools, verify both themes at widths 320, 360, 390, 768, 1024 and 1440. Check mobile navigation, project tabs, Kanban horizontal scrolling, active timer, notifications, document toolbar and Word reader. Check with real iOS Safari and Android Chrome before the final production release.
