import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DoctorsService, Doctor } from '../../services/doctors.service';
import { TranslationService } from '../../services/translation.service';

@Component({
  selector: 'app-doctors',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './doctors.component.html',
  styleUrl: './doctors.component.css'
})
export class DoctorsComponent implements OnInit {
  doctorForm: FormGroup;
  doctors: Doctor[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  selectedDoctor: Doctor | null = null;
  showForm = false;

  constructor(
    private fb: FormBuilder,
    private doctorsService: DoctorsService,
    public translationService: TranslationService
  ) {
    this.doctorForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, Validators.pattern(/^[0-9]{10,11}$/)]],
      specialization: ['', [Validators.required]],
      department: ['', [Validators.required]],
      experience: ['', [Validators.required, Validators.min(0)]],
      qualification: ['', [Validators.required]],
      bio: [''],
      status: ['active', Validators.required]
    });
  }

  ngOnInit() {
    this.loadDoctors();
  }

  loadDoctors() {
    this.isLoading = true;
    this.doctorsService.getDoctors().subscribe({
      next: (response) => {
        this.isLoading = false;
        this.doctors = response.data || response || [];
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = this.translate('doctors.loadFailed');
        console.error('Error loading doctors:', error);
      }
    });
  }

  onSubmit() {
    if (this.doctorForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = this.doctorForm.value;

      if (this.selectedDoctor?.id) {
        // Update existing doctor
        this.doctorsService.updateDoctor(this.selectedDoctor.id, formData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = this.translate('doctors.updateSuccess');
            this.resetForm();
            this.loadDoctors();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || this.translate('doctors.updateFailed');
          }
        });
      } else {
        // Create new doctor
        this.doctorsService.createDoctor(formData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = this.translate('doctors.createSuccess');
            this.resetForm();
            this.loadDoctors();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || this.translate('doctors.createFailed');
          }
        });
      }
    } else {
      this.markFormGroupTouched();
    }
  }

  editDoctor(doctor: Doctor) {
    this.selectedDoctor = doctor;
    this.doctorForm.patchValue({
      name: doctor.name,
      email: doctor.email,
      phone: doctor.phone,
      specialization: doctor.specialization,
      department: doctor.department,
      experience: doctor.experience,
      qualification: doctor.qualification,
      bio: doctor.bio || '',
      status: doctor.status || 'active'
    });
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteDoctor(id: number | string | undefined) {
    if (!id) return;
    const doctorId = typeof id === 'string' ? parseInt(id) : id;
    if (confirm(this.translate('doctors.deleteConfirm'))) {
      this.doctorsService.deleteDoctor(doctorId).subscribe({
        next: () => {
          this.successMessage = this.translate('doctors.deleteSuccess');
          this.loadDoctors();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = this.translate('doctors.deleteFailed');
        }
      });
    }
  }

  resetForm() {
    this.doctorForm.reset({
      status: 'active'
    });
    this.selectedDoctor = null;
    this.showForm = false;
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  getStatusClass(status: string): string {
    return status === 'active' ? 'status-active' : 'status-inactive';
  }

  getStatusText(status: string): string {
    return status === 'active' ? this.translate('doctors.statusActive') : this.translate('doctors.statusInactive');
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  private markFormGroupTouched() {
    Object.keys(this.doctorForm.controls).forEach(key => {
      const control = this.doctorForm.get(key);
      control?.markAsTouched();
    });
  }
}

