CREATE TABLE document_presence (
    document_id bigint REFERENCES project_documents ON DELETE CASCADE,
    actor bigint REFERENCES users ON DELETE CASCADE,
    seen_at timestamptz NOT NULL,
    typing_until timestamptz NOT NULL,
    PRIMARY KEY(document_id,actor)
);

CREATE TABLE document_revisions (
    document_id bigint REFERENCES project_documents ON DELETE CASCADE,
    version bigint NOT NULL,
    actor bigint REFERENCES users ON DELETE SET NULL,
    changed_at timestamptz NOT NULL,
    action text NOT NULL,
    title text NOT NULL,
    content text NOT NULL,
    PRIMARY KEY(document_id,version)
);
INSERT INTO document_revisions
SELECT id,version,updated_by,updated_at,'BASE',title,content FROM project_documents;

CREATE FUNCTION tf_document_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text;
BEGIN
    IF TG_OP='INSERT' THEN kind := 'CREATE';
    ELSIF NEW.version=OLD.version THEN RETURN NEW;
    ELSIF NEW.archived<>OLD.archived THEN kind := CASE WHEN NEW.archived THEN 'ARCHIVE' ELSE 'RESTORE' END;
    ELSIF NEW.title<>OLD.title THEN kind := CASE WHEN NEW.content<>OLD.content THEN 'BOTH' ELSE 'RENAME' END;
    ELSE kind := 'EDIT';
    END IF;
    INSERT INTO document_revisions VALUES(NEW.id,NEW.version,NEW.updated_by,NEW.updated_at,kind,NEW.title,NEW.content);
    RETURN NEW;
END $$;
CREATE TRIGGER document_revision AFTER INSERT OR UPDATE ON project_documents
FOR EACH ROW EXECUTE FUNCTION tf_document_revision();
