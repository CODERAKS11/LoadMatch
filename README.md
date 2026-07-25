# LoadMatch — Geospatial Decision-Support System

[![GitHub Repository](https://img.shields.io/badge/GitHub-LoadMatch-blue?logo=github)](https://github.com/CODERAKS11/LoadMatch)

**LoadMatch** is a human-in-the-loop decision-support engine for logistics dispatchers. Rather than attempting autonomous freight matching, LoadMatch filters, ranks, and recommends cargo combinations along a truck's route corridor and enables dispatchers to execute concurrency-safe dispatches with external routing resilience.

---

## 1. System Architecture

```
┌─────────────────┐     ┌─────────────────────┐     ┌───────────────────────┐
│ React +         │────▶│ Node.js + Express   │────▶│ PostgreSQL + PostGIS  │
│ React-Leaflet UI│◀────│ API Backend         │◀────│ (trucks, shipments,   │
└─────────────────┘     └──────────┬──────────┘     │  assignments, cache)  │
                                   │                └───────────────────────┘
                       ┌───────────┴────────────┐
                       ▼                        ▼
                ┌─────────────┐          ┌──────────────┐
                │ Redis Cache │          │ ORS / VROOM  │
                │ (corridor   │          │ (external,   │
                │  caching)   │          │  fallback)   │
                └─────────────┘          └──────────────┘
```

---

## 2. Key Features & Capabilities

- **Geospatial Corridor Matching**: Uses PostGIS spatial queries (`ST_DWithin`) to find cargo along a truck's route corridor within a configurable detour threshold.
- **Multi-Criteria Scoring Engine**: Ranks candidates based on weighted scores combining detour distance, estimated profitability, and vehicle capacity utilization.
- **Concurrency & Idempotency Safeguards**: Prevents double-assignment under concurrent dispatch requests via PostgreSQL pessimistic locking (`SELECT ... FOR UPDATE`) and idempotency key checks.
- **Resilient Routing Fallbacks**: Graceful degradation when external routing APIs (OpenRouteService/VROOM) are unavailable, utilizing Redis/DB route caching and nearest-neighbor heuristics.
- **Zero-Dependency Development Mode**: Built-in embedded spatial DB adapter powered by Turf.js for instant local execution without external database dependencies.

---

## 3. PostgreSQL + PostGIS Data Model

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE trucks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plate_number TEXT NOT NULL,
    max_weight_kg NUMERIC NOT NULL,
    max_volume_m3 NUMERIC NOT NULL,
    current_weight_kg NUMERIC NOT NULL DEFAULT 0,
    current_volume_m3 NUMERIC NOT NULL DEFAULT 0,
    origin_name TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    origin_point GEOMETRY(Point, 4326) NOT NULL,
    destination_point GEOMETRY(Point, 4326) NOT NULL,
    route_geom GEOMETRY(LineString, 4326),   -- filled in after corridor generation
    max_detour_km NUMERIC NOT NULL DEFAULT 10,
    departure_time TIMESTAMPTZ,
    arrival_deadline TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'planning'  -- planning | dispatched | in_transit | completed
);

CREATE TABLE shipments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pickup_geom GEOMETRY(Point, 4326) NOT NULL,
    delivery_geom GEOMETRY(Point, 4326) NOT NULL,
    pickup_location_name TEXT,
    delivery_location_name TEXT,
    weight_kg NUMERIC NOT NULL,
    volume_m3 NUMERIC NOT NULL,
    assumed_profit NUMERIC NOT NULL,     -- synthetic proxy value (base_rate * dist + weight * rate_per_kg)
    pickup_window_start TIMESTAMPTZ,
    pickup_window_end TIMESTAMPTZ,
    delivery_deadline TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'available', -- available | assigned | dispatched
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_trucks_route_geom ON trucks USING GIST (route_geom);
CREATE INDEX idx_shipments_pickup_geom ON shipments USING GIST (pickup_geom);
CREATE INDEX idx_shipments_delivery_geom ON shipments USING GIST (delivery_geom);

CREATE TABLE assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id UUID REFERENCES shipments(id),
    truck_id UUID REFERENCES trucks(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    idempotency_key TEXT UNIQUE NOT NULL,
    sequence_position INT,
    UNIQUE (shipment_id)
);

CREATE TABLE route_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    origin_name TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    route_geom GEOMETRY(LineString, 4326) NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (origin_name, destination_name)
);
```

---

## 4. Core API Endpoints

### 1. `POST /api/shipments`
Seeds realistic synthetic cargo along the Kochi–Salem–Bangalore–Chennai corridor using standard profit formulas `(base_rate * dist) + (weight * rate_per_kg)`.

### 2. `POST /api/corridor/search`
- **Corridor Fetching**: Redis Cache -> PostgreSQL `route_cache` -> ORS API -> Straight-Line Interpolation Fallback.
- **PostGIS Spatial Query**: Filters candidate shipments within `max_detour_km` using `ST_DWithin` and checks directionality (`delivery_fraction > pickup_fraction`) to eliminate backtracking.
- **Business Scoring**:
  $$\text{Score} = (0.4 \times \text{DetourScore}) + (0.4 \times \text{ProfitScore}) + (0.2 \times \text{CapacityScore})$$
  Returns Top 15 candidates categorized into Green ($\ge 0.7$), Yellow ($0.4 - 0.7$), and Red ($< 0.4$) badges.

### 3. `POST /api/corridor/dispatch`
- Executes transaction isolation with pessimistic row locking (`SELECT ... FOR UPDATE`).
- Rejects dispatches with HTTP 409 Conflict if any shipment is already assigned.
- Validates route continuity (`validateNoLargeGaps`).
- Atomically updates status and records idempotency key before calling post-commit VROOM route sequencing (with Nearest-Neighbor fallback).

---

## 5. Setup & Running Instructions

### Prerequisites
- Node.js (v18+)
- npm

### Quickstart (Zero-Dependency Mode)
The application includes a built-in embedded spatial DB adapter powered by Turf.js, allowing full testing, UI evaluation, and concurrency testing without local Postgres installation.

1. **Install Dependencies & Start Backend**:
   ```bash
   cd server
   npm install
   npm start
   ```

2. **Start Frontend Dashboard**:
   ```bash
   cd client
   npm install
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

3. **Run Concurrency Load Test**:
   ```bash
   cd server
   npm run test:concurrency
   ```

4. **Run Performance Benchmarks**:
   ```bash
   cd server
   npm run benchmark
   ```

---

## 6. Resume & Technical Highlights

- *Built a geospatial decision-support system for logistics dispatch, using PostGIS (GIST-indexed spatial queries) to filter candidate shipments along a truck's route within a configurable detour threshold.*
- *Designed a business scoring model normalizing detour distance, profitability, and capacity utilization into a ranked, color-coded recommendation list for human dispatcher review.*
- *Prevented double-assignment of shipments under concurrent dispatch requests using PostgreSQL pessimistic locking (`SELECT ... FOR UPDATE`) with idempotency keys, verified with zero collisions under N concurrent requests in load testing.*
- *Built graceful-degradation fallbacks for external routing dependencies (OpenRouteService, VROOM), including Redis/DB-backed route caching and a nearest-neighbor sequencing fallback, ensuring system availability during third-party API outages.*
