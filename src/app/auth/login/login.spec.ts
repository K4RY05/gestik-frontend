import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sesion } from '../sesion';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ignora un segundo envío mientras entra', async () => {
    const entrar = vi.spyOn(TestBed.inject(Sesion), 'entrar').mockReturnValue(new Promise(() => {}));
    component.loginForm.setValue({ username: 'ana', password: 'x' });
    component.onSubmit();
    component.onSubmit();
    expect(entrar).toHaveBeenCalledTimes(1);
    expect(component.enviando()).toBe(true);
  });
});
