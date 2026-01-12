import { Router } from 'express';
import {
  cancelReservationHandler,
  updateReservationHandler,
} from '../controllers/reservationController';

const reservationRouter = Router();

// PATCH /reservations/:id
reservationRouter.patch('/:id', updateReservationHandler);

// PATCH /reservations/:id/cancel
reservationRouter.patch('/:id/cancel', cancelReservationHandler);

export default reservationRouter;
