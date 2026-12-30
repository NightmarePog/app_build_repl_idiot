# Phase 5: Administration (Tour de App assignment, verbatim)

Attachment: `phase-5-auth.openapi.yaml` (binding contract). The other tasks of this phase unlock after these.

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
