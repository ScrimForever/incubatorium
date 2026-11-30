import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { APP_ROUTES, entradaDe } from '../constants/app-constants';
import { Auth } from '../services/auth';

/**
 * Gestão dos incubados: só o colaborador. O admin passa no backend, mas a
 * spec do Scrim põe essa tarefa na equipe da incubadora.
 */
export const colaboradorGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);

  return auth.me().pipe(
    map((user) => (user.role === 'colaborador' ? true : router.parseUrl(entradaDe(user.role)))),
    catchError(() => of(router.parseUrl(APP_ROUTES.login))),
  );
};
