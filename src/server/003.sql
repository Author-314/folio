CREATE TABLE reviewer_sessions (
  digest TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  repo TEXT NOT NULL,
  expires INTEGER NOT NULL,
  FOREIGN KEY (actor, repo) REFERENCES repo_access(actor, repo) ON DELETE CASCADE
) STRICT;
CREATE INDEX session_expiry ON reviewer_sessions(expires);
CREATE TRIGGER revoke_sessions AFTER UPDATE OF secret, role ON actors
BEGIN
  DELETE FROM reviewer_sessions WHERE actor = NEW.actor;
END;

CREATE INDEX edits_between_revisions ON design_edits(id, rev);
CREATE INDEX designs_by_repo ON designs(repo, id);
CREATE INDEX reports_by_repo ON feedback_reports(repo, available, consent);

CREATE TRIGGER design_identity BEFORE UPDATE OF repo, chosen ON designs
WHEN OLD.repo IS NOT NEW.repo OR (OLD.chosen IS NOT NULL AND OLD.chosen IS NOT NEW.chosen)
BEGIN
  SELECT RAISE(ABORT, 'Implementation target is immutable');
END;

CREATE TRIGGER task_transition BEFORE UPDATE ON implementation_tasks
WHEN NOT (
  (OLD.status = 'queued' AND NEW.status = 'claimed' AND NEW.claimant IS NOT NULL)
  OR (OLD.status = 'queued' AND NEW.status = 'superseded' AND NEW.claimant IS NULL)
  OR (OLD.status = 'claimed' AND NEW.status IN ('completed','blocked','superseded')
      AND OLD.claimant IS NEW.claimant)
) OR OLD.approval IS NOT NEW.approval OR OLD.repo IS NOT NEW.repo
  OR OLD.prior IS NOT NEW.prior OR OLD.mode IS NOT NEW.mode OR OLD.task IS NOT NEW.task
BEGIN
  SELECT RAISE(ABORT, 'Invalid task transition');
END;

CREATE TRIGGER receipt_requires_active_claim BEFORE INSERT ON build_receipts
WHEN NOT EXISTS (
  SELECT 1 FROM implementation_tasks t
  JOIN approvals a USING(approval)
  JOIN designs d ON d.id = a.id AND d.currentApproval = a.approval
  WHERE t.task = NEW.task AND t.status = 'claimed' AND t.prior IS d.currentReceipt
    AND a.rev = json_extract(NEW.build, '$.rev') AND a.variant = d.chosen AND d.repo = t.repo
)
BEGIN
  SELECT RAISE(ABORT, 'Receipt does not match active claim');
END;
PRAGMA user_version=3;
