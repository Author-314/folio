ALTER TABLE task_events ADD COLUMN project TEXT REFERENCES designs(id);
ALTER TABLE task_events ADD COLUMN rev INTEGER;
UPDATE task_events SET (project,rev) = (
  SELECT a.id,a.rev FROM implementation_tasks t JOIN approvals a USING(approval)
  WHERE t.task=task_events.task
);
CREATE INDEX project_events ON task_events(project);

-- Keep the original approval audit. Only the live annotations roll off.
CREATE TRIGGER trim_activity AFTER INSERT ON task_events
WHEN NEW.status IN ('draft','changed','testing','passed','failed')
BEGIN
  DELETE FROM task_events WHERE rowid IN (
    SELECT rowid FROM task_events WHERE project=NEW.project
    AND status IN ('draft','changed','testing','passed','failed')
    ORDER BY rowid DESC LIMIT -1 OFFSET 40
  );
END;
PRAGMA user_version=5;
