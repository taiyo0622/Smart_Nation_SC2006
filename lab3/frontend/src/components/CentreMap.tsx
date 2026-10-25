import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { CentreResult, Coordinate, PlacesSnapshot } from "../types";
import { useDiscovery } from "../contexts/DiscoveryContext";
import { label } from "../api";
import { shouldExpandArea, straightLineKm } from "../mapLocation";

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
    mapView,
    frameVersion,
    updateMapView,
    result,
    loadCluster,
  } = useDiscovery();
  const fitting = useRef(false);
  const zooming = useRef(false);
  const userPanning = useRef(false);
  const mapState = useRef({ mapView, updateMapView });
  mapState.current = { mapView, updateMapView };
  const frameKey = `${frameVersion}:${radiusKm}:${filters.region}`;
  const lastFrame = useRef(mapView ? frameKey : "");
  const regionFramed = useRef(mapView && filters.region ? filters.region : "");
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
      trackResize: false,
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
    const remember = (panned: boolean) => {
      const centre = instance.getCenter();
      mapState.current.updateMapView(
        {
          centre: { latitude: centre.lat, longitude: centre.lng },
          zoom: instance.getZoom(),
          ...(instance.getBounds
            ? {
                bounds: {
                  west: instance.getBounds().getWest(),
                  east: instance.getBounds().getEast(),
                  south: instance.getBounds().getSouth(),
                  north: instance.getBounds().getNorth(),
                },
              }
            : {}),
        },
        panned,
      );
    };
    const moveEnd = () => {
      if (!fitting.current) remember(userPanning.current && !zooming.current);
      zooming.current = false;
      userPanning.current = false;
    };
    const zoomStart = () => {
      zooming.current = true;
      userPanning.current = false;
    };
    const dragStart = () => {
      userPanning.current = true;
    };
    const keyboardPan = (event: KeyboardEvent) => {
      if (
        event.target === container.current &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)
      )
        userPanning.current = true;
    };
    container.current.addEventListener("keydown", keyboardPan);
    const zoomEnd = () => {
      if (!fitting.current) remember(false);
    };
    instance
      .on("dragstart", dragStart)
      .on("zoomstart", zoomStart)
      .on("moveend", moveEnd)
      .on("zoomend", zoomEnd);
    if (mapState.current.mapView) {
      fitting.current = true;
      const saved = mapState.current.mapView;
      instance.setView(
        [saved.centre.latitude, saved.centre.longitude],
        saved.zoom,
        { animate: false },
      );
      fitting.current = false;
    }
    const observer = new ResizeObserver(() => {
      // A resize must not pan back to the previously searched circle.
      fitting.current = true;
      const saved = mapState.current.mapView;
      const centre = saved
        ? { lat: saved.centre.latitude, lng: saved.centre.longitude }
        : instance.getCenter();
      const zoom = saved?.zoom ?? instance.getZoom();
      instance.invalidateSize({ pan: false });
      instance.setView([centre.lat, centre.lng], zoom, { animate: false });
      fitting.current = false;
      remember(false);
    });
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      container.current?.removeEventListener("keydown", keyboardPan);
      instance
        .off("dragstart", dragStart)
        .off("zoomstart", zoomStart)
        .off("moveend", moveEnd)
        .off("zoomend", zoomEnd);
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
    if (lastFrame.current !== frameKey) {
      lastFrame.current = frameKey;
      fitting.current = true;
      instance.fitBounds(activeBounds.current ?? singaporeView, {
        padding: [24, 24],
        animate: false,
      });
      fitting.current = false;
      const centre = instance.getCenter();
      mapState.current.updateMapView(
        {
          centre: { latitude: centre.lat, longitude: centre.lng },
          zoom: instance.getZoom(),
          ...(instance.getBounds
            ? {
                bounds: {
                  west: instance.getBounds().getWest(),
                  east: instance.getBounds().getEast(),
                  south: instance.getBounds().getSouth(),
                  north: instance.getBounds().getNorth(),
                },
              }
            : {}),
        },
        false,
      );
    }
    return () => {
      scanCircle.current?.remove();
    };
  }, [point, radiusKm, hasSearchLocation, filters.region, frameKey]);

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
      rating: number | null | undefined,
      distance: number,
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
      const summary = document.createElement("section");
      summary.className = "discovery-marker-summary";
      summary.setAttribute("aria-label", name + " summary");
      const heading = document.createElement("h2");
      heading.textContent = name;
      const details = document.createElement("p");
      details.textContent = `${rating != null ? `Rating ${rating} / 5` : "Rating unavailable"} · ${distance.toFixed(1)} km straight-line from search point`;
      const action = document.createElement("button");
      action.type = "button";
      action.className = "discovery-map-action";
      action.textContent = "View centre";
      action.addEventListener("click", onSelect);
      summary.append(heading, details, action);
      marker
        .bindTooltip(tooltip)
        .bindPopup(summary, {
          autoPan: true,
          autoPanPadding: [16, 16],
          maxWidth: 260,
          minWidth: 170,
        })
        .addTo(layer!);
    }
    if (result?.mapItems) {
      for (const item of result.mapItems) {
        if (item.kind === "centre") {
          addMarker(
            item.coordinate,
            item.name,
            () => onCentreSelect(item.id),
            null,
            item.distanceKm,
          );
          continue;
        }
        const content = document.createElement("span");
        content.className = "discovery-cluster-content";
        const count = document.createElement("strong");
        count.textContent = String(item.count);
        const name = document.createElement("span");
        name.textContent = item.label
          .replaceAll("_", " ")
          .toLowerCase()
          .replace(/(^|[- ])\w/g, (c) => c.toUpperCase());
        content.append(count, name);
        const expands = shouldExpandArea(item) && instance.getZoom() < 12;
        const activate = () => {
          if (!expands) {
            void loadCluster(item);
            return;
          }
          fitting.current = true;
          instance.fitBounds(
            [
              [item.bounds.south, item.bounds.west],
              [item.bounds.north, item.bounds.east],
            ],
            { padding: [48, 48], maxZoom: 14, animate: false },
          );
          // Always leave the coarse region view; fit wider groups where possible.
          if (instance.getZoom() < 12)
            instance.setView(
              [item.coordinate.latitude, item.coordinate.longitude],
              12,
              { animate: false },
            );
          fitting.current = false;
          const bounds = instance.getBounds(),
            centre = instance.getCenter();
          mapState.current.updateMapView(
            {
              centre: { latitude: centre.lat, longitude: centre.lng },
              zoom: instance.getZoom(),
              bounds: {
                west: bounds.getWest(),
                east: bounds.getEast(),
                south: bounds.getSouth(),
                north: bounds.getNorth(),
              },
            },
            false,
          );
          container.current?.focus();
        };
        L.marker([item.coordinate.latitude, item.coordinate.longitude], {
          title: `${name.textContent}: ${item.count} matching centres. ${expands ? "Explore nearby groups" : "View centres"}`,
          alt: `${name.textContent}: ${item.count} matching centres`,
          icon: L.divIcon({
            className: "discovery-cluster",
            html: content,
            iconSize: [96, 52],
            iconAnchor: [48, 26],
          }),
        })
          .on("click", activate)
          .on("keydown", (event: L.LeafletKeyboardEvent) => {
            if (
              event.originalEvent.key === "Enter" ||
              event.originalEvent.key === " "
            ) {
              event.originalEvent.preventDefault();
              activate();
            }
          })
          .addTo(layer);
      }
    }
    centres.forEach(({ centre, snapshot, distanceKm }) => {
      if (centre.latitude !== null && centre.longitude !== null)
        addMarker(
          {
            latitude: Number(centre.latitude),
            longitude: Number(centre.longitude),
          },
          centre.name ?? "Tuition centre",
          () => onCentreSelect(centre.centre_id),
          snapshot?.rating,
          distanceKm,
        );
    });
    livePlaces.forEach((place) => {
      if (place.coordinate)
        addMarker(
          place.coordinate,
          place.name ?? "Place",
          () => onPlaceSelect(place.placeId),
          place.rating,
          straightLineKm(point, place.coordinate),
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
    result?.mapItems,
    loadCluster,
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
    if (!feature) {
      regionFramed.current = "";
      return;
    }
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
    if (regionFramed.current !== filters.region) {
      regionFramed.current = filters.region;
      fitting.current = true;
      instance.fitBounds(overlay.getBounds(), {
        padding: [24, 24],
        maxZoom: 13,
        animate: false,
      });
      fitting.current = false;
      const centre = instance.getCenter();
      mapState.current.updateMapView(
        {
          centre: { latitude: centre.lat, longitude: centre.lng },
          zoom: instance.getZoom(),
          ...(instance.getBounds
            ? {
                bounds: {
                  west: instance.getBounds().getWest(),
                  east: instance.getBounds().getEast(),
                  south: instance.getBounds().getSouth(),
                  north: instance.getBounds().getNorth(),
                },
              }
            : {}),
        },
        false,
      );
    }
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
