ALTER TABLE project_documents ADD COLUMN live_state text
  CHECK (octet_length(live_state) <= 2097152);
ALTER TABLE document_presence ADD COLUMN caret text CHECK (octet_length(caret)<=2048);
