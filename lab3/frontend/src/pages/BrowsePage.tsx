import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { CentreMap } from "../components/CentreMap";
import { EmptyState, Notice, PageHeading } from "../components/ui";
import { label } from "../api";
import { levels, regions, subjects, type CentreResult } from "../types";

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
            {centre.fee_per_month === null
              ? "Fee unavailable"
              : `S$${centre.fee_per_month}/month`}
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
  const { account } = useAuth(),
    discovery = useDiscovery(),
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
  const { filters, setFilters, result } = discovery;
  return (
    <>
      <PageHeading
        eyebrow="A little closer to the right fit"
        title="Find tuition centres"
        description="Explore Singapore. Find a place for your child to grow."
      />
      <div className="browse-grid">
        <aside className="filter-panel panel">
          <div className="panel-title">
            <SlidersHorizontal size={18} />
            <h2>Refine your search</h2>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void discovery.locate();
            }}
          >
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
              Maximum monthly fee <span className="optional">SGD</span>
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
        </aside>
        <section className="browse-content" aria-label="Search results">
          {(discovery.error || locationError) && (
            <Notice kind="error">{discovery.error || locationError}</Notice>
          )}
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
          <div className="map-shell">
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
            <span className="map-caption">SINGAPORE · ONEMAP</span>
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
