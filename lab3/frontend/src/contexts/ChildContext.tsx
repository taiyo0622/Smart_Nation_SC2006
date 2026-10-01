import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import type { ChildProfile } from "../types";

interface ChildContextValue {
  children: ChildProfile[];
  selected: ChildProfile | null;
  select(id: string): void;
  reload(): Promise<void>;
  error: string;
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
  const version = useRef(0);
  async function reload() {
    const current = ++version.current;
    if (account?.role !== "PARENT") {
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
      }
    } catch (failure) {
      if (current === version.current)
        setError(
          failure instanceof Error ? failure.message : "Cannot load profiles",
        );
    }
  }
  useEffect(() => {
    setChildren([]);
    select("");
    void reload();
    return () => {
      ++version.current;
    };
  }, [account?.account_id, account?.role]);
  const selected =
    children.find((child) => child.child_id === selectedId) ??
    children[0] ??
    null;
  return (
    <Context.Provider value={{ children, selected, select, reload, error }}>
      {content}
    </Context.Provider>
  );
}
export function useChildren(): ChildContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useChildren must be inside ChildProvider");
  return value;
}
