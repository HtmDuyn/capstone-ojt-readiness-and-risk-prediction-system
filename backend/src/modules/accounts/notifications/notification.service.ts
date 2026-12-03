import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { inputObject } from '../../../shared/validation/primitives';
import { findAccountNotifications,markAccountNotificationRead } from './notification.repository';

export async function accountNotifications(params:Record<string,unknown>,userId:number){
 const p=pagination(params,[]);
 const { items, counts } = await findAccountNotifications(userId,p.limit,p.offset);
 return {items,...counts,page:p.page,limit:p.limit};
}

export async function readAccountNotification(id:number,body:unknown,userId:number){
 const b=inputObject(body,['isRead']);if(b.isRead!==true)throw invalid('isRead must be true.');
 const result=await markAccountNotificationRead(id,userId);
 if(!result.rowCount)throw invalid('Không tìm thấy thông báo.',404,'NOTIFICATION_NOT_FOUND');
 return result.rows[0];
}
