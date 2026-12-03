import type { PoolClient } from 'pg';
import { transaction } from '../../database/transaction';
import { inputError as invalid } from '../../shared/errors';
import { findActiveAccountForReset } from './auth.repository';

export async function withActiveAccount(email:string,work:(client:PoolClient,account:{UserID:number;AuthVersion:number;Email:string})=>Promise<boolean>) {
 return transaction(async client=>{
  const account=await findActiveAccountForReset(client,email);
  return account?work(client,account):false;
 },undefined,{lockTimeoutMs:5000,unavailableError:()=>invalid('Không thể đặt lại mật khẩu lúc này.',503)});
}
