import { DiscoveryClusterPanel } from "../components/DiscoveryClusterPanel";
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { LocateFixed } from "lucide-react";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { CentreMap } from "../components/CentreMap";
import { EmptyState, Notice } from "../components/ui";
import { label } from "../api";
import { DiscoveryFilters } from "../components/DiscoveryFilters";
import "../styles.explorer.css";

/** Lab 1 screen 01: explicit search, selectable addresses, map markers and recovery states. */
export function BrowsePage() {
  const discovery = useDiscovery(),
    navigate = useNavigate();
  const selectCentre = useCallback(
    (id: string) => navigate(`/centres/${id}`),
    [navigate],
  );
  const selectPlace = useCallback(
    (id: string) => navigate(`/places/${encodeURIComponent(id)}`),
    [navigate],
  );
  const { filters, result } = discovery;
  const count = result
    ? (result.totalCount ?? result.centres.length + result.livePlaces.length)
    : 0;
  const countLabel = `${count} ${count === 1 ? "centre" : "centres"}`;
  return (
    <>
      <header className="explorer-heading">
        <div>
          <span className="eyebrow">SINGAPORE / DISCOVERY</span>
          <h1>
            Find their next step<span>.</span>
          </h1>
        </div>
        <p>Explore tuition, shaped around your child.</p>
      </header>
      <div className="explorer-stage">
        <section className="browse-content" aria-label="Search results">
          {discovery.error && (
            <Notice kind="error">
              {discovery.error}{" "}
              <button
                className="inline-button"
                onClick={() => void discovery.search()}
                disabled={discovery.busy}
              >
                Retry search
              </button>
            </Notice>
          )}
          <div className="discovery-workspace">
            <DiscoveryFilters />
            <div className="map-shell explorer-map-shell">
              <CentreMap
                point={discovery.point}
                centres={result?.centres ?? []}
                livePlaces={result?.livePlaces ?? []}
                onCentreSelect={selectCentre}
                onPlaceSelect={selectPlace}
              />
              {discovery.pendingMapPoint && !filters.region && (
                <div className="discovery-area-prompt">
                  <button
                    className="discovery-map-action"
                    disabled={discovery.busy}
                    onClick={() => void discovery.searchMapArea()}
                  >
                    {discovery.busy ? "Searching…" : "Search this area"}
                  </button>
                  <span>Current results use the previous search point.</span>
                </div>
              )}
              <DiscoveryClusterPanel />
              <button
                className="location-button"
                onClick={discovery.locateDevice}
              >
                <LocateFixed size={17} />
                Use my location
              </button>
              <span className="map-caption">
                <span className="map-signal" aria-hidden="true" /> SINGAPORE ·
                ONEMAP
              </span>
              <div className="explorer-map-summary">
                <span className="eyebrow">YOUR SEARCH AREA</span>
                <strong>
                  {filters.region ? label(filters.region) : "Explore Singapore"}
                </strong>
                <label className="radius-control">
                  <span>
                    Search radius <output>{discovery.radiusKm} km</output>
                  </span>
                  <input
                    type="range"
                    aria-label="Search radius"
                    aria-describedby="search-radius-help"
                    min="1"
                    max="20"
                    step="1"
                    value={discovery.radiusKm}
                    disabled={!!filters.region}
                    onChange={(event) =>
                      discovery.setRadiusKm(Number(event.target.value))
                    }
                  />
                </label>
                <span id="search-radius-help">
                  {filters.region
                    ? "Clear the region filter to search another map area."
                    : discovery.hasSearchLocation
                      ? "Around your selected search point"
                      : "Around the Singapore reference point"}
                </span>
                <span aria-live="polite">
                  {discovery.busy
                    ? "Searching…"
                    : result
                      ? `${countLabel} found`
                      : "Search unavailable"}
                </span>
                {!!result?.totalCount && result.visibleCount === 0 && (
                  <span>
                    No matching centres in this view. Zoom out to explore the
                    search area.
                  </span>
                )}
              </div>
            </div>
          </div>
          {result?.regionProviderState === "UNAVAILABLE" && (
            <Notice>
              Some centre regions are unavailable. Centres with unknown regions
              cannot pass a region filter.{" "}
              <button
                className="inline-button"
                onClick={() => void discovery.search()}
              >
                Retry
              </button>
            </Notice>
          )}
          {result &&
            result.providerState !== "AVAILABLE" &&
            result.providerState !== "NOT_REQUESTED" && (
              <Notice>
                Live Places information is unavailable. Published local listings
                remain available.{" "}
                <button
                  className="inline-button"
                  onClick={() => void discovery.search()}
                  disabled={discovery.busy}
                >
                  Retry
                </button>
              </Notice>
            )}
          {result?.empty && (
            <EmptyState title="A different search could be the start">
              No centres found for these filters. Try another keyword, area,
              level, subject or fee limit.
            </EmptyState>
          )}
        </section>
      </div>
    </>
  );
}
