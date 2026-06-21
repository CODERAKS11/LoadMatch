import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initializeDatabase } from './db.js';
import { seedInitialData } from './seed/seedData.js';
import shipmentsRouter from './routes/shipments.js';
import corridorRouter from './routes/corridor.js';
import trucksRouter from './routes/trucks.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Register API Routes
app.use('/api', shipmentsRouter);
app.use('/api', corridorRouter);
app.use('/api', trucksRouter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'FreightSync Decision-Support Engine',
  });
});

// Initialize database and boot server
async function startServer() {
  await initializeDatabase();
  await seedInitialData();

  app.listen(PORT, () => {
    console.log(`
🚀 FreightSync Engine Server running on http://localhost:${PORT}
📍 3 Core Endpoints Ready:
   1. POST /api/shipments       - Seed/Manage Cargo
   2. POST /api/corridor/search  - Geospatial Corridor Match & Business Scoring
   3. POST /api/corridor/dispatch - Concurrency-Safe Dispatch (FOR UPDATE Locks & Idempotency)
    `);
  });
}

startServer();
