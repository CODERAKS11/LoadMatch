import React from 'react';
import { MapContainer, TileLayer, Polyline, Marker, Popup, CircleMarker } from 'react-leaflet';
import L from 'leaflet';

// Custom Map Pins
const createCustomIcon = (color) => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `<div style="
      background-color: ${color};
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 2px solid #ffffff;
      box-shadow: 0 0 10px ${color};
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
};

const greenIcon = createCustomIcon('#10b981');
const yellowIcon = createCustomIcon('#f59e0b');
const redIcon = createCustomIcon('#ef4444');
const truckOriginIcon = createCustomIcon('#3b82f6');
const truckDestIcon = createCustomIcon('#a855f7');

export default function MapView({ routeGeometry, candidates, selectedIds }) {
  // Extract route polyline coordinates [lat, lng] for Leaflet
  const routePositions = routeGeometry?.coordinates
    ? routeGeometry.coordinates.map((coord) => [coord[1], coord[0]])
    : [];

  const centerPosition = routePositions.length > 0 ? routePositions[Math.floor(routePositions.length / 2)] : [11.5, 78.5];

  return (
    <div className="glass-panel p-2 h-[calc(100vh-140px)] min-h-[500px] relative overflow-hidden">
      <MapContainer
        center={centerPosition}
        zoom={7}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%', borderRadius: '12px' }}
      >
        {/* Dark Tile Layer */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        {/* Route Corridor Polyline */}
        {routePositions.length > 0 && (
          <Polyline
            positions={routePositions}
            pathOptions={{
              color: '#3b82f6',
              weight: 4,
              opacity: 0.8,
              dashArray: '8, 8',
            }}
          />
        )}

        {/* Truck Origin & Destination Markers */}
        {routePositions.length > 0 && (
          <>
            <Marker position={routePositions[0]} icon={truckOriginIcon}>
              <Popup>
                <div className="text-xs">
                  <strong className="text-blue-400">Truck Origin</strong>
                  <p>Kochi Port, Kerala</p>
                </div>
              </Popup>
            </Marker>

            <Marker position={routePositions[routePositions.length - 1]} icon={truckDestIcon}>
              <Popup>
                <div className="text-xs">
                  <strong className="text-purple-400">Truck Destination</strong>
                  <p>Chennai Port, Tamil Nadu</p>
                </div>
              </Popup>
            </Marker>
          </>
        )}

        {/* Candidate Cargo Markers */}
        {candidates.map((s) => {
          const pickupCoords = s.pickup_geom?.coordinates
            ? [s.pickup_geom.coordinates[1], s.pickup_geom.coordinates[0]]
            : null;
          const deliveryCoords = s.delivery_geom?.coordinates
            ? [s.delivery_geom.coordinates[1], s.delivery_geom.coordinates[0]]
            : null;

          const isSelected = selectedIds.includes(s.id);
          const icon = s.colorCode === 'green' ? greenIcon : s.colorCode === 'yellow' ? yellowIcon : redIcon;

          return (
            <React.Fragment key={s.id}>
              {pickupCoords && (
                <Marker position={pickupCoords} icon={icon}>
                  <Popup>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2 border-b border-gray-700 pb-1">
                        <span className="font-bold text-white">{s.pickup_location_name}</span>
                        <span className="text-emerald-400 font-mono font-bold">{s.score} SCORE</span>
                      </div>
                      <p className="text-gray-300">
                        📦 Weight: {s.weight_kg} kg | Volume: {s.volume_m3} m³
                      </p>
                      <p className="text-gray-300">
                        🚗 Detour: {(s.pickup_detour_km + s.delivery_detour_km).toFixed(1)} km
                      </p>
                      <p className="text-emerald-400 font-bold">
                        💰 Profit: ₹{s.assumed_profit.toLocaleString()}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              )}

              {/* Connecting line between pickup & delivery for selected items */}
              {isSelected && pickupCoords && deliveryCoords && (
                <Polyline
                  positions={[pickupCoords, deliveryCoords]}
                  pathOptions={{ color: '#10b981', weight: 2, dashArray: '4, 4' }}
                />
              )}
            </React.Fragment>
          );
        })}
      </MapContainer>
    </div>
  );
}
