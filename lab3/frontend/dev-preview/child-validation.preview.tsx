import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { useEffect } from "react";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { ChildProvider, useChildren } from "../src/contexts/ChildContext";
import { ChildrenPage } from "../src/pages/ChildrenPage";
import { TimeInput } from "../src/components/TimeInput";
import { ApiError } from "../src/api";
import { timeRange } from "../src/timeDisplay";
import "../src/styles.css";
import "../src/styles.child-editor.css";
const state = new URLSearchParams(location.search).get("state");
let records = [
  {
    child_id: "demo-child",
    parent_id: "demo-parent",
    name: "Demo child",
    level: "P4",
    subjects: ["MATHEMATICS", "SCIENCE"],
  },
];
let writes = 0;
const api = {
  async request(path: string, options?: RequestInit) {
    if (!options?.method) return structuredClone(records);
    writes++;
    if (state === "loading") return new Promise(() => {});
    if (state === "error")
      throw new ApiError(
        503,
        "DEMO_FAILURE",
        "Synthetic save failure. Retry or cancel your edits.",
      );
    if (state === "server")
      throw new ApiError(400, "VALIDATION_FAILED", "Review subjects", [
        {
          path: "subjects.1",
          message: "Synthetic subject error: choose a supported subject.",
        },
      ]);
    if (options.method === "DELETE") {
      records = [];
      return;
    }
    const saved = {
      ...records[0],
      ...JSON.parse(String(options.body)),
      child_id: "demo-child",
    };
    records = [saved];
    return saved;
  },
};
function Preview() {
  const child = useChildren();
  useEffect(() => {
    if (
      child.children.length &&
      state &&
      ["loading", "error", "server", "success"].includes(state)
    ) {
      child.editor.begin(child.children[0]);
    }
  }, [child.children.length]);
  return (
    <main className="main-container">
      <p>
        Synthetic T11 preview · fictional child · no account, database or
        provider requests.
      </p>
      <ChildrenPage />
      <p aria-label="Synthetic write count">Synthetic writes: {writes}</p>
      <section className="panel">
        <h2>Singapore time display</h2>
        <p>{timeRange("00:00:00", "12:00:00")}</p>
        <label>
          Time editor
          <TimeInput aria-label="Time editor" defaultValue="16:30" />
        </label>
      </section>
      <section
        className="panel child-state-demo"
        aria-label="Child control states"
      >
        <h2>Control states</h2>
        {[
          "default",
          "hover",
          "focus",
          "active",
          "disabled",
          "loading",
          "error",
          "success",
        ].map((value) => (
          <div key={value}>
            <p>{value}</p>
            <button
              className={`is-${value}`}
              aria-label={`Example ${value} state`}
              disabled={value === "disabled" || value === "loading"}
              aria-busy={value === "loading"}
            >
              {value === "loading"
                ? "Saving…"
                : value === "error"
                  ? "Retry save"
                  : value === "success"
                    ? "Saved"
                    : "Save profile"}
            </button>
            {value === "error" && (
              <p className="field-error">Check the highlighted fields.</p>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <AuthPreviewContext.Provider
    value={
      {
        api,
        account: {
          account_id: "demo-parent",
          role: "PARENT",
          status: "ACTIVE",
        },
        loading: false,
      } as never
    }
  >
    <MemoryRouter>
      <ChildProvider>
        <Preview />
      </ChildProvider>
    </MemoryRouter>
  </AuthPreviewContext.Provider>,
);
