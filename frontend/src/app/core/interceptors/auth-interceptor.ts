import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TokenStore } from '../auth/token-store';
import { API_BASE } from '../constants/api-routes';

/**
 * Injeta o bearer token nas requisições da nossa API. Nenhum service anexa header
 * na mão. API pública de fora (IBGE, ViaCEP) não recebe o token: vazaria a sessão,
 * e o IBGE recusa o header no preflight.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE)) {
    return next(req);
  }
  const token = inject(TokenStore).get();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};
