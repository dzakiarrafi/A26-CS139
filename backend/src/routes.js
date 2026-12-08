import express from 'express';
import analyticsRouter from './analytics.js';
import productsRouter from './products.js';
import transactionsRouter from './transactions.js';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ message: 'Server is running' });
});

router.use('/api/v1/products', productsRouter);
router.use('/api/v1/transactions', transactionsRouter);
router.use('/api/v1/analytics', analyticsRouter);

export default router;
