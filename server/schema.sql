-- FreightSync PostgreSQL + PostGIS Schema
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS trucks (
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

CREATE TABLE IF NOT EXISTS shipments (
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

CREATE INDEX IF NOT EXISTS idx_trucks_route_geom ON trucks USING GIST (route_geom);
CREATE INDEX IF NOT EXISTS idx_shipments_pickup_geom ON shipments USING GIST (pickup_geom);
CREATE INDEX IF NOT EXISTS idx_shipments_delivery_geom ON shipments USING GIST (delivery_geom);

CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id UUID REFERENCES shipments(id),
    truck_id UUID REFERENCES trucks(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    idempotency_key TEXT UNIQUE NOT NULL,
    sequence_position INT,
    UNIQUE (shipment_id)
);

CREATE TABLE IF NOT EXISTS route_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    origin_name TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    route_geom GEOMETRY(LineString, 4326) NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (origin_name, destination_name)
);

-- Enterprise Optimization Audit Trail Log Table
CREATE TABLE IF NOT EXISTS optimization_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    truck_id UUID REFERENCES trucks(id),
    idempotency_key TEXT NOT NULL,
    request_payload JSONB NOT NULL,
    response_payload JSONB NOT NULL,
    ordered_sequence JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
