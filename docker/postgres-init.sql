-- Iso Studio keeps both engines in one database (iso-studio), each in its own schema:
--   isodraw    the Diagram engine   (DATABASE_URL     …/iso-studio?options=-c%20search_path%3Disodraw)
--   apiclient  the API engine       (API_DATABASE_URL …/iso-studio?options=-c%20search_path%3Dapiclient)
-- Both engines have tables of the same name (users, notifications, schema_migrations): they must never share a schema.
CREATE SCHEMA IF NOT EXISTS isodraw;
CREATE SCHEMA IF NOT EXISTS apiclient;
