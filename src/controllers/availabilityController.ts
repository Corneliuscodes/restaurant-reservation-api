import { Request, Response } from 'express';
import { getAvailableTimeSlots } from '../services/availabilityService';

export async function getAvailabilitySlotsHandler(req: Request, res: Response) {
  try {
    const { id: restaurantId } = req.params;
    const { partySize, date } = req.query;

    if (!restaurantId) {
      return res.status(400).json({ error: 'restaurant id is required' });
    }

    if (!partySize) {
      return res.status(400).json({ error: 'partySize query parameter is required' });
    }

    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'date query parameter is required (YYYY-MM-DD)' });
    }

    const partySizeNum = Number(partySize);
    if (!Number.isInteger(partySizeNum) || partySizeNum <= 0) {
      return res.status(400).json({ error: 'partySize must be a positive integer' });
    }

    const availableSlots = await getAvailableTimeSlots({
      restaurantId,
      partySize: partySizeNum,
      date,
    });

    return res.json({ availableSlots });
  } catch (error: any) {
    if (error?.code === 'INVALID_DATE_FORMAT') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'INVALID_PARTY_SIZE') {
      return res.status(400).json({ error: error.message });
    }

    if (error?.code === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to fetch availability slots' });
  }
}

