import { query } from '../../../config/database';

export const findAccountNotifications = async (userId: number, limit: number, offset: number) => {
  const [items, counts] = await Promise.all([
    query(`SELECT "NotificationID" AS id,"Title" AS title,"Content" AS content,"IsRead" AS "isRead","SentAt" AS "sentAt" FROM "Notifications" WHERE "UserID"=$1 ORDER BY "SentAt" DESC,"NotificationID" DESC LIMIT $2 OFFSET $3`, [userId, limit, offset]),
    query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE NOT "IsRead")::int AS "unreadCount" FROM "Notifications" WHERE "UserID"=$1`, [userId]),
  ]);
  return { items: items.rows, counts: counts.rows[0] };
};

export const markAccountNotificationRead = (id: number, userId: number) =>
  query(`UPDATE "Notifications" SET "IsRead"=true WHERE "NotificationID"=$1 AND "UserID"=$2 RETURNING "NotificationID" AS id,"IsRead" AS "isRead"`, [id, userId]);
