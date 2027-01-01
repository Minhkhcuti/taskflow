# Workspace Studio — navigation, documents, file preview

## Project navigation
The 12 project views are now grouped into six controls:
- Board, List
- Planning: Calendar, Timeline, Gantt, Milestones
- Documents, Files
- Tools: Activity, Automation, Recurring, Trash (workspace owner/admin only)

Existing `?view=` routes still work. The task filter and board request are disabled
on the document surface. Menus close outside, on selection or Escape.

## Documents
Each project has a native document library and an original TaskFlow editor.
Create a document, edit its title and text, use the formatting toolbar, paste
plain text, insert a basic 3×2 table, and use undo/redo. Changes autosave after
a short pause; Ctrl+S and the Save button are also available. Save failure keeps
the current draft visible; a 409 conflict requires explicit reload or export of
the local draft. Navigation prompts cover the editor's back button, app links
and project navigation; browser unload warns when dirty. Browser-only contentEditable
commands are used without third-party runtime dependencies. Test on Chrome/Edge.

Documents support title search, archive/restore, HTML download, genuine DOCX
export (from the saved revision), and print/save PDF through the browser.
The DOCX writer preserves basic text, headings, alignment, emphasis, color,
lists (as text markers) and simple tables. It is not a full Microsoft Word
layout engine. The editor is not real-time simultaneous co-authoring (no
CRDT/OT); version checking prevents silent overwrites. No permanent delete
through the editor. Each project supports up to 200 documents including
archived, each up to 256 KiB of markup.

## File preview
Both task attachments and project files can preview PNG/JPEG, TXT/CSV, DOCX
text and sandboxed PDF. Browser PDF viewers may refuse sandboxed embedding;
download remains available. DOCX preview extracts plain text from
word/document.xml (bounded ZIP/XML parsing; no relationships or macros).
From project files, create a separate editable native document from previewed
DOCX/TXT text without changing the source attachment. Word formatting is not
imported. XLSX and PPTX remain downloadable; arbitrary uploads are never
rendered as HTML on the authenticated origin.

## Backend and data
Migration V18 adds project_documents, a collaboration revision trigger and
lifecycle audit triggers. Document bodies are never copied into activity logs.
All APIs use the existing ProjectAccess checks; workspace administrators and
project members may read, active project participants may create/update,
only workspace administrators may archive/restore. Archived projects/workspaces
and archived documents are read-only. The server validates XHTML with a strict
tag/style allowlist and XML external-entity protection, then stores canonical
markup. Every change checks the last version. Backup ZIP includes
data/project_documents.json; actual PostgreSQL backup includes this table too.
Do not run SQL manually; Flyway migrates at startup.

## Checks
- `cd frontend && npm ci && npm run build`
- With Vite on port 5173: `npx playwright test tests/documents.spec.mjs tests/files.spec.mjs tests/schedule.spec.mjs tests/planning.spec.mjs`
- `cd backend && .\\mvnw.cmd -Dtest=DocumentMarkupTest test`
- `python backend/scripts/test-documents.py` from repo root only on DEV with
  test email verification/Mailpit; creates test data, not for production.
- Verify that a new document survives reload, bold/align/table persist,
  DOCX opens in Word, PDF print, old tabs still accessible, and project
  member without access cannot read documents.
