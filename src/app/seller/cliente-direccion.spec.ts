import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ClienteDireccion, controlesClienteDireccion } from './cliente-direccion';

const API = '/api/v1/gestik';
const cliente = { idCliente: 5, nombre: 'Carlos Ramírez', empresa: null, telefono: '5512345678', correo: 'carlos@example.com' };
const direccion = { idDireccion: 8, direccion: 'Av. Hidalgo 120', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null, idCliente: 5 };
const espera = () => new Promise(r => setTimeout(r));

describe('ClienteDireccion', () => {
  let http: HttpTestingController;
  let cd: ClienteDireccion;
  let form: ReturnType<FormBuilder['group']>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    form = new FormBuilder().group(controlesClienteDireccion());
    cd = new ClienteDireccion(form, TestBed.inject(HttpClient), () => true);
    cd.actualizarValidadores();

    const cargado = cd.precargar('5512345678', cliente, 8);
    http.expectOne(r => r.url === `${API}/clientes`).flush([cliente]);
    http.expectOne(`${API}/clientes/5/direcciones`).flush([direccion]);
    await cargado;
  });

  afterEach(() => http.verify());

  it('precargar deja elegidos cliente y dirección sin volver a buscar', async () => {
    await espera();
    expect(form.getRawValue()).toEqual(expect.objectContaining({ idCliente: 5, idDireccion: 8, nombre: 'Carlos Ramírez', colonia: 'Centro' }));
    expect(form.get('nombre')!.disabled).toBe(true);
    const ids = await cd.asegurar();
    expect(ids).toEqual({ idCliente: 5, idDireccion: 8 });
  });

  it('corregir datos cuenta los folios y envía PUT con el mismo teléfono una sola vez', async () => {
    cd.corregirCliente();
    http.expectOne(`${API}/ordenes-servicio`).flush([{ idCliente: 5 }, { idCliente: 6 }]);
    http.expectOne(`${API}/entregas`).flush([{ idCliente: 5 }]);
    await espera();
    expect(cd.foliosCliente()).toBe(2);

    form.patchValue({ nombre: 'Carlos Ramírez Soto', correo: '' });
    const primero = cd.asegurar();
    const put = http.expectOne(`${API}/clientes/5`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ nombre: 'Carlos Ramírez Soto', empresa: null, telefono: '5512345678', correo: null });
    put.flush({ mensaje: 'ok', datos: { ...cliente, nombre: 'Carlos Ramírez Soto', correo: null } });
    await primero;
    expect(cd.clienteElegido?.nombre).toBe('Carlos Ramírez Soto');

    await cd.asegurar(); // reintento: no repite el PUT
  });

  it('cancelar la corrección repone los datos y no envía nada', async () => {
    cd.corregirCliente();
    http.expectOne(`${API}/ordenes-servicio`).flush([]);
    http.expectOne(`${API}/entregas`).flush([]);
    form.patchValue({ nombre: 'Otro' });
    cd.cancelarCorreccionCliente();
    expect(form.getRawValue().nombre).toBe('Carlos Ramírez');
    expect(await cd.asegurar()).toEqual({ idCliente: 5, idDireccion: 8 });
  });

  it('editar dirección sin cambios no crea otra', async () => {
    cd.editarDireccion();
    expect(await cd.asegurar()).toEqual({ idCliente: 5, idDireccion: 8 });
  });

  it('editar dirección con cambios la guarda como nueva y no la duplica al reintentar', async () => {
    cd.editarDireccion();
    form.patchValue({ direccion: 'Av. Hidalgo 210', cp: '56190' });
    const guardado = cd.asegurar();
    await espera();
    const post = http.expectOne(`${API}/clientes/5/direcciones`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ direccion: 'Av. Hidalgo 210', colonia: 'Centro', ciudad: 'Texcoco', cp: '56190', referencias: null });
    post.flush({ mensaje: 'ok', datos: { ...direccion, idDireccion: 9, direccion: 'Av. Hidalgo 210', cp: '56190' } });
    expect(await guardado).toEqual({ idCliente: 5, idDireccion: 9 });
    expect(await cd.asegurar()).toEqual({ idCliente: 5, idDireccion: 9 });
  });

  it('con la dirección editada los campos son obligatorios', () => {
    cd.editarDireccion();
    form.patchValue({ cp: '' });
    expect(form.get('cp')!.invalid).toBe(true);
    cd.cancelarEdicionDireccion();
    expect(form.get('cp')!.valid).toBe(true);
    expect(form.getRawValue().cp).toBe('56100');
  });
});
