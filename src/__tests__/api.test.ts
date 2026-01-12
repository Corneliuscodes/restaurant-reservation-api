import request from 'supertest';
import app from '../app';
import prisma from '../lib/prisma';

const ADMIN_API_KEY = process.env.ADMIN_API_KEY || 'test-admin-key';

describe('Restaurant API Tests', () => {
  let restaurantId: string;
  let tableId: string;

  // Clean up after all tests
  afterAll(async () => {
    await prisma.reservation.deleteMany({});
    await prisma.table.deleteMany({});
    await prisma.restaurant.deleteMany({});
    await prisma.$disconnect();
  });

  describe('Creating a restaurant', () => {
    it('should create a restaurant with valid data', async () => {
      const response = await request(app)
        .post('/api/restaurants')
        .set('Authorization', `Bearer ${ADMIN_API_KEY}`)
        .send({
          name: 'Test Restaurant',
          openingTime: '09:00:00',
          closingTime: '22:00:00',
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.name).toBe('Test Restaurant');
      restaurantId = response.body.id;
    });

    it('should reject creation without authentication', async () => {
      const response = await request(app)
        .post('/api/restaurants')
        .send({
          name: 'Unauthorized Restaurant',
          openingTime: '09:00:00',
          closingTime: '22:00:00',
        });

      expect(response.status).toBe(401);
    });
  });

  describe('Adding a table', () => {
    it('should add a table to a restaurant', async () => {
      const response = await request(app)
        .post(`/api/restaurants/${restaurantId}/tables`)
        .set('Authorization', `Bearer ${ADMIN_API_KEY}`)
        .send({
          tableNumber: 1,
          capacity: 4,
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.tableNumber).toBe(1);
      expect(response.body.capacity).toBe(4);
      tableId = response.body.id;
    });

    it('should reject table creation without authentication', async () => {
      const response = await request(app)
        .post(`/api/restaurants/${restaurantId}/tables`)
        .send({
          tableNumber: 2,
          capacity: 4,
        });

      expect(response.status).toBe(401);
    });
  });

  describe('Creating a reservation', () => {
    it('should create a reservation with valid data', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(14, 0, 0, 0); // 2:00 PM

      const response = await request(app)
        .post(`/api/restaurants/${restaurantId}/reservations`)
        .send({
          customerName: 'John Doe',
          phone: '1234567890',
          partySize: 2,
          startTime: tomorrow.toISOString(),
          duration: 120, // 2 hours
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.customerName).toBe('John Doe');
      expect(response.body.partySize).toBe(2);
      expect(response.body.status).toBe('CONFIRMED');
    });
  });

  describe('Preventing double booking', () => {
    it('should reject a reservation for the same table at overlapping time', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(15, 0, 0, 0); // 3:00 PM

      // Create first reservation
      const firstReservation = await request(app)
        .post(`/api/restaurants/${restaurantId}/reservations`)
        .send({
          customerName: 'Alice Smith',
          phone: '1111111111',
          partySize: 2,
          startTime: tomorrow.toISOString(),
          duration: 120, // 2 hours
        });

      expect(firstReservation.status).toBe(201);

      // Try to create overlapping reservation
      const overlappingTime = new Date(tomorrow);
      overlappingTime.setHours(15, 30, 0, 0); // 3:30 PM (overlaps with 3:00-5:00 PM)

      const secondReservation = await request(app)
        .post(`/api/restaurants/${restaurantId}/reservations`)
        .send({
          customerName: 'Bob Johnson',
          phone: '2222222222',
          partySize: 2,
          startTime: overlappingTime.toISOString(),
          duration: 120, // 2 hours
        });

      expect(secondReservation.status).toBe(409);
      expect(secondReservation.body.error).toContain('No available tables');
    });
  });

  describe('Rejecting reservations outside opening hours', () => {
    it('should reject a reservation before opening hours', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(7, 0, 0, 0); // 7:00 AM (before 9:00 AM opening)

      const response = await request(app)
        .post(`/api/restaurants/${restaurantId}/reservations`)
        .send({
          customerName: 'Early Bird',
          phone: '3333333333',
          partySize: 2,
          startTime: tomorrow.toISOString(),
          duration: 120,
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('opening hours');
    });

    it('should reject a reservation after closing hours', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(23, 0, 0, 0); // 11:00 PM (after 10:00 PM closing)

      const response = await request(app)
        .post(`/api/restaurants/${restaurantId}/reservations`)
        .send({
          customerName: 'Night Owl',
          phone: '4444444444',
          partySize: 2,
          startTime: tomorrow.toISOString(),
          duration: 120,
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('opening hours');
    });
  });
});
