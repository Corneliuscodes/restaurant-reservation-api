import { Request, Response, NextFunction } from 'express';

/**
 * API key-based authentication middleware
 * Expects: Authorization: Bearer <API_KEY>
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  // Check if Authorization header is present
  if (!authHeader) {
    return res.status(401).json({ error: 'Unauthorized: Missing Authorization header' });
  }

  // Check if header starts with "Bearer "
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Invalid Authorization header format' });
  }

  // Extract the API key
  const apiKey = authHeader.substring(7); // Remove "Bearer " prefix

  // Get the expected API key from environment variables
  const expectedApiKey = process.env.ADMIN_API_KEY;

  // Check if ADMIN_API_KEY is configured
  if (!expectedApiKey) {
    console.error('ADMIN_API_KEY is not configured in environment variables');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  // Compare the provided API key with the expected one
  if (apiKey !== expectedApiKey) {
    return res.status(401).json({ error: 'Unauthorized: Invalid API key' });
  }

  // Authentication successful, proceed to next middleware
  next();
}
