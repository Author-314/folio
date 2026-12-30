CREATE TABLE feedback_reports(report INTEGER PRIMARY KEY,repo TEXT REFERENCES repos,kind TEXT,body TEXT,url TEXT,date TEXT,verification TEXT,consent INTEGER,available INTEGER,UNIQUE(repo,kind,body,url));
CREATE TABLE research_runs(run INTEGER PRIMARY KEY,repo TEXT REFERENCES repos,adapter TEXT,status TEXT,inputs TEXT,error TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE findings(finding INTEGER PRIMARY KEY,run INTEGER REFERENCES research_runs,data TEXT);
CREATE TABLE proposal_versions(version INTEGER PRIMARY KEY,finding INTEGER REFERENCES findings,proposal TEXT,rank INTEGER);
CREATE TABLE proposal_decisions(version INTEGER PRIMARY KEY REFERENCES proposal_versions,actor TEXT REFERENCES actors,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE feedback_changes(version INTEGER PRIMARY KEY REFERENCES proposal_decisions,ref TEXT,checks TEXT,actor TEXT REFERENCES actors);
PRAGMA user_version=2;
