<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/console/public/brand/logo-lockup-dark.png">
    <img src="apps/console/public/brand/logo-lockup-light.png" width="380" alt="SynapseCity">
  </picture>
</p>

<h3 align="center">Open-source Tier-3 urban infrastructure operations, public GIS map, and citizen reporting</h3>

<p align="center">
  <a href="https://github.com/vku-open-source-2026/SynapseCity/actions/workflows/ci.yml"><img src="https://github.com/vku-open-source-2026/SynapseCity/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/vku-open-source-2026/SynapseCity/actions/workflows/release.yml"><img src="https://github.com/vku-open-source-2026/SynapseCity/actions/workflows/release.yml/badge.svg" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License"></a>
  <a href="https://opendatacommons.org/licenses/pddl/1-0/"><img src="https://img.shields.io/badge/data-PDDL--1.0-brightgreen" alt="Data License"></a>
</p>

<p align="center">
  <a href="https://synapsecity.sbs">Live Portal</a> ·
  <a href="https://synapsecity.sbs/map">Public Asset Map</a> ·
  <a href="https://synapsecity.sbs/docs">Open API Docs</a> ·
  <a href="https://synapsedx.sbs/workspace">Operator Workspace</a> ·
  <a href="https://sos.synapsecity.sbs">Sibling App: SynapseCitySOS</a>
</p>

---

**SynapseCity** is the urban infrastructure domain product (Tier 3) of the Synapse platform. It manages the full lifecycle of physical city assets—GIS registries, QR/NFC lookups, citizen incident reports, IoT sensor telemetry, preventive maintenance, budgets, and open community GIS contributions—built strictly on **SynapseDX** (`@synapsedx/capabilities`) with zero direct database or sibling-product coupling.

## Preview

| Public Infrastructure Map (`synapsecity.sbs/map`) | Community GIS Contribution Portal (`contribution.synapsecity.sbs`) |
| :---: | :---: |
| ![SynapseCity Asset Map](docs/screenshots/asset-map-light.png) | ![SynapseCity Contribution Portal](docs/screenshots/contribution-map-light.png) |

<p align="center">
  <img src="docs/screenshots/landing-light.png" width="88%" alt="SynapseCity Public Portal">
</p>

### Demo

![SynapseCity closed-loop urban operations demo](docs/demos/synapsecity.gif)

End-to-end screen recording with real clicks and English captions (~35s):
1. **Citizen Portal (`synapsecity.sbs/map`)** — Inspect a live Da Nang infrastructure asset on the public GIS map and open its lifecycle detail view.
2. **Field Incident Submission (`synapsecity.sbs/public/report`)** — Submit a geo-tagged Vietnamese field report and receive a PII-safe `#INC-2026-…` tracking code.
3. **City Command Center (`synapsedx.sbs/workspace?product=city`)** — Open **Incident desk** to locate that exact `#INC-2026-…` report synced live into Tier-2, then switch to **Maintenance workshop** for work order dispatch (`Create a work order`).
4. **Urban Telemetry & AI Assistant (`Overview`)** — Review live KPIs, VietMap GIS, and context-aware AI Assistant prompts (`Summarize this page` + `What should I do next?`; temporary demo incident deleted afterwards via Tier-2 API).

Full-quality video: [synapsecity.mp4](docs/demos/synapsecity.mp4) · Poster: [synapsecity-poster.png](docs/demos/synapsecity-poster.png). Recorded 2026-12-02 against the live deployment.

## Key Features

- **Public GIS Asset Map & Lookup** — Browse street lights, drains, charging stations, and sensors with QR/NFC asset codes and aggregated maintenance summaries.
- **Anonymous Citizen Reporting** — Submit geo-tagged infrastructure issues with photos (`edit_token` + Turnstile protection) and track resolution status without an account.
- **Operator & Technician Workflows** — Manage assets, IoT alerts, work orders, budgets, and operational CSV/JSON reports via portable **SynapseDX** workspace plugins (`plugins/`).
- **Community GIS Contribution Portal** — Dedicated service and UI (`contribution.synapsecity.sbs`) for crowd-sourced infrastructure submissions, moderation, and leaderboards.
- **Native Android App & 4×3 Widget** — GPS asset radar, QR/NFC scanner, citizen reporting, and home-screen status widget (`mobile/`).

## Architecture

<p align="center">
  <img src="docs/screenshots/architecture-light.png" width="100%" alt="SynapseCity Tier-3 Urban Infrastructure Architecture">
</p>

> **Isolated VPC & Product Boundary:** SynapseCity runs with zero direct database access—publishing `:8085` via Tier-1 **SynapseDNS & Synapse Tunnel** (`synapseone tunnel run`) while routing all `@synapsedx/capabilities` SDK calls to **SynapseDX (Tier 2)** (over HTTPS tunnel in isolated VPCs, or direct HTTP in local Docker). SynapseCity owns physical urban infrastructure only; emergency operations live in its sibling product, [SynapseCitySOS](https://github.com/vku-open-source-2026/SynapseCitySOS) ([PRODUCT_BOUNDARY.md](PRODUCT_BOUNDARY.md)).

```mermaid
erDiagram
    city-assets |o..o{ city-incidents : "asset_id"
    city-incidents ||..o| city-incident-internal : "incident_id"
    city-assets |o..o{ city-maintenance : "asset_id"
    city-assets |o..o{ city-iot-sensors : "asset_id"
    city-iot-sensors |o..o{ city-iot-readings : "sensor_id"
    city-assets |o..o{ city-alerts : "asset_id"
    city-alerts |o..o{ city-maintenance : "source_alert_id"
    city-assets |o..o{ city-reports : "asset_id"
    city-assets {
        string id
        string asset_code
        object geometry
    }
    city-incidents {
        string id
        string asset_id
        string incident_number
        string status
        boolean public_visible
    }
    city-incident-internal {
        string id "internal- plus incident ID"
        string incident_id
        string internal_notes
    }
    city-maintenance {
        string id
        string asset_id
        string source_alert_id
        string status
    }
    city-iot-sensors {
        string id
        string asset_id
        string sensor_type
    }
    city-iot-readings {
        string id
        string sensor_id
        number value
        string timestamp
    }
    city-alerts {
        string id
        string asset_id
        string severity
        string status
    }
    city-reports {
        string id
        string asset_id
        string report_type
        string format
    }
```

## Quickstart

### 1. Query the Live Open API (Zero Setup)

Published city infrastructure datasets are available anonymously under **PDDL-1.0**:

```bash
# List published infrastructure assets
curl -s "https://synapsecity.sbs/v1/public/assets?limit=2"

# Inspect a single asset and its maintenance summary
curl -s "https://synapsecity.sbs/v1/public/assets/DN-LIGHT-0001"
curl -s "https://synapsecity.sbs/v1/public/assets/DN-LIGHT-0001/maintenance-summary"
```

### 2. Self-Host with Docker Compose (Recommended)

Requires **Docker Engine 24+** and **Docker Compose v2.24+**. Because **SynapseCity** (Tier 3) runs strictly on **SynapseDX** (Tier 2) — which authenticates credentials through **SynapseOne** (Tier 1) — you need a scoped API key (`SYNAPSEDX_API_KEY`) and the Tier-2 base URL (`SYNAPSEDX_BASE_URL`):

1. **Obtain an API Key (`SYNAPSEDX_API_KEY`):**
   - Create an account-scoped Tier-1 API key (`synapseone_...`) in the SynapseOne Admin Console ([`cloud.synapseone.space`](https://cloud.synapseone.space) → **Keys**, or your self-hosted SynapseOne console) for the organization connected to your SynapseDX deployment.

2. **Configure `.env` (`SYNAPSEDX_API_KEY` & `SYNAPSEDX_BASE_URL`):**

   ```bash
   git clone https://github.com/vku-open-source-2026/SynapseCity.git
   cd SynapseCity
   cp .env.example .env
   ```

   Edit `.env` to set your API key and Tier-2 base URL:

   ```dotenv
   # Required for private dataset/record writes & IoT telemetry bridge
   SYNAPSEDX_API_KEY=synapseone_<your_api_key>
   CONTRIBUTION_SYNAPSEDX_API_KEY=synapseone_<your_api_key>
   AUTH_SECRET=<generate_a_strong_random_secret>

   # Case A — Default (connect to the public SynapseDX platform):
   SYNAPSEDX_BASE_URL=https://synapsedx.sbs
   CONTRIBUTION_SYNAPSEDX_BASE_URL=https://synapsedx.sbs

   # Case B — Self-hosted SynapseDX (override the base URL):
   # Point to your self-hosted Tier-2 HTTPS gateway (or local gateway port with
   # ALLOW_LOCAL_DEPENDENCIES=true for local development)
   # SYNAPSEDX_BASE_URL=https://dx.your-domain.example
   # CONTRIBUTION_SYNAPSEDX_BASE_URL=https://dx.your-domain.example
   ```

3. **Start the stack:**

   ```bash
   export SYNAPSECITY_VERSION=v0.3.0    # or latest
   docker compose pull
   docker compose up -d --no-build
   curl http://127.0.0.1:8085/health
   ```

### 3. Run Locally from Source

Requires **Node.js 20+**, **Rust 1.82+**, and **Docker Compose v2.24+**:

```bash
npm ci
npm run check:release
npm run build

# Start the Rust city-service against public or self-hosted Tier-2 SynapseDX
SYNAPSEDX_BASE_URL=https://synapsedx.sbs \
SYNAPSEDX_API_KEY=synapseone_<your_api_key> \
  npm run start:service

# In a second terminal, run the web console
npm run dev --workspace=@synapsecity/console
```

## Usage

### Public Open Data Endpoints

| Method & Path | Description |
| :--- | :--- |
| `GET /v1/public/assets` | List published assets (`id`, `asset_code`, `category`, `status`, `location`). |
| `GET /v1/public/assets/:code` | Fetch asset details by record ID or human-readable `asset_code`. |
| `GET /v1/public/assets/:code/qr-code` | Retrieve QR payload for on-site physical asset labels. |
| `GET /v1/public/assets/:code/maintenance-summary` | Read aggregate maintenance counts and latest completed work type. |
| `GET /v1/public/incidents` | List sanitized public infrastructure incident reports. |
| `POST /v1/public/incidents` | File a new citizen report (returns a one-time `edit_token` for photo uploads). |

File a citizen incident report from the command line:

```bash
curl -X POST "https://synapsecity.sbs/v1/public/incidents" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Street light outage on Le Duan",
    "category": "lighting",
    "severity": "medium",
    "asset_code": "DN-LIGHT-0001",
    "location": { "address": "Le Duan, Hai Chau, Da Nang", "coordinates": [108.2208, 16.0718] }
  }'
```

### Importing Workspace Plugins into SynapseDX & Demo Seed

All internal operator, manager, technician, and volunteer work interfaces run inside the Tier-2 **SynapseDX Operator Workspace** (`/workspace`) and are shipped as declarative JSON plugin bundles in [`plugins/`](plugins/README.md) (`plugins/*.plugin.json`) with backing workflow definitions in [`plugins/workflows/`](plugins/workflows/README.md).

#### 1. Validate Local Plugin Bundles

```bash
npm run plugins:check   # validate all 15 plugins/*.plugin.json bundles & checksums
npm run plugins:pins    # verify workflowRef checksum pins against plugins/workflows/*.workflow.json
```

#### 2. Import Plugins into SynapseDX (CLI or Studio UI)

- **Option A — Via the Plugin Bundle CLI:**
  Provide an organization administrator Bearer token in `SYNAPSEDX_TOKEN` (and set `SYNAPSEDX_BASE_URL` or pass `--base-url https://dx.your-domain.example` if self-hosting SynapseDX):

  ```bash
  export SYNAPSEDX_TOKEN="<your_dx_admin_bearer_token>"
  # Optional when self-hosting SynapseDX (must be a public HTTPS origin):
  export SYNAPSEDX_BASE_URL="https://synapsedx.sbs"

  # Import a single plugin bundle as a draft
  npm run plugins:import -- --file plugins/city-operations-overview.plugin.json

  # Or import every City plugin bundle in plugins/
  for f in plugins/*.plugin.json; do
    npm run plugins:import -- --file "$f"
  done
  ```

- **Option B — Via the SynapseDX Workspace Studio UI (Bulk Import):**
  1. Sign in as an organization administrator at [`https://synapsedx.sbs/admin/workspaces`](https://synapsedx.sbs/admin/workspaces) (or `https://<your-synapsedx-domain>/admin/workspaces`).
  2. Ensure the backing workflow artifacts from `plugins/workflows/*.workflow.json` are imported under **Admin → Workflows** (`/admin/workflows`) and bound to the organization's `synapsedx-organization` API-key credential.
  3. In **Workspace Studio**, select product **SynapseCity (`city`)** → **Builder** tab → click **Import** (or **Bulk Import**) and upload the `plugins/*.plugin.json` files.

#### 3. Publish & Install for the Organization

Imported bundles are created in **`draft`** state and are never auto-published:
1. In **Workspace Studio → Builder**, review each imported draft and click **Publish** to lock an immutable versioned snapshot.
2. Switch to the **Organization install** tab and click **Install** on each published plugin (assigning target roles: `admin`, `manager`, `technician`, `volunteer`).
3. Organization members can now access the live City operational pages at [`/workspace?product=city`](https://synapsedx.sbs/workspace?product=city).

#### 4. Demo Seed

Seed or reset the reproducible 15-minute OLP demo dataset ([docs/DEMO_PACK.md](docs/DEMO_PACK.md)):

```bash
CITY_DEMO_TOKEN=<token> npm run demo:seed
CITY_DEMO_TOKEN=<token> npm run demo:reset
```

### Android Client & Home-Screen Widget

- **Signed APK:** <https://synapsedx.sbs/v1/capabilities/public/files/synapsecity-android-0.1.1-arm64-x86_64/content>
- **GitHub Release:** [`mobile-v0.1.1`](https://github.com/vku-open-source-2026/SynapseCity/releases/tag/mobile-v0.1.1) (`SHA-256: dce9b691ef578d81370b86d7ef767b3eb12aa96e7c149cd7001698a6c0515aa5`)

Build and verify from source ([mobile/README.md](mobile/README.md)):

```bash
cd mobile
npm ci
npm run verify
npm run build:android
```

## Testing & Contributing

```bash
npm test
npm run test:tier-boundary
npm run test:public-only
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [PRODUCT_BOUNDARY.md](PRODUCT_BOUNDARY.md), and [CHANGELOG.md](CHANGELOG.md) before opening a pull request.

## License

Source code is licensed under [Apache-2.0](LICENSE) (see [NOTICE](NOTICE) and [THIRD-PARTY.md](THIRD-PARTY.md)). Published city infrastructure datasets are dedicated to the public domain under **PDDL-1.0**.
