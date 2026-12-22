import { QueueToken, Notification } from '../models.js';
import { sendUserEvent } from '../lib/sse.js';

export function getTodayDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function createAndPushNotification({ userId, tokenId = null, serviceId = null, type, title, message }) {
  const notification = await Notification.create({
    userId,
    tokenId,
    serviceId,
    type,
    title,
    message,
  });
  sendUserEvent(userId, 'notification', {
    id: notification._id.toString(),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    tokenId: tokenId ? String(tokenId) : null,
    serviceId: serviceId ? String(serviceId) : null,
    read: false,
    createdAt: notification.createdAt,
  });
  return notification;
}

/**
 * Notify waiting students whose turn is approaching (up to 3 people away) — SCRUM-34
 */
export async function notifyApproachingStudents(service, dateKey) {
  const waitingTokens = await QueueToken.find({
    serviceId: service._id,
    dateKey,
    status: 'waiting',
  })
    .sort({ sequenceNumber: 1 })
    .limit(4);

  for (let i = 0; i < waitingTokens.length; i += 1) {
    const token = waitingTokens[i];
    if (!token.approachingNotified) {
      const aheadText = i === 0 ? 'You are next!' : `${i} person${i > 1 ? 's' : ''} ahead of you.`;
      await createAndPushNotification({
        userId: token.userId,
        tokenId: token._id,
        serviceId: service._id,
        type: 'turn_approaching',
        title: `Turn approaching for ${token.tokenNumber}`,
        message: `${service.name} (${service.location || 'Campus Counter'}): ${aheadText} Please head to the counter soon.`,
      });
      token.approachingNotified = true;
      await token.save();
    }
  }
}
