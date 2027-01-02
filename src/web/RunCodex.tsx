import React, { useState } from "react";
import { FolderOpen, Play } from "lucide-react";
import { api } from "./api";

export function RunCodex({
  id,
  started,
}: {
  id: string;
  started: (id: string) => void;
}) {
  const [folder, select] = useState(""),
    [prompt, write] = useState(""),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  return (
    <form
      className="agent-setup"
      onSubmit={async (e) => {
        e.preventDefault();
        lock(true);
        try {
          const result = await api("codex", {
            id,
            folder: folder.trim(),
            prompt,
          });
          started(result.id);
        } catch (e) {
          fail(String(e));
          lock(false);
        }
      }}
    >
      <label>
        Git working folder
        <input
          required
          value={folder}
          onChange={(e) => select(e.target.value)}
          placeholder="Choose or paste a local folder path"
        />
      </label>
      <button
        className="soft"
        type="button"
        disabled={busy}
        onClick={async () => {
          try {
            const result = await api("checkout", {});
            if (result.folder) select(result.folder);
          } catch {
            fail("Paste the full folder path instead.");
          }
        }}
      >
        <FolderOpen /> Browse…
      </button>
      <label>
        Coding task
        <textarea
          rows={5}
          required
          maxLength={12000}
          value={prompt}
          placeholder="Describe the change and how to check it"
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <p>
        Uses your signed-in Codex CLI and plan. Codex can edit this folder and
        run commands with automatic approval review. Only choose a trusted
        project.
      </p>
      <p>
        Whichrev tracks commands and source file changes during this run. Review
        changes in Git before committing.
      </p>
      {error && <div role="alert">{error}</div>}
      <button
        className="primary"
        disabled={busy || !prompt.trim() || !folder.trim()}
      >
        <Play />
        {busy ? "Starting…" : "Start task"}
      </button>
    </form>
  );
}
