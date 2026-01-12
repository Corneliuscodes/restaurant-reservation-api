# Restaurant Reservation API

A robust REST API for managing restaurant reservations, tables, and availability. Built with TypeScript, Express, Prisma, and Redis for high performance and scalability.

## Project Overview

This API provides a complete solution for restaurant reservation management, allowing restaurants to:
- Manage restaurant information and operating hours
- Configure tables with different capacities
- Check real-time availability for specific dates and party sizes
- Create, update, and cancel reservations
- View reservations by restaurant and date

The system uses Redis caching to optimize availability queries and implements API key-based authentication for administrative operations.

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Language**: TypeScript
- **ORM**: Prisma
- **Database**: MySQL
- **Cache**: Redis (ioredis)
- **Testing**: Jest with ts-jest
- **Development**: ts-node-dev

## Prerequisites

Before you begin, ensure you have the following installed:

- Node.js (v18 or higher)
- npm or yarn
- MySQL database server
- Redis server

## Setup Instructions

### 1. Clone the Repository

```bash
git clone <repository-url>
cd restaurant_api
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
# Server Configuration
PORT=3000

# Database Configuration
DATABASE_URL=""

# Redis Configuration
REDIS_URL=""

# API Authentication
ADMIN_API_KEY=""
```

### 4. Database Setup

#### Generate Prisma Client

```bash
npm run prisma:generate
```

#### Run Database Migrations

```bash
npm run prisma:migrate
```

This will create all necessary tables in your MySQL database:
- `restaurants` - Restaurant information and operating hours
- `tables` - Table configurations with capacities
- `reservations` - Reservation records

#### (Optional) Open Prisma Studio

To view and manage your database through a GUI:

```bash
npm run prisma:studio
```

### 5. Redis Setup

#### Install Redis

**Windows:**
- Download and install Redis from [Redis for Windows](https://github.com/microsoftarchive/redis/releases)
- Or use WSL2 with Redis installed

**macOS:**
```bash
brew install redis
brew services start redis
```

**Linux:**
```bash
sudo apt-get install redis-server
sudo systemctl start redis
```

#### Verify Redis is Running

```bash
redis-cli ping
# Should return: PONG
```

The application will automatically connect to Redis on startup. If Redis is unavailable, the application will continue to function but without caching capabilities.

## Running the Application

### Development Mode

```bash
npm run dev
```

The server will start on `http://localhost:3000` (or the port specified in your `.env` file).

### Production Mode

1. Build the TypeScript code:
```bash
npm run build
```

2. Start the server:
```bash
npm start
```

## Running Tests

Run all tests:
```bash
npm test
```

Run tests in watch mode:
```bash
npm run test:watch
```

Test coverage is collected for all source files except type definitions and `server.ts`.

## API Endpoints

### Health Check

- **GET** `/health`
  - Returns server health status
  - No authentication required

### Restaurants

- **POST** `/api/restaurants`
  - Create a new restaurant
  - **Authentication**: Required (Bearer token)
  - **Body**:
    ```json
    {
      "name": "Restaurant Name",
      "openingTime": "09:00:00",
      "closingTime": "22:00:00"
    }
    ```

- **GET** `/api/restaurants/:id`
  - Get restaurant details by ID
  - **Authentication**: Not required

- **GET** `/api/restaurants/:id/availability`
  - Get available time slots for a specific date and party size
  - **Query Parameters**:
    - `partySize` (required): Number of guests
    - `date` (required): Date in YYYY-MM-DD format
  - **Example**: `/api/restaurants/{id}/availability?partySize=4&date=2024-01-15`
  - **Authentication**: Not required
  - **Response**: Array of ISO datetime strings representing available slots

- **POST** `/api/restaurants/:id/tables`
  - Add a table to a restaurant
  - **Authentication**: Required (Bearer token)
  - **Body**:
    ```json
    {
      "tableNumber": 1,
      "capacity": 4
    }
    ```

- **GET** `/api/restaurants/:id/reservations`
  - Get all reservations for a restaurant on a specific date
  - **Query Parameters**:
    - `date` (required): Date in YYYY-MM-DD format
  - **Example**: `/api/restaurants/{id}/reservations?date=2024-01-15`
  - **Authentication**: Not required

- **POST** `/api/restaurants/:id/reservations`
  - Create a new reservation
  - **Authentication**: Not required
  - **Body**:
    ```json
    {
      "customerName": "John Doe",
      "phone": "+1234567890",
      "partySize": 4,
      "startTime": "2024-01-15T19:00:00.000Z",
      "endTime": "2024-01-15T21:00:00.000Z"
    }
    ```

### Reservations

- **PATCH** `/api/reservations/:id`
  - Update an existing reservation
  - **Authentication**: Not required
  - **Body**: (all fields optional)
    ```json
    {
      "customerName": "Jane Doe",
      "phone": "+1234567890",
      "partySize": 6,
      "startTime": "2024-01-15T20:00:00.000Z",
      "endTime": "2024-01-15T22:00:00.000Z"
    }
    ```

- **PATCH** `/api/reservations/:id/cancel`
  - Cancel a reservation
  - **Authentication**: Not required
  - **Body**: Empty or `{}`

## Authentication

Administrative endpoints require API key authentication via Bearer token in the Authorization header:

```
Authorization: Bearer <ADMIN_API_KEY>
```

Set the `ADMIN_API_KEY` environment variable to your desired secret key.

## Database Migrations

### Create a New Migration

After modifying the Prisma schema (`prisma/schema.prisma`):

```bash
npm run prisma:migrate
```

This will:
1. Create a new migration file
2. Apply the migration to your database
3. Regenerate the Prisma Client

### Reset Database (Development Only)

⚠️ **Warning**: This will delete all data!

```bash
npx prisma migrate reset
```

## Project Structure

```
restaurant_api/
├── src/
│   ├── __tests__/          # Test files
│   ├── controllers/        # Request handlers
│   ├── lib/                # Library files (Prisma, Redis)
│   ├── middlewares/        # Express middlewares
│   ├── routes/             # Route definitions
│   ├── services/           # Business logic
│   ├── utils/              # Utility functions
│   ├── app.ts              # Express app configuration
│   └── server.ts           # Server entry point
├── prisma/
│   ├── migrations/         # Database migrations
│   └── schema.prisma       # Prisma schema
├── dist/                   # Compiled JavaScript (generated)
├── jest.config.js          # Jest configuration
├── tsconfig.json           # TypeScript configuration
└── package.json            # Dependencies and scripts
```

## Features

- ✅ RESTful API design
- ✅ TypeScript for type safety
- ✅ Prisma ORM for database operations
- ✅ Redis caching for performance optimization
- ✅ API key authentication for admin endpoints
- ✅ Comprehensive error handling
- ✅ Input validation
- ✅ Reservation conflict detection
- ✅ Availability caching (5-minute TTL)
- ✅ Test suite with Jest

## License

ISC
