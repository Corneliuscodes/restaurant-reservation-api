import prisma from '../lib/prisma';
import { ReservationStatus } from '@prisma/client';
import redis from '../lib/redis';

export interface AvailabilityQuery {
  restaurantId: string;
  partySize: number;
  startTime: Date | string;
  endTime: Date | string;
  excludeReservationId?: string; // Optional: exclude a specific reservation from overlap check
}

export async function findAvailableTables(query: AvailabilityQuery) {
  const { restaurantId, partySize, startTime, endTime, excludeReservationId } = query;

  // Convert to Date objects if strings
  const requestedStartTime =
    startTime instanceof Date ? startTime : new Date(startTime);
  const requestedEndTime =
    endTime instanceof Date ? endTime : new Date(endTime);

  // Validate inputs
  if (isNaN(requestedStartTime.getTime()) || isNaN(requestedEndTime.getTime())) {
    const error: any = new Error('startTime and endTime must be valid dates');
    error.code = 'INVALID_DATE';
    throw error;
  }

  if (requestedStartTime >= requestedEndTime) {
    const error: any = new Error('startTime must be before endTime');
    error.code = 'INVALID_TIME_RANGE';
    throw error;
  }

  if (!Number.isInteger(partySize) || partySize <= 0) {
    const error: any = new Error('partySize must be a positive integer');
    error.code = 'INVALID_PARTY_SIZE';
    throw error;
  }

  // Find all tables for the restaurant with capacity >= partySize
  const allTables = await prisma.table.findMany({
    where: {
      restaurantId,
      capacity: {
        gte: partySize,
      },
    },
    include: {
      reservations: {
        where: {
          status: {
            not: ReservationStatus.CANCELLED,
          },
        },
      },
    },
  });

  // Filter out tables with overlapping reservations
  const availableTables = allTables.filter((table) => {
    // Check if any reservation overlaps with requested time (excluding the specified reservation if provided)
    const hasOverlap = table.reservations.some((reservation) => {
      // Skip the reservation we're excluding (useful when updating an existing reservation)
      if (excludeReservationId && reservation.id === excludeReservationId) {
        return false;
      }

      const existingStartTime = new Date(reservation.startTime);
      const existingEndTime = new Date(reservation.endTime);

      // Overlap rule: existing.startTime < requested.endTime AND existing.endTime > requested.startTime
      return (
        existingStartTime < requestedEndTime &&
        existingEndTime > requestedStartTime
      );
    });

    // Return tables without overlaps
    return !hasOverlap;
  });

  return availableTables;
}

export interface AvailabilitySlotsQuery {
  restaurantId: string;
  partySize: number;
  date: string; // YYYY-MM-DD
}

export async function getAvailableTimeSlots(query: AvailabilitySlotsQuery) {
  const { restaurantId, partySize, date } = query;

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    const error: any = new Error('Date must be in YYYY-MM-DD format');
    error.code = 'INVALID_DATE_FORMAT';
    throw error;
  }

  if (!Number.isInteger(partySize) || partySize <= 0) {
    const error: any = new Error('partySize must be a positive integer');
    error.code = 'INVALID_PARTY_SIZE';
    throw error;
  }

  // Check cache first
  const cacheKey = `availability:${restaurantId}:${date}:${partySize}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }
  } catch (error) {
    // If Redis fails, continue without cache
    console.error('Redis cache read error:', error);
  }

  // Get restaurant to find opening and closing hours
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
  });

  if (!restaurant) {
    const error: any = new Error('Restaurant not found');
    error.code = 'RESTAURANT_NOT_FOUND';
    throw error;
  }

  // Extract time components from opening and closing times
  const openingTime = new Date(restaurant.openingTime);
  const closingTime = new Date(restaurant.closingTime);

  const openingHour = openingTime.getUTCHours();
  const openingMinute = openingTime.getUTCMinutes();
  const closingHour = closingTime.getUTCHours();
  const closingMinute = closingTime.getUTCMinutes();

  // Create start and end datetime for the given date
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const openingDateTime = new Date(dayStart);
  openingDateTime.setUTCHours(openingHour, openingMinute, 0, 0);

  const closingDateTime = new Date(dayStart);
  closingDateTime.setUTCHours(closingHour, closingMinute, 0, 0);

  // Handle case where closing time is next day
  if (closingDateTime <= openingDateTime) {
    closingDateTime.setUTCDate(closingDateTime.getUTCDate() + 1);
  }

  // Generate 30-minute time slots
  const slots: Date[] = [];
  const slotInterval = 30; // minutes
  const currentSlot = new Date(openingDateTime);

  while (currentSlot < closingDateTime) {
    slots.push(new Date(currentSlot));
    currentSlot.setUTCMinutes(currentSlot.getUTCMinutes() + slotInterval);
  }

  // Check availability for each slot (assuming 2-hour duration for reservations)
  const availableSlots: string[] = [];
  const defaultDuration = 120; // 2 hours in minutes

  for (const slotStart of slots) {
    const slotEnd = new Date(slotStart.getTime() + defaultDuration * 60 * 1000);

    // Skip if slot end time exceeds closing time
    if (slotEnd > closingDateTime) {
      continue;
    }

    try {
      const availableTables = await findAvailableTables({
        restaurantId,
        partySize,
        startTime: slotStart,
        endTime: slotEnd,
      });

      // If tables are available, add this slot
      if (availableTables.length > 0) {
        availableSlots.push(slotStart.toISOString());
      }
    } catch (error) {
      // Skip this slot if there's an error checking availability
      continue;
    }
  }

  // Cache the result with TTL of 300 seconds
  try {
    await redis.setex(cacheKey, 300, JSON.stringify(availableSlots));
  } catch (error) {
    // If Redis fails, continue without cache
    console.error('Redis cache write error:', error);
  }

  return availableSlots;
}

/**
 * Invalidate availability cache for a specific restaurant and date
 * This removes all cache keys matching availability:{restaurantId}:{date}:*
 */
export async function invalidateAvailabilityCache(
  restaurantId: string,
  date: string,
) {
  try {
    const pattern = `availability:${restaurantId}:${date}:*`;
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (error) {
    // If Redis fails, continue without cache invalidation
    console.error('Redis cache invalidation error:', error);
  }
}