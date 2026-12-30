
'use strict';

require('dotenv').config({ override: true });

process.env.TZ = 'Asia/Kolkata';

const { MongoClient } = require('mongodb');

const createApp = require('./app');
const logger = require('./config/logger');

// --------------------------------------------------
// Environment Configuration
// --------------------------------------------------

const config = {
  port: Number(process.env.PORT || 3030),
  host: process.env.HOST || '127.0.0.1',
  mongoURI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  databaseName: process.env.ROZ_DB || 'rozkhata',
  adminKey: process.env.ADMIN_KEY,
  plans: JSON.parse(process.env.PLANS || '{}'),
};

// --------------------------------------------------
// MongoDB Client
// --------------------------------------------------

const client = new MongoClient(config.mongoURI, {
  serverSelectionTimeoutMS: 8000,
});

// --------------------------------------------------
// Application Variables
// --------------------------------------------------

let db;
let server;
let isShuttingDown = false;

// --------------------------------------------------
// Start Server
// --------------------------------------------------

const startServer = async () => {
  try {
    logger.info('==========================================');
    logger.info('Starting RozKhata 6.0 API');
    logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);

    // Connect MongoDB
    logger.info('Connecting to MongoDB...');

    await client.connect();

    db = client.db(config.databaseName);

    await db.command({ ping: 1 });

    logger.info('Connected to MongoDB successfully');
    logger.info(`Database: ${config.databaseName}`);

    // Check database initialization
    const auditCollection = await db
      .listCollections({ name: 'auditEvents' })
      .hasNext();

    if (!auditCollection) {
      throw new Error('Database not initialized. Please run npm run init');
    }

    logger.info('Database initialization check passed');

    // Create HTTP server and Socket.IO through app.js
    server = createApp(
      db,
      config.adminKey,
      config.plans,
    );

    // Start HTTP server
    await new Promise((resolve, reject) => {
      server.once('error', reject);

      server.listen(config.port, config.host, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

    logger.info('==========================================');
    logger.info('RozKhata 6.0 API started successfully');
    logger.info(`Environment : ${process.env.NODE_ENV || 'development'}`);
  logger.info(`Host        : ${config.host}`);
logger.info(`Port        : ${config.port}`);
logger.info(`Local URL   : http://localhost:${config.port}`);
logger.info(`Network URL : http://192.168.0.105:${config.port}`);
logger.info(`Health URL  : http://192.168.0.105:${config.port}/health`);
    logger.info('Socket.IO   : Enabled through app.js');
    logger.info('Status      : Running');
    logger.info('==========================================');

    return server;
  } catch (error) {
    logger.error(`Server startup failed: ${error.stack || error.message}`);

    await shutdownResources();

    throw error;
  }
};

// --------------------------------------------------
// Close Resources
// --------------------------------------------------

const shutdownResources = async () => {
  // Close HTTP server if running
  if (server?.listening) {
    await new Promise((resolve) => {
      server.close((error) => {
        if (error) {
          logger.error(`HTTP server close failed: ${error.message}`);
        }

        resolve();
      });
    });
  }

  // Close MongoDB
  await client.close().catch((error) => {
    logger.error(`MongoDB close failed: ${error.message}`);
  });
};

// --------------------------------------------------
// Graceful Shutdown
// --------------------------------------------------

const exitHandler = async (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  logger.info(`${signal || 'Shutdown'} received`);

  const forceShutdown = setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 12000);

  forceShutdown.unref();

  try {
    await shutdownResources();

    clearTimeout(forceShutdown);

    logger.info('MongoDB connection closed');
    logger.info('Server closed successfully');

    process.exitCode = 0;
  } catch (error) {
    clearTimeout(forceShutdown);

    logger.error(`Shutdown failed: ${error.message}`);

    process.exitCode = 1;
  }
};

// --------------------------------------------------
// Unexpected Error Handler
// --------------------------------------------------

const unexpectedErrorHandler = async (error) => {
  logger.error(`Unexpected error: ${error.stack || error.message}`);

  await exitHandler('Unexpected error');
};

// --------------------------------------------------
// Process Event Handlers
// --------------------------------------------------

process.once('uncaughtException', unexpectedErrorHandler);

process.on('unhandledRejection', (reason) => {
  const error = reason instanceof Error
    ? reason
    : new Error(String(reason));

  unexpectedErrorHandler(error);
});

process.once('SIGTERM', () => exitHandler('SIGTERM'));

process.once('SIGINT', () => exitHandler('SIGINT'));

// --------------------------------------------------
// Start Application
// --------------------------------------------------

if (require.main === module) {
  startServer().catch(() => {
    process.exitCode = 1;
  });
}

// --------------------------------------------------
// Exports
// --------------------------------------------------

module.exports = {
  startServer,
  exitHandler,
  get server() {
    return server;
  },
};
