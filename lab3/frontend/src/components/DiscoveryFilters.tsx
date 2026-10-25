import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { label } from "../api";
import { levels, regions, subjects } from "../types";

/**
 * Non-modal, on-demand filters. Shared drafts and address candidates stay in
 * DiscoveryContext; only this section's visibility is local presentation state.
 * Escape/close restores trigger focus. The section stays open during map/radius
 * interactions in a desktop rail (below the map on small screens), so no map
 * controls are obscured and expanding filters never pushes the map down.
 */
export function DiscoveryFilters() {
  const { account } = useAuth(),
    discovery = useDiscovery();
  const { filters, setFilters } = discovery;
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const count = Object.values(filters).filter(Boolean).length;
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLInputElement>("input")?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="explorer-filter-wrap">
      <button
        type="button"
        className="explorer-filter-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-controls="discovery-filters"
        onClick={() => {
          if (!open) discovery.closeCluster();
          setOpen((value) => !value);
        }}
      >
        <SlidersHorizontal size={17} /> Filters{" "}
        {count > 0 && <span className="filter-count">{count}</span>}
      </button>
      {open && (
        <section
          id="discovery-filters"
          className="filter-panel explorer-filter-panel"
          aria-label="Search filters"
          ref={panel}
        >
          <div className="panel-title">
            <SlidersHorizontal size={18} />
            <h2>Search filters</h2>
            <button
              type="button"
              className="filter-close icon-button"
              aria-label="Close filters"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void discovery.search();
            }}
          >
            <label>
              Centre search <span className="optional">Optional</span>
              <input
                value={filters.keyword}
                maxLength={160}
                placeholder="e.g. learning"
                aria-describedby="centre-keyword-help"
                onChange={(event) =>
                  setFilters({ ...filters, keyword: event.target.value })
                }
              />
              <span id="centre-keyword-help" className="discovery-field-help">
                Search available centres by name, address or postal code.
              </span>
            </label>
            <details className="discovery-origin-options">
              <summary>Move search area (optional)</summary>
              <label>
                Place or Singapore postal code
                <input
                  value={filters.location}
                  maxLength={160}
                  placeholder="Try Toa Payoh or 310008"
                  onChange={(event) =>
                    setFilters({ ...filters, location: event.target.value })
                  }
                />
              </label>
              <button
                type="button"
                className="text-button full"
                onClick={() => void discovery.locate()}
                disabled={discovery.busy}
              >
                Find search-area address
              </button>
            </details>
            <div className="field-pair">
              <label>
                Academic level
                <select
                  value={filters.level}
                  onChange={(event) =>
                    setFilters({ ...filters, level: event.target.value })
                  }
                >
                  <option value="">All levels</option>
                  {levels.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label>
                Subject
                <select
                  value={filters.subject}
                  onChange={(event) =>
                    setFilters({ ...filters, subject: event.target.value })
                  }
                >
                  <option value="">All subjects</option>
                  {subjects.map((value) => (
                    <option value={value} key={value}>
                      {label(value)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Region
              <select
                value={filters.region}
                onChange={(event) =>
                  setFilters({ ...filters, region: event.target.value })
                }
              >
                <option value="">All regions</option>
                {regions.map((value) => (
                  <option value={value} key={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Maximum hourly fee <span className="optional">SGD/hour</span>
              <input
                type="number"
                min="0"
                max="100000"
                step="1"
                placeholder="No limit"
                value={filters.maxFee}
                onChange={(event) =>
                  setFilters({ ...filters, maxFee: event.target.value })
                }
              />
            </label>
            <button className="primary full" disabled={discovery.busy}>
              <Search size={17} />
              {discovery.busy ? "Searching…" : "Search centres"}
            </button>
            <button
              type="button"
              className="text-button full"
              onClick={discovery.clear}
              disabled={discovery.busy}
            >
              Clear filters
            </button>
          </form>
          {discovery.addresses.length > 0 && (
            <div className="panel address-options">
              <h3>Choose your search location</h3>
              {discovery.addresses.map((address, index) => (
                <button
                  key={`${address.latitude}-${address.longitude}-${index}`}
                  onClick={() => void discovery.selectAddress(address)}
                >
                  <MapPin size={17} />
                  {address.address}
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </div>
          )}

          <div className="filter-note">
            <MapPin size={18} />
            <p>
              Official URA regions.
              <br />
              Boundary lookup powered by OneMap.
            </p>
          </div>
          {!account && (
            <div className="guest-card">
              <h3>A search that fits your child</h3>
              <p>
                Save child profiles and preferences to get personalised matches.
              </p>
              <Link to="/auth">
                Log in / Register <ArrowUpRight size={15} />
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
