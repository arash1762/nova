# NOVA Workshop Intelligence

## Goal
Capture real workshop service events and convert permitted, de-identified product usage into regional demand signals for Phoenix 72.

## Current endpoints
All endpoints require the existing NOVA dashboard session and the configured dashboard origin.

- `GET /api/dashboard/service-data`: verified vehicle catalog plus the signed-in owner's private service history.
- `POST /api/dashboard/service-records`: create a service record.
- `GET /api/dashboard/service-analytics`: aggregate oil, oil-filter, air-filter, vehicle and regional counts from records where `consent_analytics = 1`.

## Data separation
- Customer name and phone are stored only in the private service record.
- Market analytics never return customer identifiers or individual service records.
- Groups with fewer than five permitted service records are suppressed.
- Actual engine oil / filters are stored separately from NOVA's recommended oil.
- Gearbox oil is captured separately from engine oil.

## Vehicle catalog
`vehicle_catalog` stores exact variants, engine/transmission identifiers, oil capacities/specifications, filter part codes and source provenance. Entries are intended to remain pending until an authoritative manual or manufacturer source is checked. Only `verified` entries are exposed to the service-page vehicle selector. Do not populate technical values from model guesses or generic AI output.

## Known scope limitation
The current dashboard authentication is single-owner. Before external workshops can use NOVA as a SaaS product, tenant registration, shop-scoped authentication, shop-level analytics consent, data export/deletion and isolation tests must be implemented. Do not expose one shop's private service records to another shop.
