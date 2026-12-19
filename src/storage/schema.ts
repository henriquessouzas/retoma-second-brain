/**
 * Cada migração roda uma vez, em ordem. Depois de publicada, uma migração não
 * muda: alterações entram como uma nova no fim da lista.
 */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE projects (
     slug TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE TABLE notes (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     title TEXT NOT NULL,
     content TEXT NOT NULL,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL,
     version INTEGER NOT NULL,
     updated_at TEXT NOT NULL,
     updated_by TEXT NOT NULL
   );
   CREATE INDEX notes_by_project ON notes (project, updated_at);`,
  `CREATE TABLE contexts (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     goal TEXT NOT NULL,
     pending TEXT NOT NULL,
     next_step TEXT NOT NULL,
     details TEXT,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE INDEX contexts_by_project ON contexts (project, created_at);`,
  `CREATE TABLE decisions (
     id TEXT PRIMARY KEY,
     project TEXT NOT NULL REFERENCES projects (slug),
     title TEXT NOT NULL,
     reason TEXT NOT NULL,
     source TEXT NOT NULL,
     created_at TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('active', 'superseded')),
     superseded_by TEXT REFERENCES decisions (id),
     superseded_at TEXT,
     CHECK ((status = 'active') = (superseded_by IS NULL AND superseded_at IS NULL))
   );
   CREATE INDEX decisions_by_project ON decisions (project, status, created_at);`,
  `CREATE TABLE note_revisions (
     note_id TEXT NOT NULL REFERENCES notes (id),
     version INTEGER NOT NULL,
     title TEXT NOT NULL,
     content TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     updated_by TEXT NOT NULL,
     PRIMARY KEY (note_id, version)
   );`,
  // Índice da busca. Os gatilhos rodam na mesma transação da gravação, então ele nunca fica atrasado.
  `CREATE VIRTUAL TABLE items_fts USING fts5(
     id UNINDEXED, project UNINDEXED, kind UNINDEXED, title, body,
     tokenize = 'unicode61 remove_diacritics 2'
   );
   CREATE TRIGGER contexts_fts_insert AFTER INSERT ON contexts BEGIN
     INSERT INTO items_fts (id, project, kind, title, body) VALUES (
       NEW.id, NEW.project, 'context', NEW.goal,
       concat_ws(char(10), NEW.next_step, (SELECT group_concat(value, char(10)) FROM json_each(NEW.pending)), NEW.details)
     );
   END;
   CREATE TRIGGER decisions_fts_insert AFTER INSERT ON decisions BEGIN
     INSERT INTO items_fts (id, project, kind, title, body)
     VALUES (NEW.id, NEW.project, 'decision', NEW.title, NEW.reason);
   END;
   CREATE TRIGGER notes_fts_insert AFTER INSERT ON notes BEGIN
     INSERT INTO items_fts (id, project, kind, title, body)
     VALUES (NEW.id, NEW.project, 'note', NEW.title, NEW.content);
   END;
   CREATE TRIGGER notes_fts_update AFTER UPDATE OF title, content ON notes BEGIN
     UPDATE items_fts SET title = NEW.title, body = NEW.content WHERE id = NEW.id;
   END;
   INSERT INTO items_fts (id, project, kind, title, body)
     SELECT id, project, 'context', goal,
       concat_ws(char(10), next_step, (SELECT group_concat(value, char(10)) FROM json_each(pending)), details)
     FROM contexts
     UNION ALL SELECT id, project, 'decision', title, reason FROM decisions
     UNION ALL SELECT id, project, 'note', title, content FROM notes;`,
  `ALTER TABLE projects ADD COLUMN location TEXT;`,
];

export function migrate(sql: SqlStorage): void {
  sql.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)");
  const applied = sql.exec<{ n: number }>("SELECT count(*) AS n FROM schema_migrations").one().n;
  MIGRATIONS.slice(applied).forEach((statement, index) => {
    sql.exec(statement);
    sql.exec("INSERT INTO schema_migrations (version) VALUES (?)", applied + index + 1);
  });
}
