# Mountain Hut application

This directory contains the React/Vite frontend, Express API, PostgreSQL schema, and design prototype. In development, Docker Compose runs PostgreSQL, Mailpit and Adminer. The release is a single Docker image: see [Run the release with Docker](../README.md#run-the-release-with-docker), and the [Docker release guide](../documentation/docker-release.md) to build or publish it.

The application includes MH-01 through MH-12 and MH-20 through MH-24. See the [implementation status](../documentation/implementation-status.md).

## Directory map

| Directory | Contents |
| --- | --- |
| `frontend/` | React pages, API clients, and Vitest unit/integration tests |
| `backend/` | Express routes, controllers, services, SQL repositories, email templates, and Node.js tests |
| `docker/` | Environment example, development PostgreSQL/Mailpit/Adminer Compose services, schema, development seed, and the release image (`Dockerfile`, `start.sh`, `secrets.env.example`) |
| `figmaPrototype/` | Design flows and static screen exports; availability is documented separately from the design |

## Run locally

1. Configure `App/docker/.env` and start PostgreSQL with Docker Compose, with the test data if you want them. See [Database setup](../README.md#database-setup).
2. Start the backend in one terminal. From `App/backend`, run `npm ci` and then `npm run dev`. See [Running the backend](../README.md#running-the-backend).
3. Start the frontend in a second terminal. From `App/frontend`, run `npm ci` and then `npm run dev`. See [Running the frontend](../README.md#running-the-frontend).

Open [the application](http://localhost:5173). The API base URL is `http://localhost:4000/api/v1`.

Use [Mailpit](../README.md#emails-development-only) to inspect booking and missing-hiker alert emails and open recovery links during development, and [Adminer](../README.md#adminer-development-only) to browse the database.

## Validate locally

Run the frontend and backend tests as described in [Tests](../README.md#tests). The [testing guide](../documentation/testing.md) records the latest results and the browser checks.

## Developer documentation

- [Documentation index](../documentation/README.md)
- [Implementation status](../documentation/implementation-status.md)
- [Backend guide](backend/README.md) and [frontend guide](frontend/README.md)
- [Architecture](../documentation/architecture-diagram.md)
- [API reference](../documentation/api.md)
- [Database organization](../documentation/database.md)
- [Story technical guides](../documentation/README.md#story-guides)
- [Testing](../documentation/testing.md)
- [Docker release guide](../documentation/docker-release.md)
