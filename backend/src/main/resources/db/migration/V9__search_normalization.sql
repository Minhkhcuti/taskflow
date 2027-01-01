-- No extensions or elevated database privileges required. PostgreSQL UTF-8.
-- Normalize both composed and decomposed Vietnamese, including đ/Đ.
CREATE FUNCTION tf_search_normalize(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT btrim(regexp_replace(
        lower(translate(regexp_replace(normalize(value, NFD), U&'[\0300-\036f]', '', 'g'), 'đĐ', 'dD')),
        '[[:space:]]+', ' ', 'g'))
$$;
