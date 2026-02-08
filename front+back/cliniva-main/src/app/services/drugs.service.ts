import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface Drug {
  id?: number;
  name: string;
  stock: number;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DrugsService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getDrugs(): Observable<any> {
    return this.http.get(`${this.apiUrl}/drugs`, {
      headers: this.getHeaders()
    });
  }

  getDrugById(id: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/drugs/${id}`, {
      headers: this.getHeaders()
    });
  }

  createDrug(drug: Drug): Observable<any> {
    return this.http.post(`${this.apiUrl}/drugs`, drug, {
      headers: this.getHeaders()
    });
  }

  updateDrug(id: number, drug: Partial<Drug> & { add_stock?: number }): Observable<any> {
    return this.http.put(`${this.apiUrl}/drugs/${id}`, drug, {
      headers: this.getHeaders()
    });
  }

  deleteDrug(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/drugs/${id}`, {
      headers: this.getHeaders()
    });
  }
}

