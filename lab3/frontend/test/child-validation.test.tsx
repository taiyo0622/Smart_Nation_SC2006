import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "../src/api";
import { ChildProvider, useChildren } from "../src/contexts/ChildContext";
import { ChildrenPage } from "../src/pages/ChildrenPage";
const env = vi.hoisted(() => ({
  account: { account_id: "parent-a", role: "PARENT", status: "ACTIVE" },
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
let state: ReturnType<typeof useChildren>;
let records: {
  child_id: string;
  parent_id: string;
  name: string;
  level: string;
  subjects: string[];
}[];
function Probe() {
  state = useChildren();
  return null;
}
function Tree() {
  return (
    <MemoryRouter>
      <ChildProvider>
        <Probe />
        <ChildrenPage />
      </ChildProvider>
    </MemoryRouter>
  );
}
const writes = () =>
  env.api.request.mock.calls.filter(([, options]) => options?.method);
beforeEach(() => {
  env.account = { account_id: "parent-a", role: "PARENT", status: "ACTIVE" };
  records = [
    {
      child_id: "child-a",
      parent_id: "parent-a",
      name: "Saved child",
      level: "P4",
      subjects: ["MATHEMATICS", "SCIENCE"],
    },
  ];
  env.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (!options?.method) return structuredClone(records);
      if (options.method === "DELETE") {
        records = [];
        return;
      }
      const value = {
        ...records[0],
        ...JSON.parse(String(options.body)),
        child_id: "child-a",
      };
      records = [value];
      return value;
    });
});
afterEach(cleanup);
async function mount() {
  const tree = render(<Tree />);
  await screen.findByRole("heading", { name: "Saved child" });
  return tree;
}
it("shows adjacent accessible name and subjects errors, then clears corrected errors without a write", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Add child" }));
  fireEvent.change(screen.getByLabelText("Child's name"), {
    target: { value: "   " },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Mathematics" }));
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  const name = screen.getByLabelText("Child's name");
  expect(name.getAttribute("aria-invalid")).toBe("true");
  expect(
    document.getElementById(name.getAttribute("aria-describedby")!)
      ?.textContent,
  ).toContain("Enter your child's name");
  expect(screen.getByText("Choose at least one subject.")).toBeTruthy();
  expect(writes()).toHaveLength(0);
  fireEvent.change(name, { target: { value: "Corrected child" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Science" }));
  expect(name.getAttribute("aria-invalid")).toBe("false");
  expect(screen.queryByText("Choose at least one subject.")).toBeNull();
  expect(
    screen.queryByText("Check the highlighted child profile fields."),
  ).toBeNull();
});
it("keeps indexed server errors next to subjects and preserves the failed draft", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  env.api.request.mockRejectedValueOnce(
    new ApiError(422, "INVALID_INPUT", "Invalid subject", [
      { path: "subjects.1", message: "Choose a supported subject" },
    ]),
  );
  fireEvent.change(screen.getByLabelText("Child's name"), {
    target: { value: "Typed draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText("Choose a supported subject");
  expect(
    (screen.getByLabelText("Child's name") as HTMLInputElement).value,
  ).toBe("Typed draft");
  const group = screen.getByRole("group", {
    name: "Subjects · choose at least one",
  });
  expect(group.getAttribute("aria-invalid")).toBe("true");
  fireEvent.click(screen.getByRole("checkbox", { name: "Science" }));
  expect(screen.queryByText("Choose a supported subject")).toBeNull();
  expect(writes()).toHaveLength(1);
});
it("Cancel restores persisted child values and clears validation without saving", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Child's name"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Science" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(state.editor.draft).toEqual({
    name: "Saved child",
    level: "P4",
    subjects: ["MATHEMATICS", "SCIENCE"],
  });
  expect(writes()).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Add child" }));
  fireEvent.change(screen.getByLabelText("Child's name"), {
    target: { value: "New draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(state.editor.id).toBeNull();
  expect(state.editor.draft.name).toBe("");
  expect(writes()).toHaveLength(0);
});
it("retains general failure guidance and permits retry of the same valid draft", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  env.api.request.mockRejectedValueOnce(new Error("Temporary failure. Retry."));
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText("Temporary failure. Retry.");
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText("Child profile saved.");
  expect(writes()).toHaveLength(2);
});
it("a fallback for an unmapped server field does not permanently prevent retry", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  env.api.request.mockRejectedValueOnce(
    new ApiError(422, "INVALID_INPUT", "Review profile and retry", [
      { path: "unknown", message: "Unexpected field" },
    ]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText("Review profile and retry");
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText("Child profile saved.");
});
it("ignores pending save results after changing the authenticated account", async () => {
  const tree = await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  let finish!: (value: unknown) => void;
  env.api.request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  env.account = { account_id: "parent-b", role: "PARENT", status: "ACTIVE" };
  records = [];
  tree.rerender(<Tree />);
  await waitFor(() => expect(state.children).toHaveLength(0));
  await act(async () =>
    finish({
      child_id: "old",
      name: "Old actor",
      level: "P4",
      subjects: ["MATHEMATICS"],
    }),
  );
  expect(state.editor.draft.name).toBe("");
  expect(state.editor.message).toBe("");
  expect(state.children).toHaveLength(0);
});
it("deletion Cancel sends no request and confirmed deletion remains explicit", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete profile" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep profile" }));
  expect(writes()).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Delete profile" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
  await screen.findByText("Child profile and its preferences removed.");
  expect(writes()).toHaveLength(1);
  expect(writes()[0]![1].method).toBe("DELETE");
});

it("places a saved-preference subject conflict beside subjects and clears it when corrected", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Mathematics" }));
  env.api.request.mockRejectedValueOnce(
    new ApiError(
      409,
      "PREFERENCE_SUBJECT_CONFLICT",
      "Change the saved preference subject before removing it from this child",
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(
    "Change the saved preference subject before removing it from this child",
  );
  expect(
    screen
      .getByRole("group", { name: "Subjects · choose at least one" })
      .getAttribute("aria-invalid"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("checkbox", { name: "Mathematics" }));
  expect(
    screen.queryByText(
      "Change the saved preference subject before removing it from this child",
    ),
  ).toBeNull();
});

it("clears drafts and deletion confirmation on same-account suspension and ignores its late save", async () => {
  const tree = await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete profile" }));
  let finish!: (value: unknown) => void;
  env.api.request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  env.account = { ...env.account, status: "SUSPENDED" };
  tree.rerender(<Tree />);
  await waitFor(() => expect(state.children).toHaveLength(0));
  expect(screen.queryByRole("button", { name: "Confirm deletion" })).toBeNull();
  await act(async () =>
    finish({
      child_id: "child-a",
      name: "Old draft",
      level: "P4",
      subjects: ["MATHEMATICS"],
    }),
  );
  expect(state.editor.draft.name).toBe("");
  expect(state.editor.message).toBe("");
  const priorWrites = writes().length;
  await act(async () => state.editor.save());
  await act(async () => state.editor.remove("child-a"));
  expect(writes()).toHaveLength(priorWrites);
});

it("keeps the form closed until Add child or Edit, and leads a new child to preferences", async () => {
  await mount();
  expect(screen.queryByLabelText("Child's name")).toBeNull();
  expect(screen.getByRole("link", { name: "Search preferences" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Add child" }));
  fireEvent.change(screen.getByLabelText("Child's name"), {
    target: { value: "Second child" },
  });
  env.api.request.mockImplementationOnce(async () => ({
    child_id: "child-b",
    parent_id: "parent-a",
    name: "Second child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  }));
  records.push({
    child_id: "child-b",
    parent_id: "parent-a",
    name: "Second child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(
    await screen.findByRole("heading", { name: "Second child is saved" }),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Child's name")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Set Second child's preferences" }),
  ).toBeTruthy();
});
it("opens the form straight away for a parent with no children yet", async () => {
  records = [];
  render(<Tree />);
  expect(await screen.findByLabelText("Child's name")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
});
it("offers only primary subjects for primary levels and drops the rest when moving down", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(screen.queryByRole("checkbox", { name: "Chemistry" })).toBeNull();
  expect(screen.getByRole("checkbox", { name: "Chinese" })).toBeTruthy();
  expect(screen.getByText(/Primary levels take English/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Academic level"), {
    target: { value: "S3" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Chemistry" }));
  expect(state.editor.draft.subjects).toContain("CHEMISTRY");
  fireEvent.change(screen.getByLabelText("Academic level"), {
    target: { value: "P6" },
  });
  expect(state.editor.draft.subjects).toEqual(["MATHEMATICS", "SCIENCE"]);
  expect(screen.queryByRole("checkbox", { name: "Chemistry" })).toBeNull();
});
