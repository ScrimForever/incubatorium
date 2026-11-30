import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { UserRead } from '../../core/models/auth';
import { Janela } from '../../core/models/consultoria';
import { Consultorias } from './consultorias';

const CONSULTOR: UserRead = {
  id: 'c1',
  email: 'con@x.com',
  is_active: true,
  is_superuser: false,
  is_verified: true,
  is_incubado: false,
  is_admin: false,
  is_consultor: true,
  is_colaborador: false,
};

/** Amanhã, para a consultoria estar entre as "Próximas". */
function amanha(hora: string): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const [h, m] = hora.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function agenda(): Janela[] {
  return [
    {
      id: 1,
      consultor_email: CONSULTOR.email,
      data: amanha('09:00').slice(0, 10),
      hora_inicio: '09:00:00',
      hora_fim: '10:00:00',
      duracao_minutos: 60,
      horarios: [
        {
          id: 42,
          janela_id: 1,
          consultor_email: CONSULTOR.email,
          inicio: amanha('09:00'),
          fim: amanha('10:00'),
          incubado_email: 'ana@x.com',
          reservado_em: new Date().toISOString(),
        },
      ],
    },
  ];
}

describe('Consultorias — cancelar consultoria', () => {
  let fixture: ComponentFixture<Consultorias>;
  let backend: HttpTestingController;

  /** Responde tudo o que estiver pendente para a URL. */
  function responder(url: string, corpo: object): void {
    for (const req of backend.match((r) => r.url === url)) {
      req.flush(corpo);
    }
  }

  function botao(texto: string): HTMLButtonElement | undefined {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === texto,
    );
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Consultorias],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Consultorias);
    fixture.detectChanges();
    responder('/api/users/me', CONSULTOR);
    responder('/api/questionario/todos', []);
    responder('/api/consultorias/agenda/minha', agenda());
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.lista-item') as HTMLButtonElement).click();
    fixture.detectChanges();
  });

  it('o botão não tem mais cadeado e pede confirmação antes de apagar', () => {
    const cancelar = botao('Cancelar consultoria');
    expect(cancelar?.disabled).toBeFalse();
    cancelar?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Não dá para desfazer');
    expect(backend.match((r) => r.method === 'DELETE').length).toBe(0);
  });

  it('confirmado, apaga o horário e relê a agenda', () => {
    botao('Cancelar consultoria')?.click();
    fixture.detectChanges();
    // Agora há dois "Cancelar consultoria": o do corpo sumiu e o do rodapé confirma.
    botao('Cancelar consultoria')?.click();

    const req = backend.expectOne('/api/consultorias/horarios/42');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    responder('/api/consultorias/agenda/minha', []);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Consultoria cancelada');
    expect(fixture.nativeElement.querySelector('.consultorias-modal')).toBeNull();
  });
});
