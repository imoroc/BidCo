import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthExpertService } from '../../services/auth.expert.service';
import { ExpertCommentsComponent } from './expert-comments.component';

describe('ExpertCommentsComponent', () => {
  let component: ExpertCommentsComponent;
  let fixture: ComponentFixture<ExpertCommentsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpertCommentsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpertCommentsComponent);
    component = fixture.componentInstance;
    component.comment = { comentarioID: 4, subastaID: 9, trabajadorID: 1, autor: 'Eva', comentario: 'Comentario de prueba', precioEstimado: 100 };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('firma la valoración con el nombre que trae, sin pedir el perfil del experto', () => {
    expect(fixture.nativeElement.querySelector('.expert-name').textContent).toBe('Eva');
    expect(() => TestBed.inject(HttpTestingController).expectNone(() => true)).not.toThrow();
  });

  it('solo su autor puede editarla', () => {
    const entrar = (trabajadorID: number) => {
      TestBed.inject(AuthExpertService).currentUser.next({ trabajadorID, nombreUsuario: 'x', correoElectronico: 'x@example.com' });
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('.btn-edit');
    };
    expect(fixture.nativeElement.querySelector('.btn-edit')).toBeNull();
    expect(entrar(2)).toBeNull();
    expect(entrar(1)).not.toBeNull();
  });
});
