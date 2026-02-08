import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface DoctorSchedule {
  id?: number;
  doctor_id: number;
  date: string;
  max_appointments: number;
  start_time?: string;
  end_time?: string;
  appointment_duration?: number;
  is_available?: boolean;
  booked_count?: number;
  available_slots?: number;
}

@Injectable({
  providedIn: 'root'
})
export class DoctorSchedulesService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getSchedules(doctorId?: number): Observable<any> {
    let url = `${this.apiUrl}/doctor-schedules`;
    if (doctorId) {
      url += `?doctor_id=${doctorId}`;
    }
    return this.http.get(url, {
      headers: this.getHeaders()
    });
  }

  getAvailableSlots(doctorId: number, date: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/doctor-schedules/available-slots`, {
      headers: this.getHeaders(),
      params: { doctor_id: doctorId.toString(), date }
    });
  }

  createSchedule(schedule: DoctorSchedule): Observable<any> {
    return this.http.post(`${this.apiUrl}/doctor-schedules`, schedule, {
      headers: this.getHeaders()
    });
  }

  deleteSchedule(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/doctor-schedules/${id}`, {
      headers: this.getHeaders()
    });
  }

  updateSchedule(id: number, schedule: DoctorSchedule): Observable<any> {
    return this.http.put(`${this.apiUrl}/doctor-schedules/${id}`, schedule, {
      headers: this.getHeaders()
    });
  }
}

