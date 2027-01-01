# Advanced Search & Global Command Palette

Open **Tìm nhanh** or Ctrl/Cmd+K from the workspace interface. Navigation and creation commands are instant; enter at least two characters for authenticated search across every accessible workspace. Choose a type, optionally a workspace, and for tasks choose status, priority, or tasks assigned to you. Use Arrow Up/Down, Enter and Escape; pages include at most 20 server results. File and comment results open their parent task (not direct downloads or a comment anchor).

## Backend
`GET /api/v1/search?q=do%20an&type=ALL&page=0&size=20`

- Types: ALL / WORKSPACE / PROJECT / TASK / FILE / COMMENT.
- Optional workspaceId; for TASK only: status, priority, mine=true.
- Query 2–120 characters, size 1–30, zero-based page 0–50.
- Search workspace/project names and descriptions, task titles and descriptions, attachment filenames, and visible comment text. Case and Vietnamese accents are ignored; all words must match. Exact titles, prefix titles, title substrings and then body matches rank first. Recency and stable type/id break ties.
- SQL binds all parameters, treats wildcard characters literally, and excludes soft-deleted tasks/comments. Owner/Admin can see their workspace projects; MEMBER must also belong to the project. System administrator role is not a bypass. Unauthorized workspace scopes return empty results.
- V9 adds only a UTF-8 normalization function; no extension required. It does not rewrite stored data. Queries scan authorized rows, using existing relationship indexes; no claim of indexed substring performance for huge datasets.
- No persistent client search history or query cache; debounced requests are aborted when superseded. Server sends Cache-Control: no-store. As with any live offset pagination, concurrent changes can shift results between pages. No indexing of attachment contents.

## Verify
After restarting the backend, check Flyway V9 and run `npm run build` in frontend. With backend running against disposable dev data and local Mailpit, run `python backend/scripts/test-search.py` from the root. The script creates test accounts/data. For isolated browser testing run frontend dev/preview at localhost:5173, then `npx playwright test tests/search.spec.mjs tests/dashboard.spec.mjs` in frontend.

Manual: search without Vietnamese accents, select filters, open a task in a different workspace, verify member cannot see a private project, switch light/dark, and test keyboard and mobile. Search uses the existing smooth/detail glass design; no per-result blur.
