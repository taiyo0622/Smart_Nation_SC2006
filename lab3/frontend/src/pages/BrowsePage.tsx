import { useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, LocateFixed } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import {
  ShortlistStatus,
  ShortlistToggle,
} from "../components/ShortlistToggle";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { CentreMap } from "../components/CentreMap";
import { EmptyState, Notice } from "../components/ui";
import { label } from "../api";
import type { CentreResult } from "../types";
import { DiscoveryFilters } from "../components/DiscoveryFilters";
import "../styles.explorer.css";
import { lowestHourlyRate } from "../../../src/domain/pricing";

export interface CentreCardProps {
  result: CentreResult;
  number: number;
}
export function CentreCard({
  result: { centre, snapshot, distanceKm },
  number,
}: CentreCardProps) {
  const { filters, hasSearchLocation, resultContext } = useDiscovery();
  const { account } = useAuth();
  const hourlyRate = lowestHourlyRate(centre, filters);
  return (
    <article className="discovery-saved-card">
      <Link to={`/centres/${centre.centre_id}`} className="centre-card">
        <span className="result-number">{number}</span>
        <div>
          <div className="card-heading">
            <h3>{centre.name ?? "Tuition centre"}</h3>
            <ArrowUpRight size={19} />
          </div>
          <p>{centre.address ?? "Address unavailable"}</p>
          <div className="card-meta">
            <span>
              {distanceKm} km from{" "}
              {hasSearchLocation ? "search point" : "Singapore reference"}
            </span>
            <span>
              {hourlyRate !== null
                ? `From S$${hourlyRate}/hour`
                : centre.fee_per_month === null
                  ? "Fee unavailable"
                  : `Legacy S$${centre.fee_per_month}/month`}
            </span>
            <span>
              {snapshot?.rating != null
                ? `★ ${snapshot.rating}`
                : "Rating unavailable"}
            </span>
          </div>
          <span className={`badge ${centre.approved ? "approved" : "neutral"}`}>
            {centre.approved ? "✓ Approved centre" : "Not platform-approved"}
          </span>
          {centre.region && (
            <span className="region-label">{label(centre.region)}</span>
          )}
        </div>
      </Link>
      {account?.role === "PARENT" && (
        <ShortlistToggle
          centreId={centre.centre_id}
          {...(resultContext ? { context: resultContext } : {})}
        />
      )}
    </article>
  );
}

/** Lab 1 screen 01: explicit search, selectable addresses, map/list and recovery states. */
export function BrowsePage() {
  const { account } = useAuth();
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
  const { filters, result, resultContext } = discovery;
  const count = result ? result.centres.length + result.livePlaces.length : 0;
  const countLabel = `${count} ${count === 1 ? "centre" : "centres"}`;
  return (
    <>
      <ShortlistStatus />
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
          <div className="map-shell explorer-map-shell">
            <DiscoveryFilters />
            <CentreMap
              point={discovery.point}
              centres={result?.centres ?? []}
              livePlaces={result?.livePlaces ?? []}
              onCentreSelect={selectCentre}
              onPlaceSelect={selectPlace}
            />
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
                  ? "Clear the region filter to use radius search."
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
            </div>
          </div>
          <div className="results-heading">
            <h2>
              {result
                ? `${result.truncated ? "Showing " : ""}${countLabel}${filters.region ? ` in ${label(filters.region)}` : " found"}`
                : discovery.busy
                  ? "Searching for centres…"
                  : "Search unavailable"}
            </h2>
            <span>
              {filters.region
                ? "Whole region · alphabetical"
                : `Within ${discovery.radiusKm} km · local centres nearest first`}
              {result?.truncated ? " · result limit reached" : ""}
            </span>
          </div>
          {result?.regionProviderState === "UNAVAILABLE" && (
            <Notice>
              Some official region lookups are unavailable. Centres with unknown
              regions cannot pass a region filter.{" "}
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
              No centres found for these filters. Try another area, level,
              subject or fee limit.
            </EmptyState>
          )}
          <div className="results-grid">
            {result?.centres.map((entry, index) => (
              <CentreCard
                key={entry.centre.centre_id}
                result={entry}
                number={index + 1}
              />
            ))}
            {result?.livePlaces.map((place, index) => (
              <article className="discovery-saved-card" key={place.placeId}>
                <Link
                  className="centre-card"
                  to={`/places/${encodeURIComponent(place.placeId)}`}
                >
                  <span className="result-number">
                    {result.centres.length + index + 1}
                  </span>
                  <div>
                    <h3>{place.name}</h3>
                    <p>{place.address}</p>
                    <span className="badge neutral">
                      Provider listing · offerings unavailable
                    </span>
                  </div>
                </Link>
                {account?.role === "PARENT" && (
                  <ShortlistToggle
                    placeId={place.placeId}
                    {...(resultContext ? { context: resultContext } : {})}
                  />
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
