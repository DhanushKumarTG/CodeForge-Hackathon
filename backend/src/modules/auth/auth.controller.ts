import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppConfig } from '../../config/app-config.service';
import { AuthUser, CurrentUser, Public } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { ZodPipe } from '../../common/zod.pipe';
import {
  AuthService,
  ChangePasswordDto,
  LoginDto,
  SignupDto,
  changePasswordSchema,
  loginSchema,
  signupSchema,
} from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cfg: AppConfig,
  ) {}

  @Public()
  @Strict()
  @Post('login')
  @HttpCode(200)
  async login(@Body(new ZodPipe(loginSchema)) dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(dto);
    this.setCookie(res, token);
    return this.auth.profile(user);
  }

  @Public()
  @Strict()
  @Post('signup')
  async signup(@Body(new ZodPipe(signupSchema)) dto: SignupDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.signup(dto);
    this.setCookie(res, token);
    return this.auth.profile(user);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(this.cfg.get('COOKIE_NAME'), { path: '/' });
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.profile(user);
  }

  @Post('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() user: AuthUser, @Body(new ZodPipe(changePasswordSchema)) dto: ChangePasswordDto) {
    await this.auth.changePassword(user, dto);
  }

  private setCookie(res: Response, token: string): void {
    res.cookie(this.cfg.get('COOKIE_NAME'), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cfg.get('COOKIE_SECURE'),
      path: '/',
      maxAge: this.cfg.get('JWT_EXPIRES_IN_HOURS') * 3600 * 1000,
    });
  }
}
