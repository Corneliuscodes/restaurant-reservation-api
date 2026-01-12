import prisma from '../lib/prisma';
import { ReservationStatus } from '@prisma/client';
import { findAvailableTables, invalidateAvailabilityCache } from './availabilityService';
import { getRestaurantById } from './restaurantService';

export interface CreateReservationInput {
  customerName: string;
  phone: string;
  partySize: number;
  startTime: string; // ISO string
  duration: number; // minutes
}

function isWithinOpeningHours(
  startTime: Date,
  endTime: Date,
  openingTime: Date,
  closingTime: Date,
): boolean {
  // Extract time components (hours and minutes) from the dates
  const startHour = startTime.getHours();
  const startMinute = startTime.getMinutes();
  const endHour = endTime.getHours();
  const endMinute = endTime.getMinutes();

  const openingHour = openingTime.getHours();
  const openingMinute = openingTime.getMinutes();
  const closingHour = closingTime.getHours();
  const closingMinute = closingTime.getMinutes();

  // Convert to minutes for easier comparison
  const startMinutes = startHour * 60 + startMinute;
  const endMinutes = endHour * 60 + endMinute;
  const openingMinutes = openingHour * 60 + openingMinute;
  const closingMinutes = closingHour * 60 + closingMinute;

  // Handle case where closing time is next day (e.g., 22:00 to 02:00)
  if (closingMinutes < openingMinutes) {
    // Restaurant closes after midnight
    return (
      (startMinutes >= openingMinutes || startMinutes <= closingMinutes) &&
      (endMinutes >= openingMinutes || endMinutes <= closingMinutes) &&
      startMinutes >= openingMinutes &&
      endMinutes <= closingMinutes + 24 * 60
    );
  }

  // Normal case: opening < closing on same day
  return (
    startMinutes >= openingMinutes &&
    endMinutes <= closingMinutes &&
    startMinutes < endMinutes
  );
}

function findSmallestSuitableTable(tables: any[], partySize: number) {
  if (tables.length === 0) {
    return null;
  }

  // Sort by capacity ascending and return the first one
  const sortedTables = [...tables].sort((a, b) => a.capacity - b.capacity);
  return sortedTables[0];
}

function sendMockEmail(
  customerName: string,
  email: string,
  reservationDetails: any,
) {
  console.log('='.repeat(60));
  console.log('📧 MOCK EMAIL NOTIFICATION');
  console.log('='.repeat(60));
  console.log(`To: ${email || 'customer@example.com'}`);
  console.log(`Subject: Reservation Confirmed - ${reservationDetails.restaurant.name}`);
  console.log('');
  console.log(`Dear ${customerName},`);
  console.log('');
  console.log('Your reservation has been confirmed!');
  console.log('');
  console.log('Reservation Details:');
  console.log(`  Restaurant: ${reservationDetails.restaurant.name}`);
  console.log(`  Table Number: ${reservationDetails.table.tableNumber}`);
  console.log(`  Party Size: ${reservationDetails.partySize}`);
  console.log(`  Date & Time: ${new Date(reservationDetails.startTime).toLocaleString()}`);
  console.log(`  Duration: ${Math.round((new Date(reservationDetails.endTime).getTime() - new Date(reservationDetails.startTime).getTime()) / 60000)} minutes`);
  console.log(`  Reservation ID: ${reservationDetails.id}`);
  console.log('');
  console.log('We look forward to serving you!');
  console.log('');
  console.log('Best regards,');
  console.log(`${reservationDetails.restaurant.name} Team`);
  console.log('='.repeat(60));
}

function sendMockSMS(phone: string, customerName: string, reservationDetails: any) {
  console.log('='.repeat(60));
  console.log('📱 MOCK SMS NOTIFICATION');
  console.log('='.repeat(60));
  console.log(`To: ${phone}`);
  console.log('');
  console.log(`Hi ${customerName}, your reservation at ${reservationDetails.restaurant.name} is confirmed!`);
  console.log(`Table ${reservationDetails.table.tableNumber} | ${new Date(reservationDetails.startTime).toLocaleString()} | Party of ${reservationDetails.partySize}`);
  console.log(`Reservation ID: ${reservationDetails.id}`);
  console.log('='.repeat(60));
}

export async function createReservation(
  restaurantId: string,
  input: CreateReservationInput,
) {
  const { customerName, phone, partySize, startTime, duration } = input;

  // Validate required fields
  if (!customerName || !phone || !partySize || !startTime || !duration) {
    const error: any = new Error(
      'customerName, phone, partySize, startTime, and duration are required',
    );
    error.code = 'MISSING_FIELDS';
    throw error;
  }

  // Validate partySize
  if (!Number.isInteger(partySize) || partySize <= 0) {
    const error: any = new Error('partySize must be a positive integer');
    error.code = 'INVALID_PARTY_SIZE';
    throw error;
  }

  // Validate duration
  if (!Number.isInteger(duration) || duration <= 0) {
    const error: any = new Error('duration must be a positive integer');
    error.code = 'INVALID_DURATION';
    throw error;
  }

  // Parse and validate startTime
  const reservationStartTime = new Date(startTime);
  if (isNaN(reservationStartTime.getTime())) {
    const error: any = new Error('startTime must be a valid ISO date string');
    error.code = 'INVALID_START_TIME';
    throw error;
  }

  // Calculate endTime
  const reservationEndTime = new Date(
    reservationStartTime.getTime() + duration * 60 * 1000,
  );

  // Get restaurant to check opening hours
  const restaurant = await getRestaurantById(restaurantId);
  if (!restaurant) {
    const error: any = new Error('Restaurant not found');
    error.code = 'RESTAURANT_NOT_FOUND';
    throw error;
  }

  // Check if reservation is within opening hours
  const openingTime = new Date(restaurant.openingTime);
  const closingTime = new Date(restaurant.closingTime);

  if (
    !isWithinOpeningHours(
      reservationStartTime,
      reservationEndTime,
      openingTime,
      closingTime,
    )
  ) {
    const error: any = new Error(
      'Reservation must be within restaurant opening hours',
    );
    error.code = 'OUTSIDE_OPENING_HOURS';
    throw error;
  }

  // Find available tables using availability service
  const availableTables = await findAvailableTables({
    restaurantId,
    partySize,
    startTime: reservationStartTime,
    endTime: reservationEndTime,
  });

  if (availableTables.length === 0) {
    const error: any = new Error(
      'No available tables for the requested time and party size',
    );
    error.code = 'NO_AVAILABLE_TABLES';
    throw error;
  }

  // Find smallest suitable table
  const selectedTable = findSmallestSuitableTable(availableTables, partySize);
  if (!selectedTable) {
    const error: any = new Error('No suitable table found');
    error.code = 'NO_SUITABLE_TABLE';
    throw error;
  }

  // Create reservation with CONFIRMED status
  const reservation = await prisma.reservation.create({
    data: {
      customerName,
      phone,
      partySize,
      startTime: reservationStartTime,
      endTime: reservationEndTime,
      status: ReservationStatus.CONFIRMED,
      tableId: selectedTable.id,
      restaurantId,
    },
    include: {
      restaurant: true,
      table: true,
    },
  });

  // Send mock notifications after successful reservation creation
  const mockEmail = `${customerName.toLowerCase().replace(/\s+/g, '.')}@example.com`;
  sendMockEmail(customerName, mockEmail, reservation);
  sendMockSMS(phone, customerName, reservation);

  // Invalidate cache for the reservation date
  const reservationDate = reservationStartTime.toISOString().split('T')[0];
  await invalidateAvailabilityCache(restaurantId, reservationDate);


  return reservation;
}

export async function getReservationsByRestaurantAndDate(
  restaurantId: string,
  date: string,
) {
  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    const error: any = new Error(
      'Date must be in YYYY-MM-DD format',
    );
    error.code = 'INVALID_DATE_FORMAT';
    throw error;
  }

  // Parse the date and create start and end of day
  const startOfDay = new Date(`${date}T00:00:00.000Z`);
  const endOfDay = new Date(`${date}T23:59:59.999Z`);

  if (isNaN(startOfDay.getTime()) || isNaN(endOfDay.getTime())) {
    const error: any = new Error('Invalid date');
    error.code = 'INVALID_DATE';
    throw error;
  }

  // Fetch reservations for the restaurant on the given date
  const reservations = await prisma.reservation.findMany({
    where: {
      restaurantId,
      startTime: {
        gte: startOfDay,
        lte: endOfDay,
      },
    },
    include: {
      restaurant: true,
      table: true,
    },
    orderBy: {
      startTime: 'asc',
    },
  });

  return reservations;
}

export async function cancelReservation(reservationId: string) {
  // Find the reservation
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      restaurant: true,
      table: true,
    },
  });

  if (!reservation) {
    const error: any = new Error('Reservation not found');
    error.code = 'RESERVATION_NOT_FOUND';
    throw error;
  }

  // Check if already cancelled
  if (reservation.status === ReservationStatus.CANCELLED) {
    const error: any = new Error('Reservation is already cancelled');
    error.code = 'ALREADY_CANCELLED';
    throw error;
  }

  // Update reservation status to CANCELLED
  // The table will automatically become available again because
  // the availability service filters out CANCELLED reservations
  const cancelledReservation = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      status: ReservationStatus.CANCELLED,
    },
    include: {
      restaurant: true,
      table: true,
    },
  });


  // Invalidate cache for the reservation date
  const reservationDate = new Date(reservation.startTime).toISOString().split('T')[0];
  await invalidateAvailabilityCache(reservation.restaurantId, reservationDate);
  return cancelledReservation;
}



export interface UpdateReservationInput {
  startTime: string; // ISO string
  duration: number; // minutes
}

export async function updateReservation(
  reservationId: string,
  input: UpdateReservationInput,
) {
  const { startTime, duration } = input;

  // Validate required fields
  if (!startTime || !duration) {
    const error: any = new Error('startTime and duration are required');
    error.code = 'MISSING_FIELDS';
    throw error;
  }

  // Validate duration
  if (!Number.isInteger(duration) || duration <= 0) {
    const error: any = new Error('duration must be a positive integer');
    error.code = 'INVALID_DURATION';
    throw error;
  }

  // Parse and validate startTime
  const reservationStartTime = new Date(startTime);
  if (isNaN(reservationStartTime.getTime())) {
    const error: any = new Error('startTime must be a valid ISO date string');
    error.code = 'INVALID_START_TIME';
    throw error;
  }

  // Calculate endTime
  const reservationEndTime = new Date(
    reservationStartTime.getTime() + duration * 60 * 1000,
  );

  // Find the reservation
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      restaurant: true,
      table: true,
    },
  });

  if (!reservation) {
    const error: any = new Error('Reservation not found');
    error.code = 'RESERVATION_NOT_FOUND';
    throw error;
  }

  // Check if reservation is cancelled (can't modify cancelled reservations)
  if (reservation.status === ReservationStatus.CANCELLED) {
    const error: any = new Error('Cannot modify a cancelled reservation');
    error.code = 'CANNOT_MODIFY_CANCELLED';
    throw error;
  }

  // Get restaurant to check opening hours
  const restaurant = await getRestaurantById(reservation.restaurantId);
  if (!restaurant) {
    const error: any = new Error('Restaurant not found');
    error.code = 'RESTAURANT_NOT_FOUND';
    throw error;
  }

  // Check if reservation is within opening hours
  const openingTime = new Date(restaurant.openingTime);
  const closingTime = new Date(restaurant.closingTime);

  if (
    !isWithinOpeningHours(
      reservationStartTime,
      reservationEndTime,
      openingTime,
      closingTime,
    )
  ) {
    const error: any = new Error(
      'Reservation must be within restaurant opening hours',
    );
    error.code = 'OUTSIDE_OPENING_HOURS';
    throw error;
  }

  // Find available tables using availability service (excluding current reservation)
  const availableTables = await findAvailableTables({
    restaurantId: reservation.restaurantId,
    partySize: reservation.partySize,
    startTime: reservationStartTime,
    endTime: reservationEndTime,
    excludeReservationId: reservationId, // Exclude current reservation from overlap check
  });

  if (availableTables.length === 0) {
    const error: any = new Error(
      'No available tables for the requested time and party size',
    );
    error.code = 'NO_AVAILABLE_TABLES';
    throw error;
  }

  // Try to keep the current table if it's available, otherwise find smallest suitable table
  let selectedTable = availableTables.find(
    (table) => table.id === reservation.tableId,
  );

  if (!selectedTable) {
    selectedTable = findSmallestSuitableTable(
      availableTables,
      reservation.partySize,
    );
  }

  if (!selectedTable) {
    const error: any = new Error('No suitable table found');
    error.code = 'NO_SUITABLE_TABLE';
    throw error;
  }

  // Update reservation with new startTime, endTime, and tableId (if changed)
  const updatedReservation = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      startTime: reservationStartTime,
      endTime: reservationEndTime,
      tableId: selectedTable.id,
    },
    include: {
      restaurant: true,
      table: true,
    },
  });

  return updatedReservation;
}
