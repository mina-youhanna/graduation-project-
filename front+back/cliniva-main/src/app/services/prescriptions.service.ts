import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface Prescription {
  id?: number;
  patient_id: number;
  doctor_id?: number;
  image_path?: string;
  notes?: string;
  status?: 'new' | 'in_progress' | 'completed';
  created_at?: string;
  patient?: any;
  doctor?: any;
  items?: any[];
}

@Injectable({
  providedIn: 'root'
})
export class PrescriptionsService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  getPrescriptions(): Observable<any> {
    return this.http.get(`${this.apiUrl}/prescriptions`, {
      headers: this.getHeaders()
    });
  }

  getPrescriptionById(id: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/prescriptions/${id}`, {
      headers: this.getHeaders()
    });
  }

  createPrescription(prescription: { patient_id: number; notes?: string; image?: File }): Observable<any> {
    const formData = new FormData();
    formData.append('patient_id', prescription.patient_id.toString());
    if (prescription.notes) {
      formData.append('notes', prescription.notes);
    }
    if (prescription.image) {
      formData.append('image', prescription.image);
    }

    // Get token and create headers
    const token = this.authService.getToken();
    
    if (!token) {
      console.error('No authentication token found');
      throw new Error('Authentication token is missing. Please log in again.');
    }
    
    // For FormData, we need to set headers differently (don't set Content-Type, let browser set it)
    // HttpHeaders is immutable, so we need to chain the set() calls
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);

    return this.http.post(`${this.apiUrl}/prescriptions`, formData, {
      headers: headers
    });
  }

  updatePrescription(id: number, prescription: { status?: string; notes?: string }): Observable<any> {
    return this.http.put(`${this.apiUrl}/prescriptions/${id}`, prescription, {
      headers: this.getHeaders()
    });
  }

  deletePrescription(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/prescriptions/${id}`, {
      headers: this.getHeaders()
    });
  }

  addItemsToPrescription(prescriptionId: number, items: Array<{ drug_id: number; quantity: number; expected_date?: string }>): Observable<any> {
    return this.http.post(`${this.apiUrl}/prescriptions/${prescriptionId}/items`, { items }, {
      headers: this.getHeaders()
    });
  }

  getPatientPrescriptions(patientId: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/prescriptions/patient/${patientId}`, {
      headers: this.getHeaders()
    });
  }
}

