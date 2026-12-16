import express from 'express';
import analyticsRouter from './analytics.js';
import authRouter, { requireAuth } from './auth.js';
import chatRouter from './chat.js';
import productsRouter from './products.js';
import settingsRouter, { getPublicSettingsHandler } from './settings.js';
import transactionsRouter from './transactions.js';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ message: 'Server is running' });
});

router.use('/api/v1/auth', authRouter);
router.use('/api/v1/chat', chatRouter);
router.use('/api/v1/products', productsRouter);
router.use('/api/v1/transactions', requireAuth(), transactionsRouter);
router.use('/api/v1/analytics', requireAuth(), analyticsRouter);
router.get('/api/v1/settings/public', getPublicSettingsHandler());
router.use('/api/v1/settings', requireAuth(), settingsRouter);

export default router;
