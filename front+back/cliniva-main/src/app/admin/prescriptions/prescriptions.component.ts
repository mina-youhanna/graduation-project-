import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PrescriptionsService, Prescription } from '../../services/prescriptions.service';
import { TranslationService } from '../../services/translation.service';
import { AdminService } from '../../services/admin.service';
import { AppointmentsService } from '../../services/appointments.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-prescriptions',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './prescriptions.component.html',
  styleUrl: './prescriptions.component.css'
})
export class PrescriptionsComponent implements OnInit {
  prescriptionForm: FormGroup;
  prescriptions: Prescription[] = [];
  patients: any[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  selectedPrescription: Prescription | null = null;
  showForm = false;
  selectedFile: File | null = null;
  userRole: string | null = null;
  todayAppointments: any[] = [];
  isLoadingAppointments = false;

  constructor(
    private fb: FormBuilder,
    private prescriptionsService: PrescriptionsService,
    private adminService: AdminService,
    public translationService: TranslationService,
    private appointmentsService: AppointmentsService,
    private authService: AuthService
  ) {
    this.prescriptionForm = this.fb.group({
      patient_id: ['', [Validators.required]],
      notes: [''],
      image: [null]
    });
  }

  ngOnInit() {
    // Check authentication first
    if (!this.authService.isAuthenticated()) {
      console.warn('User is not authenticated');
      return;
    }
    
    // Get user role
    this.userRole = this.authService.getUserRole();
    console.log('User role:', this.userRole);
    
    this.loadPrescriptions();
    
    // Only load patients if user is doctor (for creating prescriptions)
    if (this.userRole === 'doctor') {
      this.loadPatients();
      // Wait a bit to ensure token is available
      setTimeout(() => {
        this.loadTodayAppointments();
      }, 100);
    }
  }

  loadTodayAppointments() {
    // Only load if user is a doctor
    if (this.userRole !== 'doctor') {
      return;
    }
    
    this.isLoadingAppointments = true;
    this.appointmentsService.getDoctorTodayAppointments().subscribe({
      next: (response) => {
        this.isLoadingAppointments = false;
        const appointments = Array.isArray(response) ? response : [];
        // Map appointments to include patient info and time
        this.todayAppointments = appointments.map((apt: any) => ({
          id: apt.id,
          patientId: apt.patient_id,
          patientName: apt.patient?.name || 'N/A',
          patientEmail: apt.patient?.email || 'N/A',
          appointmentTime: apt.datetime ? apt.datetime.split('T')[1]?.substring(0, 5) : '',
          appointmentDate: apt.datetime ? apt.datetime.split('T')[0] : '',
          datetime: apt.datetime,
          status: apt.status || 'pending',
          reason: apt.reason || '',
          patient: apt.patient
        }));
      },
      error: (error) => {
        this.isLoadingAppointments = false;
        console.error('Error loading today appointments:', error);
        
        // Check if it's an authentication error
        if (error.status === 401) {
          console.warn('Authentication failed. Token may be missing or expired.');
          // Don't show error to user, just show empty state
          return;
        }
        
        // Check if it's an authorization error (403)
        if (error.status === 403) {
          console.warn('Access forbidden. User may not have doctor role.');
          // Don't show error to user, just show empty state
          return;
        }
        
        // For other errors, log but don't show to user
        if (error.status && error.status !== 401 && error.status !== 403) {
          console.warn('Failed to load today appointments:', error.error?.message || error.message);
        }
      }
    });
  }

  selectPatientFromAppointment(appointment: any) {
    if (appointment.patientId) {
      // Ensure the patient is in the patients list
      const patientExists = this.patients.find((p: any) => p.id === appointment.patientId);
      if (!patientExists && appointment.patient) {
        // Add patient to the list if not already there
        this.patients.push({
          id: appointment.patientId,
          name: appointment.patientName,
          email: appointment.patientEmail
        });
      }
      
      // Set the patient in the form
      this.prescriptionForm.patchValue({
        patient_id: appointment.patientId.toString()
      });
      
      // Mark the field as touched to show validation if needed
      this.prescriptionForm.get('patient_id')?.markAsTouched();
      
      // Show the form
      this.showForm = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  loadPrescriptions() {
    this.isLoading = true;
    this.prescriptionsService.getPrescriptions().subscribe({
      next: (response) => {
        this.isLoading = false;
        this.prescriptions = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = 'Failed to load prescriptions';
        console.error('Error loading prescriptions:', error);
      }
    });
  }

  loadPatients() {
    this.adminService.getUsers().subscribe({
      next: (response) => {
        this.patients = Array.isArray(response) 
          ? response.filter((user: any) => user.role === 'patient')
          : [];
      },
      error: (error) => {
        console.error('Error loading patients:', error);
      }
    });
  }

  onFileSelected(event: any): void {
    const target = event?.target as HTMLInputElement;
    const file = target?.files?.[0];
    if (file) {
      this.selectedFile = file;
      this.prescriptionForm.patchValue({ image: file });
    }
  }

  onSubmit() {
    // Check authentication before submitting
    if (!this.authService.isAuthenticated()) {
      this.errorMessage = 'You are not authenticated. Please log in again.';
      return;
    }

    if (this.prescriptionForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = {
        patient_id: parseInt(this.prescriptionForm.value.patient_id),
        notes: this.prescriptionForm.value.notes,
        image: this.selectedFile || undefined
      };

      if (this.selectedPrescription?.id) {
        // Update existing prescription
        this.prescriptionsService.updatePrescription(this.selectedPrescription.id, {
          status: this.prescriptionForm.value.status,
          notes: this.prescriptionForm.value.notes
        }).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = 'Prescription updated successfully';
            this.resetForm();
            this.loadPrescriptions();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || 'Failed to update prescription';
          }
        });
      } else {
        // Create new prescription
        this.prescriptionsService.createPrescription(formData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = 'Prescription created successfully';
            this.resetForm();
            this.loadPrescriptions();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || 'Failed to create prescription';
          }
        });
      }
    } else {
      this.markFormGroupTouched();
    }
  }

  editPrescription(prescription: Prescription) {
    this.selectedPrescription = prescription;
    this.prescriptionForm.patchValue({
      patient_id: prescription.patient_id,
      notes: prescription.notes || ''
    });
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deletePrescription(id: number) {
    if (confirm('Are you sure you want to delete this prescription?')) {
      this.prescriptionsService.deletePrescription(id).subscribe({
        next: () => {
          this.successMessage = 'Prescription deleted successfully';
          this.loadPrescriptions();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = 'Failed to delete prescription';
        }
      });
    }
  }

  resetForm() {
    this.prescriptionForm.reset({
      patient_id: '',
      notes: '',
      image: null
    });
    this.selectedPrescription = null;
    this.showForm = false;
    this.selectedFile = null;
    // Reset form validation state
    this.prescriptionForm.get('patient_id')?.markAsUntouched();
    this.prescriptionForm.get('patient_id')?.markAsPristine();
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  getStatusClass(status: string | undefined): string {
    const statusMap: { [key: string]: string } = {
      'new': 'status-pending',
      'in_progress': 'status-confirmed',
      'completed': 'status-completed'
    };
    return statusMap[status || 'new'] || 'status-pending';
  }

  getStatusText(status: string | undefined): string {
    const statusMap: { [key: string]: string } = {
      'new': this.translate('prescriptions.statusNew'),
      'in_progress': this.translate('prescriptions.statusInProgress'),
      'completed': this.translate('prescriptions.statusCompleted')
    };
    return statusMap[status || 'new'] || status || this.translate('prescriptions.statusNew');
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  private markFormGroupTouched() {
    Object.keys(this.prescriptionForm.controls).forEach(key => {
      const control = this.prescriptionForm.get(key);
      control?.markAsTouched();
    });
  }
}

