# Phase 5: Administration (Tour de App assignment, verbatim)

Attachments: `phase-5-auth.openapi.yaml`, `phase-5-stops.openapi.yaml`, `phase-5-lines-routes.openapi.yaml`, `phase-5-trips.openapi.yaml` (binding contracts).

## Administrator Account (task-44)

“A key under the doormat is fine - until the whole campus knows about it.”

Add a structure to the database for storing users. A user record must contain at least:

- `id`– a unique user identifier,
- `username` – a unique login name,
- password.

Never store a password in plain text. Store only its hash, generated using a password-specific algorithm.

When setting up a new instance of the application, an administrator account must be automatically created in the database:

- username: admin
- password: Th1nk_D1ff3r3nt_Ac4d3my

Relaunching the application must not create a second account.

## Log In (task-48)

“Who are you and what do you want here?”

Implement administrator login via the REST API:

- `POST /api/v1/auth/login` accepts a `username` and `password`. If the credentials are correct, it returns a `200 OK` status code and an access token.
- If the username or password is incorrect, it returns a `401 Unauthorized` status code. The response must not reveal whether the username or password was incorrect.
- `GET /api/v1/auth/me` returns the currently logged-in user. Without a valid token, it returns a `401`.

The token is sent in the header `Authorization: Bearer <token>`. The token type and its validity are up to you, but the validity must be limited.

## Administrator Login (task-42)

“Administration starts at the door.”

Create a login page at `/admin/login`.

- After a successful login, redirect the user to the administration section at `/admin`.
- If the entered information is incorrect, display a clear error message. Do not clear the entered username.
- The login must persist after the page is refreshed as long as the token is valid.
- The logout option must be available from every page in the administration section.

## Administration (task-43, frontend)

“One place from which you can manage the entire campus.”

Create a restricted section of the application under `/admin`, from which the administrator can manage stops, lines, and routes.

Verify the user’s login before displaying the protected page and loading its data. Redirect any unauthenticated user to `/admin/login`, even if they attempt to access the protected subpage directly.

The backend must require a valid token for all operations that modify data, as well as for reading data intended exclusively for administration. Without a valid token, the request must be rejected even when the API is called directly.

Display existing records in each section. The administrator can add a new record or select an existing one to edit or delete, depending on the specifications of the given section. Load data and save changes via the REST API.

Tip: During login authentication, display the loading status. In an incognito window with a slow network connection, open a protected subpage directly. In DevTools, verify that the admin content is not displayed - even briefly - before the redirect, and that the page does not begin loading data to display it.

## Stop Management (task-50)

“The stop near the library has been moved 50 meters. On the map, it’s still shown at its old location.”

Modify the REST API for managing stops so that it can be used reliably from the admin interface:

- `POST /api/v1/stops` creates a stop,
- `PUT /api/v1/stops/{id}` updates an existing stop,
- `DELETE /api/v1/stops/{id}` deletes a stop.
All three operations require a logged-in administrator’s token. The data format remains the same as in Phase 2.

Rules:

- Before saving, check all data against the specification: required name, maximum lengths, `image_url` format, and logical value types.
- Reject invalid data with a `422 Unprocessable Content` status code and a message indicating which field is incorrect and why. In such cases, nothing must be saved to the database.
- Modifying an existing stop must not break its links. The stop remains on all routes and in all schedules where it was previously located.
- A stop that is located on a route cannot be deleted. Return a `409 Conflict` status code with a message indicating which routes the stop is on.
- A successful deletion returns `204 No Content` . A nonexistent stop returns `404 Not Found`.
- The change must take effect immediately everywhere the API returns the stop: in the list of stops, in the route details, in the trip details, and in the departures.

## Stop Management (task-45, frontend)

“There is a stop on the new line. It’s just that no one knows about it yet.”

In the admin panel, allow users to create a new stop, edit an existing one, and delete it. The form includes all stop details from Phase 2.

- Validate required fields and their format directly in the form.
- Display any errors returned by the API next to the form so that the administrator knows what to correct.
- Deletion must be confirmed by the administrator. If the API rejects the deletion because the stop is located on a route, explain why and on which lines the stop is located.
- After saving or deleting, the change must be reflected in both the list and the stop details for passengers.

## Route Management (task-51)

“A new bus route on the edge of campus. Who will ride it, and from where?”

Extend the REST API so that the administrator can manage bus lines and their routes:

- `POST / PUT / DELETE /api/v1/lines` creates, updates, and deletes a bus line, following the format from Phase 3, but now with new security measures,
- `POST /api/v1/routes` creates a route: line, direction (outbound / inbound), and a list of stops in order,
- `PUT /api/v1/routes/{id}` updates a route,
- `DELETE /api/v1/routes/{id}` deletes a route,
- `GET /api/v1/routes/{id}` returns a route, including its stops in order.
Rules:

- A route belongs to exactly one existing line, and all of its stops must exist.
- A single stop may appear on a route at most once.
- If a route already has connections, its stops or their order cannot be changed. Return a `409 Conflict`. Otherwise, the timetables for the connections would no longer match the route.
- A route that has services cannot be deleted (`409 Conflict`). You must first delete its services.
- A line that has routes cannot be deleted (`409 Conflict`). You must first delete its routes.
- A successful deletion returns `204 No Content`. A nonexistent line or route returns `404 Not Found`.

## Route Management (task-46, frontend)

“A bus route is more than just a color and a number. It’s a journey that someone takes every day.”

In the admin panel, allow users to create, edit, and delete a route and its trips.

- For a route, you can edit the number, name, type, and color.
- For each trip, you can select the direction and set the order of stops from the existing stops.
- If a trip already has connections, you cannot change its stops or their order. The administrator must see this in advance, not after the form is submitted. Explain to them that they must first delete the route’s connections.
- The administrator must confirm the deletion of both the line and the route.
- If the API rejects the deletion (the route has connections, the line has routes), explain to the administrator why and what they must do first.

## Schedule Management (task-52)

“The 7:00 a.m. trip isn't enough. Hilbert wants another one at 7:30.”

Extend the REST API so that the administrator can manage trips, including their schedules:

- `POST /api/v1/trips` creates a trip on an existing route along with arrival and departure times at stops,
- `PUT /api/v1/trips/{id}` updates a trip and its schedule,
- `DELETE /api/v1/trips/{id}` deletes a trip.
Rules:

- The schedule includes each stop on the route exactly once, in the order of the route.
- The arrival time must not be later than the departure time at the same stop.
- Times along the route must be in chronological order, even across midnight (`*_day_offset`).
- Reject invalid data with a `400 Bad Request` and a message explaining what is wrong. In such cases, nothing must be saved to the database.
- Deleting a connection also deletes its schedule and returns a `204 No Content` response. A nonexistent connection returns a `404 Not Found` response.
- A deleted connection must no longer appear in the list of connections for the line or in the departures from stops.

## Schedule Management (task-47, frontend)

“A connection without a schedule is just a wish.”

In the administration section, allow users to create, edit, and delete connections.

- The administrator selects a line and route, and the form displays all stops on the route in the correct order.
- For each stop, the administrator enters the arrival and departure times.
- The form must support connections that cross midnight.
- Errors returned by the API (e.g., times are in reverse order) should be displayed for the specific stop.
- The administrator must confirm the deletion of a route. After deletion, the route disappears from the line overview and from the departures at the stops.

After changing the selected route, the form displays the stops on the new route in their order. For connections that cross midnight, it must be clear - even after saving and reopening the form - that the time `00:04` following `23:58` belongs to the next day.

## The Campus Under the Administrator's Control (task-53)

Hilbert’s Diary · First Day in My New Position

“We’ll need a stop for the new line. Before I put it into service, I’ll run through the entire process as a test. I’ll create the stop, route a test line through it, and add the first service. Then I’ll check to see if passengers can find it. Finally, I’ll delete the test data and verify that nothing from it remains in the timetable.”

Follow the same scenario in the admin panel:

- Log in as an administrator and create a test stop.
- Create a route that passes through this stop.
- Add a service with a schedule to the route.
- In the public section, find the new route in the list of routes, open the service details, and verify that the service appears among the departures from the test stop.
- Delete the service and verify that it has disappeared from both the route’s service list and the stop’s departure schedule. Then, delete the route, line, and stop one by one, and verify that passengers can no longer find the deleted data in the public section.
- Log out and verify that, without logging in, it is not possible to modify data via the administration panel or by making a direct API request.
