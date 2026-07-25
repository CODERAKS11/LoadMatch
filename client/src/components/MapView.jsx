import React from 'react';
import { MapContainer, TileLayer, Polyline, Marker, Popup, Polygon } from 'react-leaflet';
import L from 'leaflet';
import * as turf from '@turf/turf';

// Custom Square Signage Markers matching Night Highway Console theme
const createSquareMarkerIcon = (color, label = '') => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="
        width: 16px;
        height: 16px;
        background-color: ${color};
        border: 2px solid #0D1420;
        box-shadow: 0 0 8px ${color}A0;
        border-radius: 2px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        font-family: 'IBM Plex Mono', monospace;
        font-size: 9px;
        font-weight: bold;
      ">
        ${label}
      </div>
    `,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
};

const squareGoIcon = createSquareMarkerIcon('#3EA662', '↑');
const squareCautionIcon = createSquareMarkerIcon('#D9A441', '•');
const squareStopIcon = createSquareMarkerIcon('#C24C4C', '•');

const truckOriginIcon = L.divIcon({
  className: 'custom-leaflet-marker',
  html: `
    <div style="
      background-color: #15202E;
      color: #F0C443;
      border: 2px solid #F0C443;
      padding: 3px 8px;
      border-radius: 3px;
      font-family: 'IBM Plex Mono', monospace;
      font-size: 10px;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(0,0,0,0.6);
      white-space: nowrap;
    ">
      📍 KOCHI PORT
    </div>
  `,
  iconSize: [100, 24],
  iconAnchor: [50, 12],
});

const truckDestIcon = L.divIcon({
  className: 'custom-leaflet-marker',
  html: `
    <div style="
      background-color: #15202E;
      color: #3EA662;
      border: 2px solid #3EA662;
      padding: 3px 8px;
      border-radius: 3px;
      font-family: 'IBM Plex Mono', monospace;
      font-size: 10px;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(0,0,0,0.6);
      white-space: nowrap;
    ">
      🏁 CHENNAI TERMINAL
    </div>
  `,
  iconSize: [130, 24],
  iconAnchor: [65, 12],
});

export default function MapView({ routeGeometry, optimizedRouteGeometry, candidates, selectedIds, maxDetourKm = 20 }) {
  // Extract route polyline coordinates [lat, lng] for Leaflet
  const routePositions = routeGeometry?.coordinates
    ? routeGeometry.coordinates.map((coord) => [coord[1], coord[0]])
    : [];

  const optimizedPositions = optimizedRouteGeometry?.coordinates
    ? optimizedRouteGeometry.coordinates.map((coord) => [coord[1], coord[0]])
    : [];

  const centerPosition = routePositions.length > 0 ? routePositions[Math.floor(routePositions.length / 2)] : [11.5, 78.5];

  // Compute spatial corridor buffer band polygon (~8% opacity yellow fill)
  let bufferPolygonCoords = [];
  if (routeGeometry && routeGeometry.coordinates && routeGeometry.coordinates.length > 1) {
    try {
      const line = turf.lineString(routeGeometry.coordinates);
      const buffered = turf.buffer(line, maxDetourKm, { units: 'kilometers' });
      if (buffered && buffered.geometry && buffered.geometry.coordinates) {
        // Turf returns coordinates as [lng, lat], convert to [lat, lng] for Leaflet
        const rawPolygon = buffered.geometry.coordinates[0];
        bufferPolygonCoords = rawPolygon.map((coord) => [coord[1], coord[0]]);
      }
    } catch (e) {}
  }

  return (
    <div className="console-panel p-2 h-[calc(100vh-210px)] min-h-[460px] relative overflow-hidden flex flex-col">
      {/* Map Header */}
      <div className="p-2.5 bg-[#15202E] border-b border-[#26334A] flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${optimizedPositions.length > 0 ? 'bg-[#3EA662] animate-ping' : 'bg-[#F0C443]'}`} />
          <span className="eyebrow">
            {optimizedPositions.length > 0 ? 'VROOM OPTIMIZED MULTI-STOP DRIVING PATH' : 'HIGHWAY ROUTE MAP & CORRIDOR BUFFER'}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          {optimizedPositions.length > 0 && (
            <span className="text-[#3EA662] font-bold bg-[rgba(62,166,98,0.15)] px-2 py-0.5 rounded border border-[#3EA662]/40">
              OPTIMIZED SEQUENCE ACTIVE ({optimizedPositions.length} POINTS)
            </span>
          )}
          <span className="text-[#8994A8]">
            BUFFER: <strong className="text-[#F0C443]">+{maxDetourKm} KM RADIUS</strong>
          </span>
        </div>
      </div>

      {/* Map Leaflet Container */}
      <div className="flex-1 relative rounded overflow-hidden" style={{ width: '100%', height: '540px', minHeight: '500px' }}>
        <MapContainer
          center={centerPosition}
          zoom={7}
          scrollWheelZoom={true}
          style={{ width: '100%', height: '100%', minHeight: '500px' }}
        >
          {/* CartoDB Dark Matter Muted Basemap */}
          <TileLayer
            attribution='&copy; <a href="https://carto.com/">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          />

          {/* Corridor Detour Buffer Polygon Band (Low-opacity ~8% yellow fill) */}
          {bufferPolygonCoords.length > 0 && (
            <Polygon
              positions={bufferPolygonCoords}
              pathOptions={{
                color: '#F0C443',
                weight: 1,
                dashArray: '4, 4',
                fillColor: '#F0C443',
                fillOpacity: 0.08,
              }}
            />
          )}

          {/* Highway Route LineString rendered in --lane-marking yellow with glow */}
          {routePositions.length > 0 && (
            <>
              {/* Outer halo glow */}
              <Polyline
                positions={routePositions}
                pathOptions={{
                  color: '#F0C443',
                  weight: 7,
                  opacity: 0.2,
                }}
              />
              {/* Main Corridor Line */}
              <Polyline
                positions={routePositions}
                pathOptions={{
                  color: '#F0C443',
                  weight: 3,
                  opacity: 0.7,
                }}
              />
            </>
          )}

          {/* Post-Optimization Multi-Stop Driving Polyline (ORS Directions API result) */}
          {optimizedPositions.length > 0 && (
            <>
              {/* Outer Green Halo Glow */}
              <Polyline
                positions={optimizedPositions}
                pathOptions={{
                  color: '#3EA662',
                  weight: 10,
                  opacity: 0.35,
                }}
              />
              {/* Main Green Polyline */}
              <Polyline
                positions={optimizedPositions}
                pathOptions={{
                  color: '#3EA662',
                  weight: 5,
                  opacity: 1,
                }}
              />
            </>
          )}

          {/* Truck Origin & Destination Markers */}
          {routePositions.length > 0 && (
            <>
              <Marker position={routePositions[0]} icon={truckOriginIcon}>
                <Popup>
                  <div className="font-mono text-xs p-1">
                    <strong className="text-[#F0C443]">ORIGIN: KOCHI PORT</strong>
                    <p className="text-[#8994A8] text-[10px]">Lat: 9.9312 | Lng: 76.2711</p>
                  </div>
                </Popup>
              </Marker>

              <Marker position={routePositions[routePositions.length - 1]} icon={truckDestIcon}>
                <Popup>
                  <div className="font-mono text-xs p-1">
                    <strong className="text-[#3EA662]">DEST: CHENNAI TERMINAL</strong>
                    <p className="text-[#8994A8] text-[10px]">Lat: 13.0827 | Lng: 80.2707</p>
                  </div>
                </Popup>
              </Marker>
            </>
          )}

          {/* Candidate Square Markers */}
          {candidates.map((c) => {
            const pickupCoords = c.pickup_geom?.coordinates
              ? [c.pickup_geom.coordinates[1], c.pickup_geom.coordinates[0]]
              : null;
            const deliveryCoords = c.delivery_geom?.coordinates
              ? [c.delivery_geom.coordinates[1], c.delivery_geom.coordinates[0]]
              : null;

            const isSelected = selectedIds.includes(c.id);
            const icon =
              c.colorCode === 'green'
                ? squareGoIcon
                : c.colorCode === 'yellow'
                ? squareCautionIcon
                : squareStopIcon;

            return (
              <React.Fragment key={c.id}>
                {pickupCoords && (
                  <Marker position={pickupCoords} icon={icon}>
                    <Popup>
                      <div className="font-mono text-xs p-1 space-y-1">
                        <div className="border-b border-[#26334A] pb-1 font-bold text-[#E8ECF2]">
                          SH-{c.id.substring(0, 4)}: {c.pickup_location_name} ➔ {c.delivery_location_name}
                        </div>
                        <div>SCORE: <strong className="text-[#3EA662]">{c.score}</strong></div>
                        <div>DETOUR: {(c.pickup_detour_km + c.delivery_detour_km).toFixed(1)} km</div>
                        <div className="text-[#3EA662] font-bold">PROFIT: ₹{c.assumed_profit?.toLocaleString()}</div>
                      </div>
                    </Popup>
                  </Marker>
                )}

                {/* Selected Cargo Connecting Line */}
                {isSelected && pickupCoords && deliveryCoords && (
                  <Polyline
                    positions={[pickupCoords, deliveryCoords]}
                    pathOptions={{ color: '#F0C443', weight: 2, dashArray: '4, 4' }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </MapContainer>

        {/* Map Legend Overlay */}
        <div className="absolute bottom-3 right-3 z-[1000] bg-[#15202E] border border-[#26334A] p-2.5 rounded font-mono text-[10px] space-y-1 shadow-2xl">
          <div className="text-[#8994A8] font-bold border-b border-[#26334A] pb-1 mb-1">
            LEGEND & SIGNALS
          </div>
          <div className="flex items-center gap-2 text-[#3EA662]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#3EA662]" />
            <span>GO TIER (&ge; 0.70)</span>
          </div>
          <div className="flex items-center gap-2 text-[#D9A441]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#D9A441]" />
            <span>CAUTION TIER (0.40 - 0.69)</span>
          </div>
          <div className="flex items-center gap-2 text-[#C24C4C]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#C24C4C]" />
            <span>STOP TIER (&lt; 0.40)</span>
          </div>
          <div className="flex items-center gap-2 text-[#F0C443] pt-1 border-t border-[#26334A]">
            <span className="w-3 h-0.5 bg-[#F0C443]" />
            <span>Highway Corridor Line (ORS)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
