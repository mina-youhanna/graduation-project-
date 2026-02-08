import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap, catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role: string;
  phone?: string;
  profile_image?: string;
}

export interface AuthResponse {
  token?: string;
  user?: any;
  message?: string;
  pending_approval?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';
  private currentUser: any = null;

  constructor(private http: HttpClient) {
    // Load user from localStorage on init
    const userStr = localStorage.getItem('user');
    if (userStr) {
      this.currentUser = JSON.parse(userStr);
    }
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, {
      email,
      password
    }).pipe(
      tap((response) => {
        if (response.token) {
          localStorage.setItem('token', response.token);
        }
        if (response.user) {
          this.currentUser = response.user;
          localStorage.setItem('user', JSON.stringify(response.user));
        }
      })
    );
  }

  register(userData: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, userData).pipe(
      tap((response) => {
        if (response.token) {
          localStorage.setItem('token', response.token);
        }
        if (response.user) {
          this.currentUser = response.user;
          localStorage.setItem('user', JSON.stringify(response.user));
        }
      })
    );
  }

  logout(): Observable<any> {
    return this.http.post(`${this.apiUrl}/logout`, {}, {
      headers: this.getAuthHeaders()
    }).pipe(
      tap(() => {
        this.clearToken();
        this.currentUser = null;
      })
    );
  }

  getMe(): Observable<any> {
    return this.http.get<{user?: any}>(`${this.apiUrl}/me`, {
      headers: this.getAuthHeaders()
    }).pipe(
      tap((response: any) => {
        if (response.user) {
          this.currentUser = response.user;
          localStorage.setItem('user', JSON.stringify(response.user));
        } else if (response && typeof response === 'object' && 'id' in response) {
          // If response is the user object directly
          this.currentUser = response;
          localStorage.setItem('user', JSON.stringify(response));
        }
      })
    );
  }

  getCurrentUser(): any {
    if (!this.currentUser && this.isAuthenticated()) {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        this.currentUser = JSON.parse(userStr);
      }
    }
    return this.currentUser;
  }

  getUserRole(): string | null {
    const user = this.getCurrentUser();
    return user?.role || null;
  }

  clearToken(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    this.currentUser = null;
  }

  getToken(): string | null {
    return localStorage.getItem('token');
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  getAuthHeaders(): HttpHeaders {
    const token = this.getToken();
    if (!token) {
      console.warn('No token found in localStorage');
    }
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });
    
    if (token) {
      return headers.set('Authorization', `Bearer ${token}`);
    }
    
    return headers;
  }

  updateProfile(profileData: { name?: string; email?: string; profile_image?: string }): Observable<any> {
    console.log('Updating profile, data size:', JSON.stringify(profileData).length / 1024, 'KB');
    
    return this.http.put(`${this.apiUrl}/profile`, profileData, {
      headers: this.getAuthHeaders()
    }).pipe(
      tap((response: any) => {
        if (response.user) {
          this.currentUser = response.user;
          localStorage.setItem('user', JSON.stringify(response.user));
        }
      }),
      catchError((error) => {
        console.error('Update profile HTTP error:', error);
        return throwError(() => error);
      })
    );
  }

  changePassword(currentPassword: string, newPassword: string, newPasswordConfirmation: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/change-password`, {
      current_password: currentPassword,
      new_password: newPassword,
      new_password_confirmation: newPasswordConfirmation
    }, {
      headers: this.getAuthHeaders()
    });
  }
}

