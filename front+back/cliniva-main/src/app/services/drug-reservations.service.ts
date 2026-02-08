import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface DrugReservation {
  id?: number;
  patient_id?: number;
  drug_id: number;
  quantity: number;
  status?: 'pending' | 'pending_approval' | 'fulfilled' | 'cancelled';
  priority?: number;
  notes?: string;
  created_at?: string;
  drug?: any;
  patient?: any;
}

@Injectable({
  providedIn: 'root'
})
export class DrugReservationsService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getMyReservations(): Observable<any> {
    return this.http.get(`${this.apiUrl}/drug-reservations/my`, {
      headers: this.getHeaders()
    });
  }

  getPendingReservations(drugId?: number): Observable<any> {
    let url = `${this.apiUrl}/drug-reservations/pending`;
    if (drugId) {
      url += `?drug_id=${drugId}`;
    }
    return this.http.get(url, {
      headers: this.getHeaders()
    });
  }

  createReservation(reservation: { drug_id: number; quantity: number; notes?: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/drug-reservations`, reservation, {
      headers: this.getHeaders()
    });
  }

  cancelReservation(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/drug-reservations/${id}`, {
      headers: this.getHeaders()
    });
  }

  approveReservation(id: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/drug-reservations/${id}/approve`, {}, {
      headers: this.getHeaders()
    });
  }

  rejectReservation(id: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/drug-reservations/${id}/reject`, {}, {
      headers: this.getHeaders()
    });
  }
}

