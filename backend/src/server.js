import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import routes from './routes.js';
import { errors, notFound } from './middleware.js';

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(routes);
app.use(notFound);
app.use(errors);

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
