import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DrugReservationsService, DrugReservation } from '../../services/drug-reservations.service';
import { DrugsService } from '../../services/drugs.service';
import { TranslationService } from '../../services/translation.service';
import { PrescriptionsService } from '../../services/prescriptions.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-drug-reservations',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './drug-reservations.component.html',
  styleUrl: './drug-reservations.component.css'
})
export class DrugReservationsComponent implements OnInit {
  reservationForm: FormGroup;
  reservations: DrugReservation[] = [];
  drugs: any[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  showForm = false;
  viewMode: 'my' | 'pending' = 'my';
  selectedReservation: DrugReservation | null = null;
  patientPrescriptions: any[] = [];
  isLoadingPrescriptions = false;

  constructor(
    private fb: FormBuilder,
    private drugReservationsService: DrugReservationsService,
    private drugsService: DrugsService,
    public translationService: TranslationService,
    private prescriptionsService: PrescriptionsService,
    private authService: AuthService
  ) {
    this.reservationForm = this.fb.group({
      drug_id: ['', [Validators.required]],
      quantity: ['', [Validators.required, Validators.min(1)]],
      notes: ['']
    });
  }

  ngOnInit() {
    this.loadReservations();
    this.loadDrugs();
  }

  loadReservations() {
    this.isLoading = true;
    if (this.viewMode === 'my') {
      this.drugReservationsService.getMyReservations().subscribe({
        next: (response) => {
          this.isLoading = false;
          this.reservations = Array.isArray(response) ? response : [];
        },
        error: (error) => {
          this.isLoading = false;
          this.errorMessage = 'Failed to load reservations';
          console.error('Error loading reservations:', error);
        }
      });
    } else {
      this.drugReservationsService.getPendingReservations().subscribe({
        next: (response) => {
          this.isLoading = false;
          this.reservations = Array.isArray(response) ? response : [];
        },
        error: (error) => {
          this.isLoading = false;
          this.errorMessage = 'Failed to load pending reservations';
          console.error('Error loading pending reservations:', error);
        }
      });
    }
  }

  loadDrugs() {
    this.drugsService.getDrugs().subscribe({
      next: (response) => {
        this.drugs = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        console.error('Error loading drugs:', error);
      }
    });
  }

  switchView(mode: 'my' | 'pending') {
    this.viewMode = mode;
    this.loadReservations();
  }

  onSubmit() {
    if (this.reservationForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = {
        drug_id: parseInt(this.reservationForm.value.drug_id),
        quantity: parseInt(this.reservationForm.value.quantity),
        notes: this.reservationForm.value.notes
      };

      this.drugReservationsService.createReservation(formData).subscribe({
        next: (response) => {
          this.isSubmitting = false;
          // Check if order was fulfilled immediately (drug was in stock)
          if (response.fulfilled) {
            this.successMessage = response.message || this.translate('drugReservations.orderFulfilled');
          } else {
            this.successMessage = response.message || this.translate('drugReservations.createSuccess');
          }
          this.resetForm();
          this.loadReservations();
          setTimeout(() => this.successMessage = '', 5000);
        },
        error: (error) => {
          this.isSubmitting = false;
          this.errorMessage = error.error?.message || this.translate('drugReservations.createFailed');
        }
      });
    } else {
      this.markFormGroupTouched();
    }
  }

  cancelReservation(id: number) {
    if (confirm(this.translate('drugReservations.cancelConfirm'))) {
      this.drugReservationsService.cancelReservation(id).subscribe({
        next: () => {
          this.successMessage = this.translate('drugReservations.cancelSuccess');
          this.loadReservations();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('drugReservations.cancelFailed');
        }
      });
    }
  }

  resetForm() {
    this.reservationForm.reset();
    this.showForm = false;
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  getStatusClass(status: string | undefined): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'status-pending',
      'pending_approval': 'status-pending-approval',
      'fulfilled': 'status-completed',
      'cancelled': 'status-cancelled'
    };
    return statusMap[status || 'pending'] || 'status-pending';
  }

  getStatusText(status: string | undefined): string {
    const statusMap: { [key: string]: string } = {
      'pending': this.translate('drugReservations.statusPending'),
      'pending_approval': this.translate('drugReservations.statusPendingApproval'),
      'fulfilled': this.translate('drugReservations.statusFulfilled'),
      'cancelled': this.translate('drugReservations.statusCancelled')
    };
    return statusMap[status || 'pending'] || status || this.translate('drugReservations.statusPending');
  }

  approveReservation(id: number) {
    if (confirm(this.translate('drugReservations.approveConfirm'))) {
      this.drugReservationsService.approveReservation(id).subscribe({
        next: () => {
          this.successMessage = this.translate('drugReservations.approveSuccess');
          this.loadReservations();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('drugReservations.approveFailed');
        }
      });
    }
  }

  rejectReservation(id: number) {
    if (confirm(this.translate('drugReservations.rejectConfirm'))) {
      this.drugReservationsService.rejectReservation(id).subscribe({
        next: () => {
          this.successMessage = this.translate('drugReservations.rejectSuccess');
          this.loadReservations();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('drugReservations.rejectFailed');
        }
      });
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  /** زر "حجز جديد" يظهر للمرضى والادمن فقط - لا يظهر للأطباء والصيادلة */
  get canShowNewReservationButton(): boolean {
    const role = this.authService.getUserRole();
    return role === 'patient' || role === 'admin';
  }

  viewPatientPrescriptions(reservation: DrugReservation) {
    if (!reservation.patient?.id && !reservation.patient_id) {
      return;
    }
    
    const patientId = reservation.patient?.id || reservation.patient_id;
    this.selectedReservation = reservation;
    this.isLoadingPrescriptions = true;
    this.patientPrescriptions = [];

    this.prescriptionsService.getPatientPrescriptions(patientId).subscribe({
      next: (response) => {
        this.isLoadingPrescriptions = false;
        this.patientPrescriptions = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        this.isLoadingPrescriptions = false;
        console.error('Error loading patient prescriptions:', error);
      }
    });
  }

  closePrescriptions() {
    this.selectedReservation = null;
    this.patientPrescriptions = [];
  }

  private markFormGroupTouched() {
    Object.keys(this.reservationForm.controls).forEach(key => {
      const control = this.reservationForm.get(key);
      control?.markAsTouched();
    });
  }
}

