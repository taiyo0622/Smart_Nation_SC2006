import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { CentreResult, Coordinate, PlacesSnapshot } from "../types";

export interface CentreMapProps {
  point: Coordinate;
  centres: CentreResult[];
  livePlaces: PlacesSnapshot[];
  onCentreSelect(id: string): void;
  onPlaceSelect(id: string): void;
}

/**
 * OneMap basemap + numbered markers matching the accessible results list.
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
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      center: [point.latitude, point.longitude],
      zoom: 12,
      minZoom: 11,
      maxZoom: 18,
    });
    instance.setMaxBounds([
      [1.144, 103.535],
      [1.494, 104.502],
    ]);
    // Official OneMap XYZ endpoint; no API token is placed in tile URLs.
    const tiles = L.tileLayer(
      "https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png",
      {
        attribution:
          '<a href="https://www.onemap.gov.sg/"><img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" alt="OneMap" width="65" height="16" style="vertical-align:middle"/></a> © Singapore Land Authority',
      },
    ).addTo(instance);
    tiles.on("loading", () => setTileError(false));
    tiles.on("tileerror", () => setTileError(true));
    map.current = instance;
    markers.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      markers.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current,
      layer = markers.current;
    if (!instance || !layer) return;
    instance.setView([point.latitude, point.longitude], 13);
    layer.clearLayers();
    L.circleMarker([point.latitude, point.longitude], {
      radius: 7,
      fillColor: "#2563eb",
      color: "white",
      weight: 3,
      fillOpacity: 1,
    })
      .bindTooltip("Search location")
      .addTo(layer);
    function addMarker(
      coordinate: Coordinate,
      name: string,
      number: number,
      onSelect: () => void,
    ) {
      if (
        !Number.isFinite(coordinate.latitude) ||
        !Number.isFinite(coordinate.longitude)
      )
        return;
      const marker = L.marker([coordinate.latitude, coordinate.longitude], {
        title: name,
        icon: L.divIcon({
          className: "centre-pin",
          html: `<span>${number}</span>`,
          iconSize: [34, 34],
          iconAnchor: [17, 34],
        }),
      });
      const tooltip = document.createElement("span");
      tooltip.textContent = name;
      marker.bindTooltip(tooltip).on("click", onSelect).addTo(layer!);
    }
    centres.forEach(({ centre }, index) => {
      if (centre.latitude !== null && centre.longitude !== null)
        addMarker(
          {
            latitude: Number(centre.latitude),
            longitude: Number(centre.longitude),
          },
          centre.name ?? "Tuition centre",
          index + 1,
          () => onCentreSelect(centre.centre_id),
        );
    });
    livePlaces.forEach((place, index) => {
      if (place.coordinate)
        addMarker(
          place.coordinate,
          place.name ?? "Place",
          centres.length + index + 1,
          () => onPlaceSelect(place.placeId),
        );
    });
  }, [point, centres, livePlaces, onCentreSelect, onPlaceSelect]);
  return (
    <div className="map-wrap">
      <div
        ref={container}
        className="map"
        aria-label="Map of tuition centres in Singapore"
      />
      {tileError && (
        <p className="map-warning" role="status">
          Map tiles unavailable. You can still use the results list.
        </p>
      )}
    </div>
  );
}
