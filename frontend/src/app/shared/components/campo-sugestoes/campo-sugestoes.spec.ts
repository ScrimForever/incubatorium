import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { CampoSugestoes } from './campo-sugestoes';

@Component({
  imports: [CampoSugestoes, ReactiveFormsModule],
  template: `<app-campo-sugestoes inputId="setor" [opcoes]="opcoes" [formControl]="controle" />`,
})
class Hospedeiro {
  readonly opcoes = ['Educação', 'Energia', 'Tecnologia da informação'];
  readonly controle = new FormControl('', { nonNullable: true });
}

describe('CampoSugestoes', () => {
  let fixture: ComponentFixture<Hospedeiro>;
  let campo: HTMLInputElement;

  const opcoes = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('[role="option"]')].map((li: HTMLElement) =>
      li.textContent!.trim(),
    );

  function digitar(texto: string): void {
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function teclar(key: string): void {
    campo.dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(Hospedeiro);
    fixture.detectChanges();
    campo = fixture.nativeElement.querySelector('#setor');
  });

  it('abre a lista inteira ao focar e fecha ao sair', () => {
    expect(opcoes()).toEqual([]);
    campo.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(opcoes().length).toBe(3);

    campo.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(opcoes()).toEqual([]);
    expect(fixture.componentInstance.controle.touched).toBe(true);
  });

  it('filtra sem acento nem caixa enquanto se digita', () => {
    digitar('educac');
    expect(opcoes()).toEqual(['Educação']);
    digitar('E');
    expect(opcoes()).toEqual(['Educação', 'Energia', 'Tecnologia da informação']);
  });

  it('aceita texto fora da lista como valor', () => {
    digitar('Aquicultura');
    expect(opcoes()).toEqual([]);
    expect(fixture.componentInstance.controle.value).toBe('Aquicultura');
  });

  it('escolhe pelo mouse e pelo teclado', () => {
    digitar('en');
    fixture.nativeElement
      .querySelector('[role="option"]')
      .dispatchEvent(new MouseEvent('mousedown', { cancelable: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.controle.value).toBe('Energia');
    expect(opcoes()).toEqual([]);

    digitar('tec');
    teclar('ArrowDown');
    teclar('Enter');
    expect(fixture.componentInstance.controle.value).toBe('Tecnologia da informação');
  });

  it('abre com todas as opções mesmo já preenchido, da lista ou não', () => {
    fixture.componentInstance.controle.setValue('tecnolgia');
    fixture.detectChanges();
    expect(campo.value).toBe('tecnolgia');
    campo.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(opcoes().length).toBe(3);
  });
});
