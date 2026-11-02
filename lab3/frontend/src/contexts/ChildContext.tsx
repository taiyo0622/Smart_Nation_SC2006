import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import { ApiError } from "../api";
import { childData } from "../../../src/domain/validation";
import type { ChildProfile } from "../types";

type ChildDraft = Pick<ChildProfile, "name" | "level" | "subjects">;
const blankChild = (): ChildDraft => ({
  name: "",
  level: "P4",
  subjects: ["MATHEMATICS"],
});
interface ChildEditor {
  id: string | null;
  draft: ChildDraft;
  fields: Record<string, string>;
  error: string;
  message: string;
  busy: boolean;
  begin(child?: ChildProfile): void;
  change(draft: ChildDraft): void;
  cancel(): void;
  /** Resolves true once the profile is saved. */
  save(): Promise<boolean>;
  remove(id: string): Promise<boolean>;
}
interface ChildContextValue {
  editor: ChildEditor;
  children: ChildProfile[];
  selected: ChildProfile | null;
  select(id: string): void;
  reload(): Promise<void>;
  error: string;
  /** True once the child list has loaded (or failed) for the current account. */
  loaded?: boolean;
}
export interface ChildProviderProps {
  children: ReactNode;
}
const Context = createContext<ChildContextValue | undefined>(undefined);

/** Shared selected-child context; private profiles are cleared when the actor changes. */
export function ChildProvider({ children: content }: ChildProviderProps) {
  const { account, api } = useAuth();
  const [children, setChildren] = useState<ChildProfile[]>([]),
    [selectedId, select] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const version = useRef(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ChildDraft>(blankChild);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [editorError, setEditorError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false),
    editorEpoch = useRef(0);
  const validationActive = useRef(false);
  const serverFields = useRef<Record<string, string>>({});
  const validationMessage = "Check the highlighted child profile fields.";
  function localFields(value: ChildDraft) {
    const parsed = childData.safeParse(value);
    return parsed.success
      ? {}
      : Object.fromEntries(
          parsed.error.issues.map((issue) => [
            issue.path.join("."),
            issue.path[0] === "name" && !value.name.trim()
              ? "Enter your child's name."
              : issue.path[0] === "subjects" && !value.subjects.length
                ? "Choose at least one subject."
                : issue.message,
          ]),
        );
  }
  function begin(child?: ChildProfile) {
    if (active.current) return;
    ++editorEpoch.current;
    setEditingId(child?.child_id ?? null);
    setDraft(
      child
        ? {
            name: child.name,
            level: child.level,
            subjects: [...child.subjects],
          }
        : blankChild(),
    );
    setFields({});
    serverFields.current = {};
    validationActive.current = false;
    setEditorError("");
    setMessage("");
  }
  function change(value: ChildDraft) {
    if (active.current) return;
    if (validationActive.current) {
      for (const path of Object.keys(serverFields.current)) {
        const key = path.split(".")[0] as keyof ChildDraft;
        if (JSON.stringify(draft[key]) !== JSON.stringify(value[key]))
          delete serverFields.current[path];
      }
      const next = { ...serverFields.current, ...localFields(value) };
      setFields(next);
      setEditorError((current) =>
        current === validationMessage && !Object.keys(next).length
          ? ""
          : current,
      );
    }
    setDraft(value);
    setMessage("");
  }
  function cancel() {
    begin(children.find((child) => child.child_id === editingId));
  }
  async function save(): Promise<boolean> {
    if (active.current) return false;
    if (account?.role !== "PARENT" || account.status !== "ACTIVE") {
      setEditorError(
        "An active Parent account is required to edit child profiles.",
      );
      return false;
    }
    validationActive.current = true;
    const errors = localFields(draft);
    serverFields.current = {};
    setFields(errors);
    setMessage("");
    if (Object.keys(errors).length) {
      setEditorError(validationMessage);
      return false;
    }
    const current = ++editorEpoch.current;
    active.current = true;
    setBusy(true);
    setEditorError("");
    try {
      const child = await api.request<ChildProfile>(
        `/children${editingId ? `/${editingId}` : ""}`,
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify(childData.parse(draft)),
        },
        true,
      );
      if (current !== editorEpoch.current) return false;
      setChildren((previous) => [
        ...previous.filter((item) => item.child_id !== child.child_id),
        child,
      ]);
      await reload();
      if (current !== editorEpoch.current) return false;
      select(child.child_id);
      setEditingId(child.child_id);
      setDraft({
        name: child.name,
        level: child.level,
        subjects: [...child.subjects],
      });
      setFields({});
      serverFields.current = {};
      validationActive.current = false;
      setMessage("Child profile saved.");
      return true;
    } catch (failure) {
      if (current !== editorEpoch.current) return false;
      const incoming =
        failure instanceof ApiError
          ? Object.fromEntries(
              failure.fields.map((field) => [field.path, field.message]),
            )
          : {};
      if (
        failure instanceof ApiError &&
        failure.code === "PREFERENCE_SUBJECT_CONFLICT"
      )
        incoming.subjects = failure.message;
      serverFields.current = incoming;
      setFields(incoming);
      const mapped =
        Object.keys(incoming).length > 0 &&
        Object.keys(incoming).every((path) =>
          ["name", "level", "subjects"].includes(path.split(".")[0]!),
        );
      setEditorError(
        mapped
          ? validationMessage
          : failure instanceof Error
            ? failure.message
            : "Unable to save profile",
      );
      return false;
    } finally {
      if (current === editorEpoch.current) {
        active.current = false;
        setBusy(false);
      }
    }
  }
  async function remove(id: string) {
    if (active.current) return false;
    if (account?.role !== "PARENT" || account.status !== "ACTIVE") {
      setEditorError(
        "An active Parent account is required to edit child profiles.",
      );
      return false;
    }
    const current = ++editorEpoch.current;
    active.current = true;
    setBusy(true);
    setEditorError("");
    setMessage("");
    try {
      await api.request(
        `/children/${id}`,
        { method: "DELETE", body: JSON.stringify({ confirmed: true }) },
        true,
      );
      if (current !== editorEpoch.current) return false;
      setChildren((previous) =>
        previous.filter((child) => child.child_id !== id),
      );
      await reload();
      if (current !== editorEpoch.current) return false;
      active.current = false;
      begin();
      setMessage("Child profile and its preferences removed.");
      setBusy(false);
      return true;
    } catch (failure) {
      if (current === editorEpoch.current)
        setEditorError(
          failure instanceof Error
            ? failure.message
            : "Unable to remove profile",
        );
      return false;
    } finally {
      if (current === editorEpoch.current) {
        active.current = false;
        setBusy(false);
      }
    }
  }
  async function reload() {
    const current = ++version.current;
    if (account?.role !== "PARENT" || account.status !== "ACTIVE") {
      setChildren([]);
      select("");
      setError("");
      return;
    }
    try {
      const response = await api.request<ChildProfile[]>("/children", {}, true);
      if (current === version.current) {
        setChildren(response);
        setError("");
        setLoaded(true);
      }
    } catch (failure) {
      if (current === version.current) {
        setError(
          failure instanceof Error ? failure.message : "Cannot load profiles",
        );
        setLoaded(true);
      }
    }
  }
  useEffect(() => {
    ++editorEpoch.current;
    active.current = false;
    setBusy(false);
    begin();
    setChildren([]);
    setLoaded(false);
    select("");
    void reload();
    return () => {
      ++version.current;
      ++editorEpoch.current;
    };
  }, [account?.account_id, account?.role, account?.status]);
  const selected =
    children.find((child) => child.child_id === selectedId) ??
    children[0] ??
    null;
  return (
    <Context.Provider
      value={{
        children,
        selected,
        select,
        reload,
        error,
        loaded,
        editor: {
          id: editingId,
          draft,
          fields,
          error: editorError,
          message,
          busy,
          begin,
          change,
          cancel,
          save,
          remove,
        },
      }}
    >
      {content}
    </Context.Provider>
  );
}
export function useChildren(): ChildContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useChildren must be inside ChildProvider");
  return value;
}
/** Like useChildren, but null outside the provider (e.g. isolated screens/tests). */
export function useOptionalChildren(): ChildContextValue | null {
  return useContext(Context) ?? null;
}
