import jwt from 'jsonwebtoken';
import { LRUCache } from 'lru-cache';
import { User } from '../models.js';

const JWT_SECRET = process.env.JWT_SECRET || 'lineless-dev-secret-change-in-production';
const JWT_EXPIRY = '7d';

const authUserCache = new LRUCache({ max: 500, ttl: 1000 * 30 });

export function invalidateAuthCache(userId) {
  if (userId) authUserCache.delete(String(userId));
}

export function generateToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const queryToken =
    req.method === 'GET' && req.path === '/queues/stream' && typeof req.query?.token === 'string'
      ? req.query.token
      : '';
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : queryToken;

  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  try {
    const decoded = verifyToken(token);
    let user = authUserCache.get(decoded.id);
    if (!user) {
      user = await User.findById(decoded.id).select('_id name email role studentId department isActive').lean();
      if (user) authUserCache.set(decoded.id, user);
    }
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'User not found or deactivated' });
    }
    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId || '',
      department: user.department || '',
      isActive: user.isActive,
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'Token expired' });
    }
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    }
    next();
  };
}
