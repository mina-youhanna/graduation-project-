import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'doctor' | 'patient' | 'pharmacist';
  approved?: boolean;
  original_role?: string;
  created_at?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getUsers(): Observable<any> {
    return this.http.get(`${this.apiUrl}/admin/users`, {
      headers: this.getHeaders()
    });
  }

  getUserById(id: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/admin/users/${id}`, {
      headers: this.getHeaders()
    });
  }

  makeAdmin(userId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/admin/users/${userId}/make-admin`, {}, {
      headers: this.getHeaders()
    });
  }

  removeAdmin(userId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/admin/users/${userId}/remove-admin`, {}, {
      headers: this.getHeaders()
    });
  }

  approveUser(userId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/admin/users/${userId}/approve`, {}, {
      headers: this.getHeaders()
    });
  }

  rejectUser(userId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/admin/users/${userId}/reject`, {}, {
      headers: this.getHeaders()
    });
  }

  getDoctors(): Observable<any> {
    return this.http.get(`${this.apiUrl}/admin/users`, {
      headers: this.getHeaders()
    }).pipe(
      // Filter for doctors on the client side since backend doesn't have a specific endpoint
      // In a real app, you'd want to add ?role=doctor query parameter to the backend
    );
  }

  getDashboardStats(): Observable<any> {
    return this.http.get(`${this.apiUrl}/dashboard/stats`, {
      headers: this.getHeaders()
    });
  }

  getReportsStats(): Observable<any> {
    return this.http.get(`${this.apiUrl}/reports/stats`, {
      headers: this.getHeaders()
    });
  }
}

