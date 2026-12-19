# Mountain Hut | Team 09

<div align="center">
  <p><strong>A digital companion for hikers and mountain-hut staff.</strong></p>
  <img src="App/frontend/public/images/rifugio.jpg" alt="Mountain hut in an alpine landscape" width="100%">
  <p><strong>React 18</strong> · <strong>Vite 8</strong> · <strong>Express 5</strong> · <strong>PostgreSQL</strong></p>
</div>

The application includes MH-01 through MH-12 (meal bookings and hut management) and MH-20 through MH-24 (hike registration, active hikes, safe arrival, party members and missing-hiker alerts), employee accounts with mandatory password changes, and email password recovery. See the [implementation status](documentation/implementation-status.md).

Developed by Team 09 as the semester project for the **Software Engineering II** course at Politecnico di Torino.

**Explore:** [Run with Docker](#run-the-release-with-docker) · [Documentation index](documentation/README.md) · [Architecture](#architecture) · [Data model](#data-model) · [Getting started](#database-setup) · [Tests](#tests)

## About the project

Mountain huts offer food, shelter and a place to sleep to people travelling in the mountains. Space, supplies and staff time are limited, and visitors' plans change with the weather. Requests arrive through the web, by phone or in person, which makes it easy for staff to lose track of changes or overbook the hut.

This application gives hikers and the hut team a shared, up-to-date view of what is booked and what is still available. Hikers can plan their stop with confidence. Staff can make good use of limited resources and keep track of the guests they are expecting.

### Who uses it

| Role         | Description                                                                  |
| ------------ | ---------------------------------------------------------------------------- |
| **User**     | Anyone visiting the public web pages.                                        |
| **Hiker**    | A registered user booking for a party, or a temporary guest recorded by staff without login access. |
| **Employee** | A member of the hut team handling day-to-day operations.                     |
| **Warden**   | The hut manager. Oversees services and can do everything an employee can.    |

### Current implementation

Each capability links to its technical guide, with the rules, the API, the pages and the concurrency of the story.

| Story | Implemented capability | Main behavior |
| --- | --- | --- |
| MH-01 | [Book a table](documentation/stories_detail/MH-01-book-a-table.md) | A hiker books a party into a meal slot; seats are allocated to the slot's tables. |
| MH-02 | [Define slot capacity](documentation/stories_detail/MH-02-define-slot-capacity.md) | Staff define meal slots and their table and seat layout. |
| MH-03 | [Receive confirmation](documentation/stories_detail/MH-03-receive-confirmation.md) | The backend attempts to email a booking confirmation after the reservation succeeds. |
| MH-04 | [Check availability](documentation/stories_detail/MH-04-check-availability.md) | Visitors can query remaining seats; this read is advisory and does not hold capacity. |
| MH-05 | [Party requirements](documentation/stories_detail/MH-05-party-requirements.md) | When booking, a hiker lists dietary restrictions and allergies for parts of the party, each with an allergy flag; staff see the bookings of each day with tables and requirements, allergies highlighted. |
| MH-06 | [Change a booking](documentation/stories_detail/MH-06-change-a-booking.md) | A hiker sees their current and upcoming bookings and changes the slot, party size or requirements up to 48 hours before the slot; seats are reassigned and an update email is sent. |
| MH-07 | [Reserve for a hiker](documentation/stories_detail/MH-07-reserve-for-a-hiker.md) | Staff book for an existing hiker, a new full account, or a temporary guest. A new full account changes its temporary password at first sign-in. Email recovery links can be used once and expire after 24 hours. |
| MH-08 | [Cancel a booking](documentation/stories_detail/MH-08-cancel-a-booking.md) | Hikers cancel their own bookings until the slot ends; staff see the cancellations but cannot cancel. Cancellation releases seats and sends an email when the hiker has an email address. |
| MH-09 | [Repeat a weekly schedule](documentation/stories_detail/MH-09-repeat-a-weekly-schedule.md) | Staff copy the meal slots and tables of one week into 1 to 12 future weeks, optionally with their menus. Target weeks with bookings are never replaced. |
| MH-10 | [Define menus](documentation/stories_detail/MH-10-define-menus.md) | Staff write, change, or remove the menu of each slot before it starts, with bold, italic, and lists, and can reuse a previous menu. |
| MH-11 | [View meal details](documentation/stories_detail/MH-11-view-meal-details.md) | Anyone, logged in or not, sees the meal slots of a day with their free seats and menus, and goes from a slot to the availability check. |
| MH-12 | [Monitor occupancy](documentation/stories_detail/MH-12-monitor-occupancy.md) | Staff see booked and free seats by week, day, slot and table, with a daily total for the kitchen. |
| MH-20 | [Register a hike](documentation/stories_detail/MH-20-register-a-hike.md) | Before leaving, a hiker registers the destination, route, passage points, departure and expected return, or starts from a predefined hike. Hikes of the same hiker cannot overlap. |
| MH-21 | [View active hikes](documentation/stories_detail/MH-21-view-active-hikes.md) | Staff see every hiker who is out, earliest expected return first, with their phone, the party size, and whether they are in progress, late or missing. The list refreshes every minute. |
| MH-22 | [Confirm safe arrival](documentation/stories_detail/MH-22-confirm-safe-arrival.md) | A hiker marks their hike as completed when back, or cancels it before the departure. Each hike shows its status, and a late hike reminds the hiker to mark it. |
| MH-23 | [Register party members](documentation/stories_detail/MH-23-register-party-members.md) | With the hike, a hiker can give the number of people in the party and the details of the members they know, and change them until the departure. |
| MH-24 | [Identify overdue hikers](documentation/stories_detail/MH-24-identify-overdue-hikers.md) | A hiker not back 2 hours after the expected return is considered missing: staff get a pop-up and the wardens an email, every hour up to 6 hours late, and a return alert when the hiker marks the hike as completed. |

Giving the warden the emergency contact, notes and party members of an overdue hike (MH-25) is not implemented.

See [context.md](context.md) for the full domain description and terminology.

## Architecture

<p align="center">
  <a href="documentation/images/architecture-overview.svg">
    <img src="documentation/images/architecture-overview.svg" alt="Mountain Hut client, API, services, PostgreSQL, and SMTP architecture" width="100%">
  </a>
</p>

The browser communicates with a versioned Express API. The backend separates routes, controllers, services, and PostgreSQL repositories. Staff booking reuses table allocation and confirmation delivery, while a separate recovery email sends password-reset links. The API server also runs the MH-24 alert job every minute, which creates the missing-hiker alerts and emails them to the wardens. In development, Docker Compose runs PostgreSQL, Mailpit and Adminer (see [Database setup](#database-setup)).

| Layer | Responsibility |
| --- | --- |
| Frontend | React pages for hikers and staff, and the staff alert pop-ups; cookie-authenticated API requests |
| API | Express routes, request handling, authentication, role checks, and error responses |
| Domain | Hiker/staff booking allocation, guest creation, slot/table management, weekly schedule copy, menus, availability, occupancy, hike registration, party, completion and active hikes, missing-hiker alerts, and password recovery |
| Background job | The MH-24 alert job, started with the server and run every minute; a PostgreSQL advisory lock keeps one run at a time |
| Persistence | PostgreSQL accessed through the `pg` connection pool |
| Messaging | Nodemailer sends booking confirmation, update, cancellation, password-reset, and missing-hiker and hiker-returned emails through configured SMTP |

See the [backend architecture and component reference](App/backend/README.md) and [API documentation](documentation/api.md) for more detail.

## Data model

<p align="center">
  <a href="documentation/images/data-model.svg">
    <img src="documentation/images/data-model.svg" alt="PostgreSQL entity relationship diagram for Mountain Hut" width="100%">
  </a>
</p>

The schema has eleven tables and one derived view. The diagram shows the booking tables: `app_user`, `slot`, `slot_table`, `reservation`, `reservation_seat`, `reservation_requirement`, `password_reset_token`, and the `slot_table_free` view. Each slot stores its own menu. For MH-20, `hike` holds the hikes registered by each hiker, and `predefined_hike` the proposed hikes a hiker can start from. `hike_party_member` holds the known members of a hike party (MH-23), and `hike_alert` the alerts sent when a hiker is missing or returns (MH-24). Regular users have credentials; temporary hikers have neither email nor password. Staff-entered reservations record `created_by`. Recovery tokens are stored only as hashes. Slot capacity is the sum of its table seat counts; the availability view subtracts confirmed allocations. Composite foreign keys keep every reservation and its tables in the same slot.

The complete schema is in [`schema.sql`](App/docker/postgres/schema.sql); see the [database reference](documentation/database.md) for keys, constraints, and query behavior.

## Technology stack

| Area | Stack |
| --- | --- |
| Frontend | React 18, React Router 7, Vite 8, Tailwind CSS 4 |
| Backend | Node.js, Express 5, ES modules, `tsx` |
| Authentication | JSON Web Tokens in HTTP-only cookies |
| Database | PostgreSQL via `pg`; Docker Compose uses PostgreSQL 16 |
| Email | Nodemailer and React Email over SMTP |
| Frontend tests | Vitest and Testing Library |
| Backend tests | Node.js test runner with `tsx` |

The package manifests and lockfiles record dependency versions. The local preview and tests were verified with Node.js 22.14, npm 10.9, and PostgreSQL 17. See the [frontend guide](App/frontend/README.md), [backend guide](App/backend/README.md), and [App documentation index](App/README.md).

<details>
  <summary>View the original home-page design prototype</summary>
  <p align="center">
    <img src="App/figmaPrototype/exports/screens/FirstDesignPrototype/00-HomePage.jpg" alt="Early Mountain Hut home-page design prototype" width="85%">
  </p>
  <p><em>This is an early design reference in Italian, not a screenshot of the current application. Feature implementation varies by user story.</em></p>
</details>

## Run the release with Docker

One Docker image with everything: the app, the API, PostgreSQL with test data, and a [Mailpit](https://mailpit.axllent.org/) inbox with a copy of every email. It runs on Intel/AMD and ARM.

**Image:** [`mountainhutteam09/mountainhut:latest`](https://hub.docker.com/r/mountainhutteam09/mountainhut), the newest release. Each sprint's zip runs that sprint's exact version.

### Start

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine on Linux), start it, and wait until it says **Engine running** (bottom left of its window).
2. Unzip `Team09-secrets.zip` from the Elaborati section of the portal. It has `secrets.env`, the passwords the container needs (use it as it is, don't edit it, and keep it private; they are not in the image or this repository), and `HOW-TO-RUN.txt`, these steps on one page for that sprint's version.
3. Open a terminal in that folder. On macOS, open Terminal, type `cd ` (with a space), drag the folder into the window and press Enter. On Windows, right-click inside the folder and choose **Open in Terminal** (on Windows 10: Shift + right-click, **Open PowerShell window here**). Then copy all lines of the command for your system. On macOS and Linux:

   ```bash
   docker run -d --pull always --name mountainhut \
     --env-file secrets.env \
     -p 127.0.0.1:8080:8080 -p 127.0.0.1:8025:8025 \
     -v mountainhut-data:/var/lib/postgresql/data \
     mountainhutteam09/mountainhut:latest
   ```

   On Windows, in PowerShell:

   ```powershell
   docker run -d --pull always --name mountainhut `
     --env-file secrets.env `
     -p 127.0.0.1:8080:8080 -p 127.0.0.1:8025:8025 `
     -v mountainhut-data:/var/lib/postgresql/data `
     mountainhutteam09/mountainhut:latest
   ```

   The first time, Docker downloads the image (a few minutes). Then the command prints a long id: that is normal, the app is starting.

4. In the same terminal, run `docker ps` every few seconds until the STATUS of the `mountainhut` line says `Up ... (healthy)` (10–20 seconds; Docker Desktop shows it under **Containers** too). If it says `(unhealthy)`, or the line is missing, see [If something goes wrong](#if-something-goes-wrong). Then open in your browser:
   - the app: <http://localhost:8080>
   - the email inbox: <http://localhost:8025> (booking confirmations, updates, cancellations, password-reset links, and the missing-hiker and hiker-returned emails to the wardens)
5. Sign in with one of the [test users](#test-users) below, or register a hiker with your own email address.

`127.0.0.1` keeps the app and the inbox private to your computer. Every email appears in Mailpit and is also sent to its real address through the project Gmail account: the emails of the test hikers and of the warden go to the team inbox, the emails of the test employees stay in Mailpit. To receive the emails in your own mailbox, register a new hiker with your own address.

### Test users

The test data includes these accounts. They are test accounts: never use these passwords anywhere else.

| Role            | Name           | Email                            | Password                   | Must change password |
| --------------- | -------------- | -------------------------------- | -------------------------- | -------------------- |
| warden          | Marco Rossi    | `mountainhut.09+warden@gmail.com` | `Warden123!`               | No                   |
| employee        | Giulia Bianchi | `giulia@rifugio.it`              | `Employee123!`             | No                   |
| employee        | Luca Verdi     | `luca@rifugio.it`                | `Employee123!`             | No                   |
| employee        | Alessandro Serra | `alessandro@rifugio.it`          | `Fake123!`                 | Yes                  |
| hiker           | Anna Neri      | `mountainhut.09+anna@gmail.com`  | `Hiker123!`                | No                   |
| hiker           | Paolo Gallo     | `mountainhut.09+paolo@gmail.com` | `Hiker123!`                | No                   |
| hiker           | Sara Conti      | `mountainhut.09+sara@gmail.com`   | `Hiker123!`                | No                   |
| hiker           | Tom Smith       | `mountainhut.09+tom@gmail.com`    | `Hiker123!`                | No                   |
| hiker           | Elena Fontana   | `mountainhut.09+elena@gmail.com`  | `Fake123!`                 | Yes                  |
| hiker           | Nicolò D'Amico  | `mountainhut.09+nicolo@gmail.com` | `Hiker123!`                | No                   |
| hiker           | Chiara Ferrari  | `mountainhut.09+chiara@gmail.com` | `Hiker123!`                | No                   |
| hiker           | Matteo Ricci    | `mountainhut.09+matteo@gmail.com` | `Hiker123!`                | No                   |
| hiker           | Laura Bassi     | `mountainhut.09+laura@gmail.com`  | `Fake123!`                 | Yes                  |
| hiker           | Maria Chiara De Luca | `mountainhut.09+mariachiara@gmail.com` | `Hiker123!`     | No                   |
| temporary hiker | Giovanni Riva | N/A                              | Cannot log in              | N/A                  |
| temporary hiker | Rosa Bruno    | N/A                              | Cannot log in              | N/A                  |
| temporary hiker | Paolo Gallo   | N/A                              | Cannot log in              | N/A                  |

Alessandro, Elena and Laura must change their temporary password at first sign-in. Giovanni, Rosa and the temporary Paolo Gallo are guests recorded by staff and cannot sign in; the temporary Paolo Gallo has the same name as the registered hiker but a different phone.

### What to try

| Role | Test users | Stories |
| --- | --- | --- |
| Visitor | none | See meal times, free seats and menus under **Meals & menus** (MH-11), check availability (MH-04), register |
| Hiker | Anna, Paolo, Sara, Tom, Nicolò, Chiara, Matteo, Maria Chiara; Elena and Laura must change their password first | Book with party requirements (MH-01, MH-05), get the confirmation email (MH-03), change or cancel it under **My bookings** (MH-06, MH-08), register a planned hike with its party under **My hikes** and change the party until the departure (MH-20, MH-23), cancel a planned hike or mark a hike in progress as completed (MH-22) |
| Employee | Giulia, Luca | Define slots and tables, or copy a whole week, under **Time slots** (MH-02, MH-09), write the menus under **Menus** (MH-10), see a day's bookings and cancellations (MH-05, MH-08), reserve for a hiker (MH-07), check booked and free seats under **Occupancy** (MH-12), monitor the hikers who are out under **Active hikes** (MH-21), and see the missing-hiker pop-up (MH-24) |
| Warden | Marco | Everything an employee does, plus employee accounts and the missing-hiker emails (MH-24) |

**Forgot password?** on the sign-in page sends a reset link to Mailpit.

The test hikes are placed around the day the data is loaded: Anna has a hike in progress and a planned one, and Tom is a missing hiker. Signed in as staff, the missing-hiker pop-up appears on any page and **Active hikes** shows Tom as **Missing**. Signed in as Tom, mark that hike as completed under **My hikes**: within a minute staff get a return pop-up and the wardens a return email. Signed in as staff, the home page shows the current or next meal service of the day with its free seats, and links to every staff tool; wardens also find the employee accounts there. On screens narrower than 1280 px the staff links are in the menu button.

### Manage the container

| Task | Command |
| --- | --- |
| Logs | `docker logs -f mountainhut` |
| Stop, start again (data is kept) | `docker stop mountainhut`, `docker start mountainhut` |
| Fresh test data, or a new release | `docker rm -f mountainhut`, `docker volume rm mountainhut-data`, then step 3 |
| Database shell | `docker exec -it mountainhut psql -U mountainhut -d mountainhut_db` |

If you get a new `secrets.env`, for example from a newer zip, run `docker rm -f mountainhut` and step 3 again: a restart keeps the old values. The data is kept.

### If something goes wrong

| Problem | Fix |
| --- | --- |
| Port 8080 or 8025 already in use | `docker rm -f mountainhut`, then step 3 with the `-p` line replaced by `-p 127.0.0.1:18080:8080 -p 127.0.0.1:18025:8025 -e CLIENT_URL=http://localhost:18080`, and open <http://localhost:18080> and <http://localhost:18025> |
| `open secrets.env: no such file or directory` | Open the terminal in the folder that contains `secrets.env` (step 3) and run the command again |
| `The container name "/mountainhut" is already in use` | `docker start mountainhut`, or remove it as in "Fresh test data" |
| The `mountainhut` line is missing from `docker ps` (the container stopped) | `docker logs mountainhut` says why. For `Missing DB_PASSWORD JWT_SECRET`, unzip `secrets.env` again from the zip and check the command has `--env-file secrets.env`. Then `docker rm mountainhut` and step 3 |
| `docker ps` says `(unhealthy)` | Start from scratch: `docker rm -f mountainhut`, `docker volume rm mountainhut-data`, then step 3 |
| No email in a real inbox, or an email takes about 10 seconds | The copy is in Mailpit. Look for `Email relay off` or `[relay] error` in `docker logs mountainhut`, then run `docker restart mountainhut`. Also check the spam folder |

To build or publish the image, see the [Docker release guide](documentation/docker-release.md).

## Database setup

The commands in this section and in the following ones are for Bash: on Windows, use Git Bash.

The backend connects to PostgreSQL through `pg`. Docker Compose runs PostgreSQL 16 in a container; the commands below run from `App/docker`.

### Create the database

1. Create the environment file:

   ```bash
   cp App/docker/.env.example App/docker/.env
   ```

2. Edit `App/docker/.env` and set `DB_USER` and `DB_PASSWORD` to your preferred credentials. You can also change `DB_NAME` and `DB_PORT` if needed. Replace the example `JWT_SECRET` with a private development value. Keep `.env` local and uncommitted.
3. Change to the Docker configuration directory and start the database:

   ```bash
   cd App/docker
   docker compose up -d db
   ```

   On the first startup, PostgreSQL creates the database and the tables from `schema.sql` automatically.

4. Check that the database is running and that its tables have been created. The command reads the database schema from the container configuration:

   ```bash
   docker compose ps
   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
   ```

Stop the database without deleting its data:

```bash
docker compose down
```

### Load test data (development only)

`docker-compose.dev.yml` adds `App/docker/postgres/seed.sql` to PostgreSQL's initialization scripts. Start the database with both files:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
```

PostgreSQL runs the initialization scripts only when it creates a new, empty volume. On a fresh volume the seed loads automatically; on an existing one, use the reset command below. The seed creates the [test users](#test-users) listed in the release section and places slots, reservations and hikes in last week, this week and next week, counted from the day it runs.

To delete all the data and load the seed again, without removing the container or its volume:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec db sh -c 'dropdb -U $POSTGRES_USER --force $POSTGRES_DB && createdb -U $POSTGRES_USER $POSTGRES_DB && psql -q -v ON_ERROR_STOP=1 -U $POSTGRES_USER -d $POSTGRES_DB -f /docker-entrypoint-initdb.d/01-schema.sql -f /docker-entrypoint-initdb.d/02-seed.sql'
```

The command drops and recreates the database, then applies the current `schema.sql` and `seed.sql`, so it also picks up schema changes. Stop the backend first and start it again afterwards: the command closes every open connection, and the backend exits when its connections are closed.

### Adminer (development only)

[Adminer](https://www.adminer.org/) is a web interface to browse the tables, run queries and edit rows. `docker-compose.dev.yml` runs it as a container, so there is nothing to install: Docker downloads the `adminer` image the first time.

1. Start it with the database, from `App/docker`:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db adminer
   ```

2. Open [Adminer](http://localhost:8081) and sign in with the values from `App/docker/.env`:

   | Field    | Value                                  |
   | -------- | -------------------------------------- |
   | System   | PostgreSQL                             |
   | Server   | `db` (the Compose service name, not `localhost`) |
   | Username | `DB_USER`                              |
   | Password | `DB_PASSWORD`                          |
   | Database | `DB_NAME`                              |

3. Stop it when you are done. The database keeps running:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml stop adminer
   ```

Changes made in Adminer are written straight to the database.

### Emails (development only)

In development, `docker-compose.dev.yml` can start Mailpit, a fake SMTP server that captures confirmation, update, cancellation, password recovery, and missing-hiker alert emails in a local inbox. [Mailpit documentation](https://mailpit.axllent.org/)

1. Check that `App/docker/.env` contains the SMTP settings from `.env.example`. The default values point to Mailpit:

   | Variable                       | Default                                    | Description                                  |
   | ------------------------------ | ------------------------------------------ | -------------------------------------------- |
   | `SMTP_HOST`                    | `localhost`                                | SMTP server                                  |
   | `SMTP_PORT`                    | `1025`                                     | SMTP port                                    |
   | `SMTP_SECURE`                  | `false`                                    | `true` for TLS connections (usually port 465) |
   | `SMTP_USER`, `SMTP_PASSWORD`   | empty                                      | Credentials, not needed by Mailpit           |
   | `MAIL_FROM`                    | `"Mountain Hut <noreply@mountainhut.local>"` | Sender of the emails                         |

2. Start Mailpit from `App/docker`. This command works with the Compose database started as above.

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d mailpit
   ```

3. Open [the Mailpit inbox](http://localhost:8025). With this Compose configuration, captured emails are lost when the container is recreated. Recovery links use `CLIENT_URL`. Staff see each generated temporary password once on the reservation result screen. Temporary guests have no email address.

#### Sending real emails

To deliver real emails (e.g. for a demo), use the project Gmail account `mountainhut.09@gmail.com`. Set these values in `App/docker/.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=mountainhut.09@gmail.com
SMTP_PASSWORD=<app password>
MAIL_FROM="Mountain Hut <mountainhut.09@gmail.com>"
```

- `SMTP_PASSWORD` is a Gmail **app password** (16 characters, no spaces), not the account password. Ask the team for it. Never commit it.
- Restart the backend after changing `.env`: `npm run dev` does not reload it.
- If sending fails, the booking still succeeds and the response contains `"confirmationSent": false`. The reason is in the backend log.

## Running the backend

The backend reads its settings from `App/docker/.env`. It runs with [tsx](https://tsx.is/) instead of plain `node`, because the email templates are written in JSX. From `App/backend`:

```bash
npm ci        # first time only, and after package-lock.json changes
npm run dev   # starts the server and restarts it on every change
```

To start the server once, without restarting on changes, use `npm start` instead of `npm run dev`.

The server listens on port 4000. At startup the log shows how many variables were loaded from `App/docker/.env`.

## Running the frontend

With the backend running, open a second terminal. From `App/frontend`:

```bash
npm ci
npm run dev
```

To run the production build instead, without reloading on changes, stop `npm run dev` and use `npm run build` followed by `npm run preview`. Run `npm run build` again after every change.

Open [the frontend](http://localhost:5173). Vite always uses port 5173: if the port is taken, it stops with an error instead of moving to another one. The API base URL is `http://localhost:4000/api/v1`. Use `localhost` in your browser so it matches `CLIENT_URL` in `App/docker/.env` (default `http://localhost:5173`), which the backend uses for CORS and password-reset links.

## Tests

### Frontend tests

The frontend tests use [Vitest](https://vitest.dev/) and Testing Library, and need neither the backend nor the database. From `App/frontend`:

```bash
npm test                       # all tests
npm test -- tests/unit         # unit tests
npm test -- tests/integration  # integration tests
```

### Backend tests

The backend tests use the Node.js test runner. From `App/backend`:

```bash
npm test -- "tests/unit/**/*_test.js"                                            # unit tests
npm run test:isolated -- --test-concurrency=1 "tests/integration/**/*_test.js"   # integration tests
npm run test:isolated -- --test-concurrency=1 "tests/e2e/**/*_test.js"           # end-to-end tests
npm run test:isolated -- --test-concurrency=1                                    # all tests
```

- **Unit tests** mock the database and the email sending, so they need no PostgreSQL.
- **Integration and end-to-end tests** need PostgreSQL running (see [Create the database](#create-the-database)) and the connection in `App/docker/.env`. `test:isolated` creates a temporary schema, applies `schema.sql`, runs the tests there and drops the schema at the end, so the data in the database is not touched. The database role needs permission to create schemas.
- The end-to-end tests start the API on a random port and capture the emails with a local fake SMTP server, so they need neither the running backend nor Mailpit.
- Keep the quotes around the paths: the test runner expands the `**` patterns itself.

`npm test` without a path also runs every test, but directly against the configured database.

See the [testing guide](documentation/testing.md#latest-validation) for the latest suite, build, and browser results.

## License

This project is licensed under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)**. See the [LICENSE](LICENSE) file for the full text.

We chose GPL-3.0 because we want our software, and every modified version of it, to remain free software. Anyone may use, study, modify and redistribute it, even commercially, but anyone who distributes it or a derivative work must release the full source code under the same license. This ensures that improvements are shared back with the community and that our code cannot be turned into a closed, proprietary product.
