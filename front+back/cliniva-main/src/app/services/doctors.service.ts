import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { AdminService } from './admin.service';

export interface Doctor {
  id?: number;
  name: string;
  email: string;
  phone?: string;
  role: 'doctor';
  specialization?: string;
  department?: string;
  experience?: number;
  qualification?: string;
  bio?: string;
  status?: 'active' | 'inactive';
  created_at?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DoctorsService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private adminService: AdminService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getDoctors(): Observable<any> {
    // Use the new /api/doctors endpoint that's available for all authenticated users
    return this.http.get(`${this.apiUrl}/doctors`, {
      headers: this.getHeaders()
    });
  }

  getDoctorById(id: number): Observable<any> {
    return this.adminService.getUserById(id);
  }

  // Note: Creating/updating doctors should be done through user registration/update
  // The backend doesn't have a specific doctors endpoint, so these methods
  // would need to be implemented differently or the backend would need new endpoints
  createDoctor(doctor: Doctor): Observable<any> {
    // This would need to call a user creation endpoint with role=doctor
    // For now, return an error or implement user registration
    throw new Error('Doctor creation should be done through user registration with role=doctor');
  }

  updateDoctor(id: number, doctor: Partial<Doctor>): Observable<any> {
    // Backend doesn't have a doctor update endpoint
    // This would need to be implemented in the backend or use a user update endpoint
    throw new Error('Doctor update endpoint not available in backend');
  }

  deleteDoctor(id: number): Observable<any> {
    // Backend doesn't have a doctor delete endpoint
    throw new Error('Doctor delete endpoint not available in backend');
  }
}

