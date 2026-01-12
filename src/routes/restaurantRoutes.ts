import { Router } from 'express';
import {
  createRestaurantHandler,
  getRestaurantByIdHandler,
} from '../controllers/restaurantController';
import { createTableForRestaurantHandler } from '../controllers/tableController';
import {
  createReservationHandler,
  getReservationsByRestaurantHandler,
} from '../controllers/reservationController';
import { getAvailabilitySlotsHandler } from '../controllers/availabilityController';
import { authMiddleware } from '../middlewares/auth.middleware';

const restaurantRouter = Router();

// POST /restaurants (Admin only)
restaurantRouter.post('/', authMiddleware, createRestaurantHandler);

// GET /restaurants/:id
restaurantRouter.get('/:id', getRestaurantByIdHandler);

// GET /restaurants/:id/availability?partySize=X&date=YYYY-MM-DD
restaurantRouter.get('/:id/availability', getAvailabilitySlotsHandler);

// POST /restaurants/:id/tables
restaurantRouter.post('/:id/tables', authMiddleware, createTableForRestaurantHandler);

// GET /restaurants/:id/reservations?date=YYYY-MM-DD
restaurantRouter.get('/:id/reservations', getReservationsByRestaurantHandler);

// POST /restaurants/:id/reservations
restaurantRouter.post('/:id/reservations', createReservationHandler);

export default restaurantRouter;
