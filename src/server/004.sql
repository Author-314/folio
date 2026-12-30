ALTER TABLE designs ADD COLUMN target TEXT CHECK(target IN ('root','showroom'));
UPDATE designs SET target='root' WHERE chosen IS NOT NULL;
CREATE TRIGGER fixed_target BEFORE UPDATE OF target ON designs
WHEN OLD.target IS NOT NULL AND OLD.target IS NOT NEW.target
BEGIN
 SELECT RAISE(ABORT, 'Target is locked');
END;
PRAGMA user_version=4;
