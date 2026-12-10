import { Routes } from '@angular/router';
import { guardSesion } from './auth/sesion';

export const routes: Routes = [
  { 
    path: 'login', 
    loadComponent: () => import('./auth/login/login').then(m => m.Login) 
  },
  { 
    path: 'admin', 
    canActivate: [guardSesion],
    data: { roles: ['Administrador'] },
    children: [
      { path: 'users', loadComponent: () => import('./admin/users/users').then(m => m.Users) },
      { path: 'products', loadComponent: () => import('./admin/products/products').then(m => m.Products) },
      { path: 'main', loadComponent: () => import('./admin/metrics/metrics').then(m => m.Metrics) },
      { path: '', redirectTo: 'main', pathMatch: 'full' }
    ]
  },

  { 
    path: 'seller', 
    canActivate: [guardSesion],
    data: { roles: ['Vendedor', 'Administrador'] },
    children: [
      { path: 'main', loadComponent: () => import('./seller/mainsaller/mainsaller').then(m => m.Mainsaller) },
      { path: 'form', loadComponent: () => import('./seller/formsaller/formsaller').then(m => m.Formsaller) },
      { path: 'form/:id', loadComponent: () => import('./seller/formsaller/formsaller').then(m => m.Formsaller) },
      { path: 'delivery', loadComponent: () => import('./seller/delivery/delivery').then(m => m.Delivery) },
      { path: 'delivery/:id', loadComponent: () => import('./seller/delivery/delivery').then(m => m.Delivery) },
      { path: '', redirectTo: 'main', pathMatch: 'full' }
    ]
  },

  { 
    path: 'installer', 
    canActivate: [guardSesion],
    data: { roles: ['Técnico', 'Administrador'] },
    children: [
      { path: 'main', loadComponent: () => import('./installer/maininstaler/maininstaler').then(m => m.Maininstaler) },
      { path: '', redirectTo: 'main', pathMatch: 'full' }
    ]
  },

  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: '**', redirectTo: 'login' }
];