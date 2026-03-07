import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import resourceRoutes from './routes/resources.js';
import userRoutes from './routes/users.js';
import { ensureAdminUser } from './utils/seedAdmin.js';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student-achievement-dashboard';
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

app.use(cors({ origin: FRONTEND_ORIGIN }));
app.use(express.json({ limit: '20mb' }));

app.use('/api/auth', authRoutes);
app.use('/api', resourceRoutes);
app.use('/api/users', userRoutes);

app.get('/', (_req, res) => {
  res.send('Student Achievement Dashboard API is running');
});

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    const collections = await mongoose.connection.db.listCollections({ name: 'users' }).toArray();
    if (collections.length) {
      await mongoose.connection.db.dropCollection('users');
      console.log('Dropped legacy users collection');
    }
    await ensureAdminUser();
    app.listen(PORT, () => {
      console.log(`API server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to connect to MongoDB:', error.message);
    process.exit(1);
  });
