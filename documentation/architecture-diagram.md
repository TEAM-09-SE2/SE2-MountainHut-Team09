# Architecture Diagram

Mountain Hut is a client-server web application. The React client calls an Express API, which coordinates booking, guest, hike and alert services, PostgreSQL transactions, and email delivery. The API server process also runs the MH-24 alert job every minute.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer"]
        BrowserA["Web browser"]
        FrontendA["React 18 and Vite"]
        BrowserA -->|"renders"| FrontendA
    end
    subgraph ApplicationLayer["Application Layer"]
        ExpressA["Express 5 REST API"]
        MiddlewareA["JWT, role, and cookie middleware"]
        RoutesA["Versioned API routes"]
        ControllersA["Controllers"]
        ServicesA["Domain services"]
        JobA["Hike alert job, every minute"]
        ExpressA --> MiddlewareA
        MiddlewareA --> RoutesA
        RoutesA --> ControllersA
        ControllersA --> ServicesA
        JobA -->|"runs the alert service"| ServicesA
    end
    subgraph DataLayer["Data Access Layer"]
        RepositoriesA["PostgreSQL repositories"]
        PoolA["pg connection pool"]
        DatabaseA[("PostgreSQL")]
        RepositoriesA --> PoolA
        PoolA --> DatabaseA
    end
    subgraph MessagingLayer["Email Delivery"]
        EmailA["Nodemailer email service"]
        SmtpA["SMTP server or Mailpit"]
        EmailA --> SmtpA
    end
    FrontendA -->|"JSON over HTTP and cookie"| ExpressA
    ServicesA -->|"queries and transactions"| RepositoriesA
    ServicesA -.->|"booking and alert mail after commit, reset links"| EmailA
```

### Technology and Data Storage

| Area | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React 18, React Router 7, Vite 8, Tailwind CSS 4 | Hiker and staff user interfaces, and the staff alert pop-ups |
| Backend | Node.js, Express 5, ES modules, `tsx` | Versioned HTTP API, server startup, and the alert job |
| Authentication | JSON Web Tokens in HTTP-only cookies | Current role/password flag loaded from PostgreSQL per protected request |
| Persistence | PostgreSQL through `pg` | Regular/temporary hikers, slots, tables, menus, reservations, requirements, reset tokens, registered and predefined hikes, party members, and hike alerts |
| Email | Nodemailer and React Email | Booking confirmation, update and cancellation, password-reset, and missing-hiker and hiker-returned messages |
| Frontend tests | Vitest and Testing Library | Component and interaction tests |
| Backend tests | Node.js test runner with `tsx` | Unit, integration, and API tests |

PostgreSQL is the only application database. The repository's Docker Compose configuration uses PostgreSQL 16; local development has also been verified with PostgreSQL 17. Docker is optional when a local PostgreSQL service and SMTP configuration are available. Mailpit is an optional development SMTP inbox, not a production dependency.

The schema defines 11 tables and 1 view. The booking tables are `app_user`, `slot`, `slot_table`, `reservation`, `reservation_seat`, `reservation_requirement`, and `password_reset_token`, plus the `slot_table_free` view; the hike tables are `hike`, `predefined_hike`, `hike_party_member`, and `hike_alert`. A slot's capacity is the sum of its table seat counts. The view derives per-table free seats from confirmed reservation allocations. Composite foreign keys in `reservation_seat` enforce that a reservation and its table belong to the same slot. See the [database documentation](./database.md).

### Key Design Decisions

- HTTP routes, controllers, domain services, and repositories form separate backend layers.
- Reservation allocation is performed as a database operation; availability (MH-04) and occupancy (MH-12) are read-only queries and do not hold seats.
- Confirmation email delivery follows the reservation write and is best-effort: a mail failure does not roll back a successful booking.
- Staff booking creates a new full/temporary hiker and their reservation in one transaction. It shares table allocation and booking-email services with web booking, but uses its own orchestrator and permits booking until the slot starts.
- Password-reset token creation and confirmation lock the account row. Password replacement and valid-token consumption are atomic; the raw reset token is never persisted.
- Hike state is not stored: `status`, `overdue` and `missing` are computed in SQL from the hike times and `now()`, so the hiker, the staff list and the alert job always agree with the database clock.
- Missing-hiker alerts are created by a job inside the API server, because nothing calls the API when a hike becomes late. A PostgreSQL advisory lock allows one run at a time, unique indexes create each alert once, and the emails are sent after the commit and retried until `email_sent_at` is set.
- No cache, queue, or ORM is used; persistence is implemented with SQL and the `pg` connection pool.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph PresentationLayer["Presentation"]
        cBrowser["Browser"]
        cBooking["Booking page"]
        cMyBookings["My bookings and cancellation"]
        cStaffBookings["Staff bookings"]
        cStaff["Staff slot page"]
        cStaffReserve["Staff reservation wizard"]
        cStaffMenus["Staff menus page"]
        cMeals["Public meals page"]
        cOccupancy["Staff occupancy page"]
        cHikes["My hikes and register a hike pages"]
        cActiveHikes["Staff active hikes page"]
        cAlertPopups["Staff hike alert pop-ups"]
        cRecovery["Forgot and reset password pages"]
        cAvailability["Availability page"]
        cAuthContext["Auth context"]
        cBrowser --> cBooking
        cBrowser --> cMyBookings
        cBrowser --> cStaffBookings
        cBrowser --> cStaff
        cBrowser --> cStaffReserve
        cBrowser --> cStaffMenus
        cBrowser --> cMeals
        cBrowser --> cOccupancy
        cBrowser --> cHikes
        cBrowser --> cActiveHikes
        cBrowser --> cAlertPopups
        cBrowser --> cRecovery
        cBrowser --> cAvailability
        cBooking --> cAuthContext
        cMyBookings --> cAuthContext
        cStaffBookings --> cAuthContext
        cStaff --> cAuthContext
        cStaffReserve --> cAuthContext
        cStaffMenus --> cAuthContext
        cOccupancy --> cAuthContext
        cHikes --> cAuthContext
        cActiveHikes --> cAuthContext
        cAlertPopups --> cAuthContext
    end
    subgraph HttpLayer["HTTP API"]
        cApp["Express app"]
        cAuthRoutes["Auth routes"]
        cSlotRoutes["Slot routes"]
        cReservationRoutes["Reservation routes"]
        cAvailabilityRoutes["Availability routes"]
        cStaffRoutes["Staff hiker, reservation, menu, occupancy and active hike routes"]
        cHikeRoutes["Hike routes"]
        cHikeAlertRoutes["Hike alert routes"]
        cMiddleware["Auth and role middleware"]
        cAuthController["Auth controller"]
        cSlotController["Slot controller"]
        cReservationController["Reservation controller"]
        cAvailabilityController["Availability controller"]
        cHikersController["Hiker search controller"]
        cStaffReservationsController["Staff booking controller"]
        cOccupancyController["Occupancy controller"]
        cHikeController["Hike controller"]
        cHikeAlertController["Hike alert controller"]
        cApp --> cAuthRoutes
        cApp --> cSlotRoutes
        cApp --> cReservationRoutes
        cApp --> cAvailabilityRoutes
        cApp --> cStaffRoutes
        cApp --> cHikeRoutes
        cApp --> cHikeAlertRoutes
        cAuthRoutes --> cAuthController
        cSlotRoutes --> cSlotController
        cReservationRoutes --> cReservationController
        cAvailabilityRoutes --> cAvailabilityController
        cStaffRoutes --> cHikersController
        cStaffRoutes --> cStaffReservationsController
        cStaffRoutes --> cOccupancyController
        cStaffRoutes --> cHikeController
        cHikeRoutes --> cHikeController
        cHikeAlertRoutes --> cHikeAlertController
        cMiddleware -.->|"protects"| cSlotRoutes
        cMiddleware -.->|"protects"| cReservationRoutes
        cMiddleware -.->|"protects"| cStaffRoutes
        cMiddleware -.->|"protects"| cHikeRoutes
        cMiddleware -.->|"protects"| cHikeAlertRoutes
    end
    subgraph JobLayer["Background Job"]
        cAlertJob["Hike alert job, every minute"]
    end
    subgraph BusinessLayer["Business Logic"]
        cAuthService["Auth service"]
        cSlotService["Slot service"]
        cReservationService["Reservation service"]
        cAssignmentService["Table allocation"]
        cAvailabilityService["Availability service"]
        cConfirmationService["Confirmation email service"]
        cStaffReservationsService["Staff booking service"]
        cHikersService["Hiker search service"]
        cResetEmailService["Password reset email service"]
        cOccupancyService["Occupancy service"]
        cHikeService["Hike service"]
        cHikeAlertService["Hike alert service"]
        cEmailSender["Email sender"]
        cReservationService --> cAssignmentService
        cReservationService --> cConfirmationService
        cConfirmationService --> cEmailSender
        cStaffReservationsService --> cAssignmentService
        cStaffReservationsService --> cConfirmationService
        cAuthService --> cResetEmailService
        cResetEmailService --> cEmailSender
        cHikeAlertService -->|"alert emails to wardens"| cEmailSender
    end
    subgraph DataAccessLayer["Data Access"]
        cAuthRepository["Auth repository"]
        cSlotRepository["Slot repository"]
        cReservationRepository["Reservation repository"]
        cAvailabilityRepository["Availability repository"]
        cStaffReservationsRepository["Staff booking repository"]
        cHikersRepository["Hiker search repository"]
        cOccupancyRepository["Occupancy repository"]
        cHikeRepository["Hike repository"]
        cHikeAlertRepository["Hike alert repository"]
        cPool["pg connection pool"]
        cAuthRepository --> cPool
        cSlotRepository --> cPool
        cReservationRepository --> cPool
        cAvailabilityRepository --> cPool
        cStaffReservationsRepository --> cPool
        cHikersRepository --> cPool
        cOccupancyRepository --> cPool
        cHikeRepository --> cPool
        cHikeAlertRepository --> cPool
    end
    cAuthContext -->|"login and session checks"| cAuthRoutes
    cBooking -->|"creates reservation"| cReservationRoutes
    cMyBookings -->|"lists and cancels own bookings"| cReservationRoutes
    cStaffBookings -->|"lists bookings"| cReservationRoutes
    cStaff -->|"manages slots"| cSlotRoutes
    cAvailability -->|"checks seats"| cAvailabilityRoutes
    cStaffReserve -->|"searches hikers and books"| cStaffRoutes
    cStaffMenus -->|"reads and saves slot menus"| cSlotRoutes
    cStaffMenus -->|"lists previous menus"| cStaffRoutes
    cMeals -->|"lists slots with menus"| cSlotRoutes
    cOccupancy -->|"reads booked and free seats"| cStaffRoutes
    cRecovery -->|"requests or confirms a reset"| cAuthRoutes
    cHikes -->|"registers, lists, completes own hikes, edits party"| cHikeRoutes
    cActiveHikes -->|"lists active hikes every minute"| cStaffRoutes
    cAlertPopups -->|"reads alerts every minute"| cHikeAlertRoutes
    cAlertJob -->|"creates and emails alerts"| cHikeAlertService
    cAuthController --> cAuthService
    cSlotController --> cSlotService
    cReservationController --> cReservationService
    cAvailabilityController --> cAvailabilityService
    cHikersController --> cHikersService
    cStaffReservationsController --> cStaffReservationsService
    cOccupancyController --> cOccupancyService
    cHikeController --> cHikeService
    cHikeAlertController --> cHikeAlertService
    cAuthService --> cAuthRepository
    cSlotService --> cSlotRepository
    cReservationService --> cReservationRepository
    cAvailabilityService --> cAvailabilityRepository
    cHikersService --> cHikersRepository
    cOccupancyService --> cOccupancyRepository
    cHikeService --> cHikeRepository
    cHikeAlertService --> cHikeAlertRepository
    cStaffReservationsService --> cStaffReservationsRepository
    cStaffReservationsService --> cSlotRepository
    cStaffReservationsService --> cReservationRepository
```

### Component Inventory

| Component | Layer | Responsibility |
| --- | --- | --- |
| Booking/change, staff slot/list/wizard/menus, meals, availability, and occupancy pages | Frontend | Collect user input and display API results, including booking cancellation |
| My hikes, register a hike, and staff active hikes pages | Frontend | Register hikes and their party, complete or cancel them, and monitor the hikers who are out |
| Hike alert pop-ups | Frontend | Poll the current alerts every minute while staff are logged in and show each new alert once per browser |
| Forgot/reset password pages | Frontend | Request a recovery email and submit a token/new password |
| Auth context | Frontend | Maintain the current authenticated-user state |
| Express app and route modules | HTTP API | Configure middleware and map versioned endpoints |
| Controllers | HTTP API | Translate HTTP requests and responses to service calls |
| Auth and role middleware | HTTP API | Validate cookie-based authentication and authorization |
| Auth, slot, reservation, staff booking, hiker search, availability, occupancy, hike, and hike alert services | Business logic | Enforce user-story rules and coordinate persistence |
| Table allocation | Business logic | Allocate party seats across the tables in a slot |
| Confirmation, password-reset, and hike alert emails | Business logic | Render/send booking confirmation, update, and cancellation messages, recovery links, and missing-hiker and hiker-returned messages |
| Hike alert job | Background job | Started with the API server; runs the hike alert service every minute |
| Repositories | Data access | Execute parameterized PostgreSQL queries |
| `pg` connection pool | Data access | Reuse database connections |

See the [README architecture overview](../README.md#architecture) and [database documentation](./database.md) for the visual diagrams and schema details.

## Integration boundaries

`staff.routes.js` is mounted at `/api/v1` and exposes hiker search and booking, the menus list, occupancy (MH-12) and active hikes (MH-21) for staff, and employee management for wardens. The auth routes cover password changes and email recovery.

MH-08 updates the booking status and records who cancelled. Availability reflects the released seats. The cancellation email is sent after the database transaction commits. See the [MH-08 guide](stories_detail/MH-08-cancel-a-booking.md).

MH-12 reads the `slot_table_free` view in one query and does not change slots or bookings. See the [MH-12 guide](stories_detail/MH-12-monitor-occupancy.md).

`hike.routes.js` is also mounted at `/api/v1` and is for hikers only: hike registration (MH-20), completion and cancellation (MH-22), and party changes (MH-23). These stories do not use the reservation, slot or email services. The staff list of active hikes (MH-21) is served by the same hike controller through `staff.routes.js`. See the [MH-20](stories_detail/MH-20-register-a-hike.md), [MH-21](stories_detail/MH-21-view-active-hikes.md), [MH-22](stories_detail/MH-22-confirm-safe-arrival.md) and [MH-23](stories_detail/MH-23-register-party-members.md) guides.

MH-24 does not change the hike API: completing a hike does not send anything itself. The alert job reads the hikes, writes `hike_alert`, and emails the wardens through the same `EmailSender` as the booking emails; `hikeAlert.routes.js` gives staff the current alerts for the pop-ups. See the [MH-24 guide](stories_detail/MH-24-identify-overdue-hikers.md).
