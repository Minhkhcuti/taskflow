# Smooth scene transitions

Theme changes use a short native View Transition snapshot when supported, with a
lightweight CSS fallback. The existing theme state, storage, meta color, and
celestial button remain intact. Reduced motion skips visual transitions.

Workspace routes and project tabs use an interruptible 260ms entrance without
remounting components. Query refreshes and initial mounts do not animate.
The sidebar and header are not part of the route animation. Mobile navigation
and project dropdowns use short entrance animations.

Test both theme directions, fast repeated toggles, tab switching while data
loads, document editing, and reduced-motion on mobile and desktop. Run
`npm run build` before committing.
