import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { generateToken, verifyToken } from '../lib/auth.js';

function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    studentId: user.studentId || '',
    department: user.department || '',
    phoneNumber: user.phoneNumber || '',
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export default async function authHandler(req, res) {
  const path = req.path;
  if (req.method === 'POST' && path === '/signup') return handleSignup(req, res);
  if (req.method === 'POST' && path === '/login') return handleLogin(req, res);
  if (req.method === 'POST' && path === '/forgot-password') return handleForgotPassword(req, res);
  if (req.method === 'POST' && path === '/reset-password') return handleResetPassword(req, res);
  if (req.method === 'GET' && path === '/verify') return handleVerify(req, res);
  if (req.method === 'POST' && path === '/logout') return res.json({ success: true, message: 'Logged out' });
  return res.status(404).json({ success: false, error: 'Auth endpoint not found' });
}

// SCRUM-9: Student Registration
async function handleSignup(req, res) {
  try {
    const { name, email, password, studentId, department, phoneNumber } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, error: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      return res.status(409).json({ success: false, error: 'An account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'student',
      studentId: studentId ? String(studentId).trim() : '',
      department: department ? String(department).trim() : '',
      phoneNumber: phoneNumber ? String(phoneNumber).trim() : '',
    });

    const token = generateToken(user);
    return res.status(201).json({ success: true, token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ success: false, error: 'Registration failed' });
  }
}

// SCRUM-10: Student / Staff / Admin Login
async function handleLogin(req, res) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, error: 'Account has been deactivated' });
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    const token = generateToken(user);
    return res.json({ success: true, token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'Login failed' });
  }
}

// SCRUM-13: Forgot Password — issue time-limited reset token
async function handleForgotPassword(req, res) {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Always respond cleanly to avoid email enumeration
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account exists for that email, a password reset token has been generated.',
      });
    }

    const rawToken = crypto.randomBytes(20).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetTokenHash = resetTokenHash;
    user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    return res.json({
      success: true,
      message: 'Reset token generated. Valid for 15 minutes.',
      // Returned in development/demo mode so UI can complete reset without an SMTP server
      ...(process.env.NODE_ENV !== 'production' ? { resetToken: rawToken } : {}),
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ success: false, error: 'Could not start password reset' });
  }
}

// SCRUM-13: Reset Password using reset token
async function handleResetPassword(req, res) {
  try {
    const { email, resetToken, newPassword } = req.body || {};
    if (!email || !resetToken || !newPassword) {
      return res.status(400).json({ success: false, error: 'Email, reset token, and new password are required' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ success: false, error: 'New password must be at least 6 characters' });
    }

    const resetTokenHash = crypto.createHash('sha256').update(String(resetToken).trim()).digest('hex');
    const user = await User.findOne({
      email: String(email).trim().toLowerCase(),
      resetTokenHash,
      resetTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ success: false, error: 'Invalid or expired reset token' });
    }

    user.password = await bcrypt.hash(String(newPassword), 10);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    await user.save();

    return res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ success: false, error: 'Could not reset password' });
  }
}

async function handleVerify(req, res) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    const decoded = verifyToken(authHeader.split(' ')[1]);
    const user = await User.findById(decoded.id).select('-password -resetTokenHash -resetTokenExpiresAt').lean();
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'User not found or deactivated' });
    }
    return res.json({ success: true, user: sanitizeUser(user) });
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }
}
