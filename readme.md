# Fintech Dashboard API

Fintech Dashboard API is a Node.js backend for a fintech dashboard application. It provides user authentication, protected account resources, dashboard summaries, deposit and withdrawal transactions, profile and upload handling, video submissions, and Paystack payment integration.

## Technologies

- Node.js and Express
- MongoDB and Mongoose
- JWT authentication and bcrypt password hashing
- Jest, Supertest, and mongodb-memory-server
- Swagger UI and OpenAPI
- Pino logging and Sentry error reporting
- Cloudinary and Paystack integrations
- Helmet, CORS, XSS sanitization, and express-rate-limit

## Prerequisites

- Node.js 22 or later
- npm
- A MongoDB database
- Accounts and credentials for optional third-party integrations

## Installation

1. Clone the repository and change into the backend directory:

   ```bash
   cd Backend
   ```

2. Install the exact dependency versions from the lock file:

   ```bash
   npm ci
   ```

3. Create a local environment file:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Configure the required and optional variables described below.

## Environment configuration

Copy [`.env.example`](.env.example) and fill in the values used by the environment. Never commit real credentials or `.env`.

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string. `MONGO_URI` is also accepted as a fallback. |
| `JWT_SECRET` | Yes | Secret used to sign and verify JWT access tokens. |
| `PORT` | No | HTTP port; defaults to `5000`. |
| `NODE_ENV` | No | Runtime environment, such as `development`, `production`, or `test`. |
| `APP_URL` | No | Public application URL used by Swagger; defaults to `http://localhost:<PORT>`. |
| `CLIENT_URLS` | No | Comma-separated list of additional trusted CORS origins. |
| `JWT_EXPIRES_IN` | No | JWT lifetime, such as `1d`; defaults to `1d`. |
| `LOG_LEVEL` | No | Pino log level; defaults to `info`. |
| `SENTRY_DSN` | No | Sentry DSN for error reporting. |
| `SENTRY_TRACES_SAMPLE_RATE` | No | Sentry tracing sample rate; defaults to `0`. |
| `CLOUDINARY_CLOUD_NAME` | For Cloudinary | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | For Cloudinary | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | For Cloudinary | Cloudinary API secret. |
| `PAYSTACK_SECRET_KEY` | For Paystack | Paystack server secret used for API requests and verification. |
| `PAYSTACK_CALLBACK_URL` | No | Paystack payment callback URL. |
| `FRONTEND_URL` | No | Frontend base URL used to construct payment callbacks. |

The `.env.example` file includes the primary baseline settings. Add the integration variables above only for the features you are using.

## Development

Start the server with automatic restarts:

```bash
npm run dev
```

For a normal server process:

```bash
npm start
```

The default local server is available at `http://localhost:5000`.

Health endpoints:

- `GET /health`
- `GET /api/health`

## Testing

Run the existing Jest suite:

```bash
npm test
```

Run Jest serially, as used by the CI workflow:

```bash
npm test -- --runInBand
```

Tests use an in-memory MongoDB database and test-only JWT/payment values. Do not use production credentials or a production database when running tests.

## API documentation

When the server is running, Swagger documentation is available at:

```text
http://localhost:5000/api-docs
```

The Swagger configuration and OpenAPI specification are in [`config/swagger.js`](config/swagger.js). Route definitions and schemas are maintained by the application modules.

A Postman collection is also available at [`Fintech Dashboard API.postman_collection.json`](Fintech%20Dashboard%20API.postman_collection.json).
