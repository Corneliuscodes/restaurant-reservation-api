import { Request, Response } from 'express';
import {
  createReservation,
  getReservationsByRestaurantAndDate,
  cancelReservation,
  updateReservation,
} from '../services/reservationService';

export async function createReservationHandler(req: Request, res: Response) {
  try {
    const { id: restaurantId } = req.params;
    const { customerName, phone, partySize, startTime, duration } = req.body;

    if (!restaurantId) {
      return res.status(400).json({ error: 'restaurant id is required' });
    }

    const reservation = await createReservation(restaurantId, {
      customerName,
      phone,
      partySize: Number(partySize),
      startTime,
      duration: Number(duration),
    });

    return res.status(201).json(reservation);
  } catch (error: any) {
    if (error?.code === 'MISSING_FIELDS') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_PARTY_SIZE') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_DURATION') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_START_TIME') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: error.message });
    }

    if (error?.code === 'OUTSIDE_OPENING_HOURS') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'NO_AVAILABLE_TABLES') {
      return res.status(409).json({ error: error.message });
    }

    if (error?.code === 'NO_SUITABLE_TABLE') {
      return res.status(409).json({ error: error.message });
    }

    if (error?.code === 'INVALID_DATE' || error?.code === 'INVALID_TIME_RANGE') {
      return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to create reservation' });
  }
}

export async function getReservationsByRestaurantHandler(
  req: Request,
  res: Response,
) {
  try {
    const { id: restaurantId } = req.params;
    const { date } = req.query;

    if (!restaurantId) {
      return res.status(400).json({ error: 'restaurant id is required' });
    }

    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'date query parameter is required (YYYY-MM-DD)' });
    }

    const reservations = await getReservationsByRestaurantAndDate(
      restaurantId,
      date,
    );

    return res.json(reservations);
  } catch (error: any) {
    if (error?.code === 'INVALID_DATE_FORMAT') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_DATE') {
      return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to fetch reservations' });
  }
}


export async function updateReservationHandler(req: Request, res: Response) {
  try {
    const { id: reservationId } = req.params;
    const { startTime, duration } = req.body;

    if (!reservationId) {
      return res.status(400).json({ error: 'reservation id is required' });
    }

    const updatedReservation = await updateReservation(reservationId, {
      startTime,
      duration: Number(duration),
    });

    return res.json(updatedReservation);
  } catch (error: any) {
    if (error?.code === 'MISSING_FIELDS') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_DURATION') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_START_TIME') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'RESERVATION_NOT_FOUND') {
      return res.status(404).json({ error: error.message });
    }

    if (error?.code === 'CANNOT_MODIFY_CANCELLED') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: error.message });
    }

    if (error?.code === 'OUTSIDE_OPENING_HOURS') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'NO_AVAILABLE_TABLES') {
      return res.status(409).json({ error: error.message });
    }

    if (error?.code === 'NO_SUITABLE_TABLE') {
      return res.status(409).json({ error: error.message });
    }

    if (error?.code === 'INVALID_DATE' || error?.code === 'INVALID_TIME_RANGE') {
      return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to update reservation' });
  }
}


export async function cancelReservationHandler(req: Request, res: Response) {
  try {
    const { id: reservationId } = req.params;

    if (!reservationId) {
      return res.status(400).json({ error: 'reservation id is required' });
    }

    const cancelledReservation = await cancelReservation(reservationId);

    return res.json(cancelledReservation);
  } catch (error: any) {
    if (error?.code === 'RESERVATION_NOT_FOUND') {
      return res.status(404).json({ error: error.message });
    }

    if (error?.code === 'ALREADY_CANCELLED') {
      return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to cancel reservation' });
  }
}
