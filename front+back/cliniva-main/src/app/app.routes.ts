import { Routes } from '@angular/router';
// import { HomeComponent } from './home/home.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { LoginComponent } from './auth/login/login.component';
import { RegisterComponent } from './auth/register/register.component';
import { AppointmentsComponent } from './admin/appointments/appointments.component';
import { NotificationsComponent } from './notifications/notifications.component';
import { DoctorsComponent } from './admin/doctors/doctors.component';
import { PrescriptionsComponent } from './admin/prescriptions/prescriptions.component';
import { DrugsComponent } from './admin/drugs/drugs.component';
import { DrugReservationsComponent } from './admin/drug-reservations/drug-reservations.component';
import { DoctorSchedulesComponent } from './admin/doctor-schedules/doctor-schedules.component';
import { UsersComponent } from './admin/users/users.component';
import { SettingsComponent } from './settings/settings.component';
import { ReportsComponent } from './admin/reports/reports.component';

export const routes: Routes = [
  // الصفحة الرئيسية معطّلة - التوجيه مباشرة للوحة التحكم
  // { path: '', component: HomeComponent },
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'appointments', component: AppointmentsComponent },
  { path: 'notifications', component: NotificationsComponent },
  { path: 'doctors', component: DoctorsComponent },
  { path: 'prescriptions', component: PrescriptionsComponent },
  { path: 'drugs', component: DrugsComponent },
  { path: 'drug-reservations', component: DrugReservationsComponent },
  { path: 'doctor-schedules', component: DoctorSchedulesComponent },
  { path: 'users', component: UsersComponent },
  { path: 'settings', component: SettingsComponent },
  { path: 'reports', component: ReportsComponent }
];
