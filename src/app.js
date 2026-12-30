
'use strict';

require('dotenv').config();
const cors = require('cors');
const helmet = require('helmet');

const express = require('express');

const { createServer } = require('node:http');

const configure = require('./config/config');
const routes = require('./routes/v1');

const { requireValue } = require('./services/billing.service');
const { authService, socketService } = require('./services');

/*
|--------------------------------------------------------------------------
| Express Application Factory
|--------------------------------------------------------------------------
*/

function app(db, admin, defaults, clock = () => new Date()) {
  /*
  |--------------------------------------------------------------------------
  | Application Configuration
  |--------------------------------------------------------------------------
  */

  const { policy, billingCurrency } = configure(admin, defaults);

  const api = express();
  /*
|--------------------------------------------------------------------------
| CORS Configuration
|--------------------------------------------------------------------------
*/

const defaultOrigins = [
  'http://localhost:4200',
  'http://127.0.0.1:4200',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://192.168.0.105:4200',
  'http://192.168.0.105:8080',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
];

const envOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = [
  ...new Set([...defaultOrigins, ...envOrigins]),
];

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.warn('CORS blocked origin:', origin);
    return callback(null, false);
  },

  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Accept',
    'X-Requested-With',
    'key',
    'x-api-key',
    'x-request-id',
  ],

  exposedHeaders: [
    'X-Request-ID',
    'RateLimit',
    'RateLimit-Policy',
  ],

  credentials: true,
  maxAge: 600,
  optionsSuccessStatus: 204,
};

/*
|--------------------------------------------------------------------------
| Security Headers
|--------------------------------------------------------------------------
*/

api.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: 'cross-origin',
    },
  }),
);

/*
|--------------------------------------------------------------------------
| CORS Middleware
|--------------------------------------------------------------------------
*/

api.use(cors(corsOptions));
api.options(/.*/, cors(corsOptions));

  const allowed = policy.origins;

  /*
  |--------------------------------------------------------------------------
  | Request Logging
  |--------------------------------------------------------------------------
  */

  if (policy.production || process.env.NODE_ENV === 'development') {
    api.use(require('./config/morgan'));
  }

  /*
  |--------------------------------------------------------------------------
  | Audit Middleware
  |--------------------------------------------------------------------------
  */

  api.use(require('./middlewares/audit')(db));

  /*
  |--------------------------------------------------------------------------
  | Security Configuration
  |--------------------------------------------------------------------------
  */

  // require('./middlewares/security')(api, policy);

  /*
  |--------------------------------------------------------------------------
  | Authentication Session
  |--------------------------------------------------------------------------
  */

  const sessions = authService(
    db,
    admin,
    (room) => {
      if (api.locals.io) {
        api.locals.io.in(room).disconnectSockets(true);
      }
    },
  );

  /*
  |--------------------------------------------------------------------------
  | Health Check
  |--------------------------------------------------------------------------
  */

  api.get('/', (req, res) => {
    res.status(404).json({
      success: false,
      message: 'API only',
    });
  });

  api.get('/admin', (req, res) => {
    res.status(404).json({
      success: false,
      message: 'API only',
    });
  });

  api.get('/health', (req, res) => {
    res.status(200).json({
      success: true,
      message: 'RozKhata API is running',
      timestamp: new Date().toISOString(),
    });
  });

  /*
  |--------------------------------------------------------------------------
  | Payment Proof JSON Parser
  |--------------------------------------------------------------------------
  */

  api.post(
    ['/proof', '/v1/proof'],
    require('./middlewares/rateLimiter').limit(12),
    express.json({
      limit: '5mb',
      inflate: false,
    }),
  );

  /*
  |--------------------------------------------------------------------------
  | Bank Credit Webhook Parser
  |--------------------------------------------------------------------------
  */

  api.post(
    '/bank-credit',
    express.json({
      limit: 8192,
      inflate: false,
      verify: (req, res, buffer) => {
        req.rawBody = buffer;
      },
    }),
  );

  /*
  |--------------------------------------------------------------------------
  | General Request Body Parser
  |--------------------------------------------------------------------------
  |
  | Existing browser clients also send JSON as text/plain.
  |
  */

  api.use(
    express.json({
      limit: 8192,
      type: ['application/json', 'text/plain'],
      inflate: false,
    }),
  );

  /*
  |--------------------------------------------------------------------------
  | Request Validation
  |--------------------------------------------------------------------------
  */

  api.post(/.*/, (req, res, next) => {
    requireValue(
      req.body &&
        typeof req.body === 'object' &&
        !Array.isArray(req.body),
      'Invalid request',
    );

    next();
  });

  /*
  |--------------------------------------------------------------------------
  | Validation Middleware
  |--------------------------------------------------------------------------
  */

  api.use(require('./middlewares/validate').inspect);

  /*
  |--------------------------------------------------------------------------
  | API Routes
  |--------------------------------------------------------------------------
  */

  routes(api, {
    db,
    admin,
    clock,
    policy,
    sessions,
    defaults,
    billingCurrency,
  });

  /*
  |--------------------------------------------------------------------------
  | 404 - Route Not Found
  |--------------------------------------------------------------------------
  */

  api.use((req, res) => {
    res.status(404).json({
      success: false,
      message: 'Unknown route',
      path: req.originalUrl,
    });
  });

  /*
  |--------------------------------------------------------------------------
  | Global Error Handler
  |--------------------------------------------------------------------------
  */

  api.use(require('./middlewares/error'));

  /*
  |--------------------------------------------------------------------------
  | HTTP Server
  |--------------------------------------------------------------------------
  */

  const server = createServer(api);

  /*
  |--------------------------------------------------------------------------
  | Socket.IO Configuration
  |--------------------------------------------------------------------------
  */

  socketService(server, api, sessions, allowed, db);

  return server;
}

/*
|--------------------------------------------------------------------------
| Exports
|--------------------------------------------------------------------------
*/

module.exports = app;
