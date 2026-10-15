import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { CentreResult, Coordinate, PlacesSnapshot } from "../types";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { label } from "../api";

// Mainland and surrounding Singapore islands, including Tuas and Pulau Tekong.
const singaporeView: L.LatLngBoundsLiteral = [
  [1.15, 103.59],
  [1.49, 104.12],
];

export interface CentreMapProps {
  point: Coordinate;
  centres: CentreResult[];
  livePlaces: PlacesSnapshot[];
  onCentreSelect(id: string): void;
  onPlaceSelect(id: string): void;
}

/**
 * OneMap basemap + unnumbered pins with accessible centre/place names.
 * Leaflet owns only the map subtree; React owns controls/state. Provider labels are
 * rendered as text nodes, never interpolated into popup HTML.
 */
export function CentreMap({
  point,
  centres,
  livePlaces,
  onCentreSelect,
  onPlaceSelect,
}: CentreMapProps) {
  const {
    filters,
    hasSearchLocation,
    radiusKm,
    boundaries,
    boundaryLoading,
    boundaryError,
    retryBoundaries,
  } = useDiscovery();
  const outlines = useRef<L.GeoJSON | null>(null);
  const scanCircle = useRef<L.Circle | null>(null);
  const activeBounds = useRef<L.LatLngBounds | null>(null);
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      center: [point.latitude, point.longitude],
      zoom: 12,
      minZoom: 9,
      maxZoom: 18,
      zoomSnap: 0.25,
    });
    instance.setMaxBounds([
      [1.144, 103.535],
      [1.494, 104.502],
    ]);
    // Official OneMap XYZ endpoint; no API token is placed in tile URLs.
    L.tileLayer(
      "https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png",
      {
        className: "onemap-basemap",
        // Reuse native street tiles when fitting below street zoom, rather than
        // requesting low-zoom tiles that may be unavailable from this endpoint.
        minNativeZoom: 11,
        maxNativeZoom: 18,
        bounds: [
          [1.144, 103.535],
          [1.494, 104.502],
        ],
        attribution:
          '<a href="https://www.onemap.gov.sg/"><img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" alt="OneMap" width="65" height="16" style="vertical-align:middle"/></a> © Singapore Land Authority',
      },
    ).addTo(instance);
    map.current = instance;
    markers.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => {
      instance.invalidateSize();
      instance.fitBounds(activeBounds.current ?? singaporeView, {
        padding: [24, 24],
      });
    });
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      markers.current = null;
      outlines.current = null;
      scanCircle.current = null;
      activeBounds.current = null;
    };
  }, []);

  /** The metre-based dotted circle is the actual radius predicate, not a screen
   * pixel decoration. A region replaces it completely rather than intersecting it. */
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    scanCircle.current?.remove();
    scanCircle.current = null;
    activeBounds.current = filters.region
      ? (outlines.current?.getBounds() ?? null)
      : null;
    if (!filters.region) {
      const circle = L.circle([point.latitude, point.longitude], {
        radius: radiusKm * 1000,
        color: "#2563eb",
        weight: 2,
        dashArray: "2 7",
        lineCap: "round",
        fillColor: "#3b82f6",
        fillOpacity: 0.045,
        interactive: false,
      }).addTo(instance);
      scanCircle.current = circle;
      if (hasSearchLocation) activeBounds.current = circle.getBounds();
    }
    instance.fitBounds(activeBounds.current ?? singaporeView, {
      padding: [24, 24],
    });
    return () => {
      scanCircle.current?.remove();
    };
  }, [point, radiusKm, hasSearchLocation, filters.region]);

  useEffect(() => {
    const instance = map.current,
      layer = markers.current;
    if (!instance || !layer) return;
    layer.clearLayers();
    if (!filters.region)
      L.circleMarker([point.latitude, point.longitude], {
        radius: 7,
        fillColor: "#2563eb",
        color: "white",
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip(
          hasSearchLocation
            ? "Search location"
            : "Singapore reference point (not your location)",
        )
        .addTo(layer);
    function addMarker(
      coordinate: Coordinate,
      name: string,
      onSelect: () => void,
    ) {
      if (
        !Number.isFinite(coordinate.latitude) ||
        !Number.isFinite(coordinate.longitude)
      )
        return;
      const marker = L.marker([coordinate.latitude, coordinate.longitude], {
        title: name,
        alt: name,
        icon: L.divIcon({
          className: "centre-pin",
          // Leaflet owns the outer translate transform. Rotate only the visual
          // child so map positioning remains independent of the pin silhouette.
          html: '<span class="centre-pin-shape" aria-hidden="true"></span>',
          iconSize: [38, 44],
          iconAnchor: [19, 40],
          tooltipAnchor: [0, -36],
        }),
      });
      const tooltip = document.createElement("span");
      tooltip.textContent = name;
      marker.bindTooltip(tooltip).on("click", onSelect).addTo(layer!);
    }
    centres.forEach(({ centre }) => {
      if (centre.latitude !== null && centre.longitude !== null)
        addMarker(
          {
            latitude: Number(centre.latitude),
            longitude: Number(centre.longitude),
          },
          centre.name ?? "Tuition centre",
          () => onCentreSelect(centre.centre_id),
        );
    });
    livePlaces.forEach((place) => {
      if (place.coordinate)
        addMarker(place.coordinate, place.name ?? "Place", () =>
          onPlaceSelect(place.placeId),
        );
    });
  }, [
    point,
    centres,
    livePlaces,
    onCentreSelect,
    onPlaceSelect,
    filters.region,
    hasSearchLocation,
  ]);

  /**
   * Leaflet renders one dissolved MultiPolygon for the context's selected region.
   * Transparent fill leaves tiles/markers readable; non-interactive paths never
   * intercept marker clicks. Holes and separate islands are preserved by the union.
   */
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    outlines.current?.remove();
    outlines.current = null;
    const feature = boundaries?.features.find(
      (item) => item.properties.region === filters.region,
    );
    if (!feature) return;
    const overlay = L.geoJSON(feature, {
      interactive: false,
      style: {
        color: "#1d4ed8",
        weight: 2,
        opacity: 0.9,
        fillColor: "#3b82f6",
        fillOpacity: 0.18,
      },
    }).addTo(instance);
    outlines.current = overlay;
    activeBounds.current = overlay.getBounds();
    instance.fitBounds(overlay.getBounds(), { padding: [24, 24], maxZoom: 13 });
    return () => {
      overlay.remove();
    };
  }, [boundaries, filters.region]);
  return (
    <div className="map-wrap">
      <div
        ref={container}
        className="map"
        aria-label="Map of tuition centres in Singapore"
      />
      {filters.region && (
        <div className="region-map-status" role="status">
          {boundaryLoading ? (
            "Loading region boundary…"
          ) : boundaryError ? (
            <>
              Region highlight unavailable.{" "}
              <button type="button" onClick={retryBoundaries}>
                Retry boundary
              </button>
            </>
          ) : boundaries ? (
            `${label(filters.region)} highlighted · URA / OneMap 2019`
          ) : (
            "Region boundary unavailable"
          )}
        </div>
      )}
    </div>
  );
}
