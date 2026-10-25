import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useDiscovery } from "../contexts/DiscoveryContext";

/** Non-modal map chooser; paging and results remain provider-owned. */
export function DiscoveryClusterPanel() {
  const discovery = useDiscovery();
  const selection = discovery.clusterSelection;
  const panel = useRef<HTMLElement>(null),
    close = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!selection) return;
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    close.current?.focus();
  }, [selection?.group.id]);
  function dismiss() {
    discovery.closeCluster();
    if (trigger.current?.isConnected) trigger.current.focus();
    else
      panel.current?.parentElement?.querySelector<HTMLElement>(".map")?.focus();
  }
  const lastPage = useRef<string | null>(null);
  useEffect(() => {
    if (!selection) {
      lastPage.current = null;
      return;
    }
    if (selection.loading || selection.error) return;
    const page = `${selection.group.id}:${selection.offset}`;
    if (lastPage.current !== null && lastPage.current !== page) {
      if (panel.current) panel.current.scrollTop = 0;
      panel.current
        ?.querySelector<HTMLElement>(".discovery-centre-row")
        ?.focus();
    }
    lastPage.current = page;
  }, [
    selection?.group.id,
    selection?.offset,
    selection?.loading,
    selection?.error,
  ]);
  if (!selection) return null;
  return (
    <section
      className="discovery-cluster-panel"
      aria-label="Centres at this location"
      ref={panel}
      aria-busy={selection.loading}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <header>
        <h2>{selection.total} matching centres</h2>
        <button className="text-button" onClick={dismiss} ref={close}>
          Close
        </button>
      </header>
      <p>Select a centre to view its lessons.</p>
      {selection.loading ? (
        <p role="status">Loading centres…</p>
      ) : selection.error ? (
        <div role="alert">
          <p>{selection.error}</p>
          <button
            className="discovery-map-action"
            onClick={() =>
              void discovery.loadCluster(selection!.group, selection!.offset)
            }
          >
            Retry
          </button>
        </div>
      ) : (
        selection.items.map((item) => (
          <Link
            className="discovery-centre-row"
            key={item.id}
            to={`/centres/${item.id}`}
          >
            <span>
              <strong>{item.name}</strong>
              <small>{item.address}</small>
            </span>
            <span className="discovery-centre-row-action">View centre →</span>
          </Link>
        ))
      )}
      <footer>
        <button
          className="text-button"
          disabled={selection.loading || selection.offset === 0}
          onClick={() =>
            void discovery.loadCluster(
              selection!.group,
              Math.max(0, selection!.offset - 20),
            )
          }
        >
          Previous
        </button>
        <span>
          {selection.total
            ? `${selection.offset + 1}–${Math.min(selection.offset + 20, selection.total)}`
            : "0"}
        </span>
        <button
          className="text-button"
          disabled={selection.loading || !selection.hasMore}
          onClick={() =>
            void discovery.loadCluster(selection!.group, selection!.offset + 20)
          }
        >
          Next
        </button>
      </footer>
    </section>
  );
}
