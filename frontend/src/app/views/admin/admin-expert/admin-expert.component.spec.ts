import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdminExpertComponent } from './admin-expert.component';

describe('AdminExpertComponent', () => {
  let component: AdminExpertComponent;
  let fixture: ComponentFixture<AdminExpertComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminExpertComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdminExpertComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra el motivo si el servidor rechaza el alta', () => {
    component.submit({ valid: true });

    TestBed.inject(HttpTestingController).expectOne(r => r.method === 'POST')
      .flush({ message: 'Ya existe' }, { status: 409, statusText: 'Conflict' });

    expect(component.error).toBe('Ya existe');
    expect(component.message).toBe('');
  });
});
