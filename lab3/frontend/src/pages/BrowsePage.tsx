import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, LocateFixed } from "lucide-react";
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
  return (
    <Link to={`/centres/${centre.centre_id}`} className="centre-card">
      <span className="result-number">{number}</span>
      <div>
        <div className="card-heading">
          <h3>{centre.name ?? "Tuition centre"}</h3>
          <ArrowUpRight size={19} />
        </div>
        <p>{centre.address ?? "Address unavailable"}</p>
        <div className="card-meta">
          <span>{distanceKm} km away</span>
          <span>
            {lowestHourlyRate(centre) !== null
              ? `From S$${lowestHourlyRate(centre)}/hour`
              : centre.fee_per_month === null
                ? "Fee unavailable"
                : `Legacy S$${centre.fee_per_month}/month`}
          </span>
          <span>
            {snapshot?.rating ? `★ ${snapshot.rating}` : "Rating unavailable"}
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
  );
}

/** Lab 1 screen 01: explicit search, selectable addresses, map/list and recovery states. */
export function BrowsePage() {
  const discovery = useDiscovery(),
    navigate = useNavigate();
  const [locationError, setLocationError] = useState("");
  const selectCentre = useCallback(
    (id: string) => navigate(`/centres/${id}`),
    [navigate],
  );
  const selectPlace = useCallback(
    (id: string) => navigate(`/places/${encodeURIComponent(id)}`),
    [navigate],
  );
  useEffect(() => {
    if (!discovery.result) void discovery.search();
  }, []);
  function useLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support location. Search an address instead.",
      );
      return;
    }
    // Only the user's explicit button requests browser location permission.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        if (
          point.latitude < 1.14 ||
          point.latitude > 1.5 ||
          point.longitude < 103.5 ||
          point.longitude > 104.5
        ) {
          setLocationError("Please choose a location in Singapore.");
          return;
        }
        void discovery.search(point);
      },
      () =>
        setLocationError(
          "Location unavailable or permission denied. Search an address instead.",
        ),
      { timeout: 10000 },
    );
  }
  const { filters, result } = discovery;
  const count = result ? result.centres.length + result.livePlaces.length : 0;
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
          {(discovery.error || locationError) && (
            <Notice kind="error">{discovery.error || locationError}</Notice>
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
            <button className="location-button" onClick={useLocation}>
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
              <span>
                {discovery.busy ? "Searching…" : `${count} centres nearby`} · 5
                km radius
              </span>
            </div>
          </div>
          <div className="results-heading">
            <h2>
              {result
                ? `${result.centres.length + result.livePlaces.length} centres nearby`
                : "Searching for centres…"}
            </h2>
            <span>Within 5 km · nearest first</span>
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
          {result && result.providerState !== "AVAILABLE" && (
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
              <Link
                className="centre-card"
                key={place.placeId}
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
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
