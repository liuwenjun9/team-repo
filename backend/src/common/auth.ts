import { CanActivate, createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';

/**
 * 单机版：不再有账号和家庭体系。
 * 保留家庭编号 1 作为内部数据分区，避免业务代码整体重写。
 */
export const HOUSEHOLD_ID = 1;

export const LOCAL_USER = {
  id: 1,
  nickname: '我',
  familyId: HOUSEHOLD_ID,
};

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    return true;
  }
}

export const CurrentUser = createParamDecorator(() => LOCAL_USER);

export function requireFamily(_user?: any): number {
  return HOUSEHOLD_ID;
}
