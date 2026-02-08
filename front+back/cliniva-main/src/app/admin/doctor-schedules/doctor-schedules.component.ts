import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DoctorSchedulesService, DoctorSchedule } from '../../services/doctor-schedules.service';
import { AdminService } from '../../services/admin.service';
import { TranslationService } from '../../services/translation.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-doctor-schedules',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePipe],
  templateUrl: './doctor-schedules.component.html',
  styleUrl: './doctor-schedules.component.css'
})
export class DoctorSchedulesComponent implements OnInit {
  scheduleForm: FormGroup;
  schedules: any[] = [];
  doctors: any[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  selectedSchedule: any = null;
  showForm = false;
  userRole: string | null = null;
  currentUserId: number | null = null;

  constructor(
    private fb: FormBuilder,
    private doctorSchedulesService: DoctorSchedulesService,
    private adminService: AdminService,
    public translationService: TranslationService,
    private authService: AuthService
  ) {
    this.userRole = this.authService.getUserRole();
    const currentUser = this.authService.getCurrentUser();
    this.currentUserId = currentUser?.id || null;
    
    // For doctors, doctor_id is automatically set to their own ID
    const doctorIdValidators = this.userRole === 'doctor' ? [] : [Validators.required];
    
    this.scheduleForm = this.fb.group({
      doctor_id: [this.userRole === 'doctor' ? this.currentUserId : '', doctorIdValidators],
      date: ['', [Validators.required]],
      max_appointments: ['', [Validators.required, Validators.min(1), Validators.max(100)]],
      start_time: ['08:00'],
      end_time: ['17:00'],
      appointment_duration: [30, [Validators.min(15), Validators.max(120)]],
      is_available: [true]
    });
    
    // If doctor, disable doctor_id field
    if (this.userRole === 'doctor' && this.currentUserId) {
      this.scheduleForm.get('doctor_id')?.disable();
    }
  }

  ngOnInit() {
    this.loadSchedules();
    // Only load doctors if admin
    if (this.userRole === 'admin') {
      this.loadDoctors();
    }
  }

  loadSchedules() {
    this.isLoading = true;
    // For doctors, only load their own schedules
    const doctorId = this.userRole === 'doctor' ? this.currentUserId : undefined;
    this.doctorSchedulesService.getSchedules(doctorId || undefined).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.schedules = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = this.translate('schedules.loadFailed');
        console.error('Error loading schedules:', error);
      }
    });
  }

  loadDoctors() {
    this.adminService.getUsers().subscribe({
      next: (response) => {
        this.doctors = Array.isArray(response) 
          ? response.filter((user: any) => user.role === 'doctor')
          : [];
      },
      error: (error) => {
        console.error('Error loading doctors:', error);
      }
    });
  }

  onSubmit() {
    if (this.scheduleForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      // Get form value, including disabled fields
      const formValue = this.scheduleForm.getRawValue();
      
      const formData: any = {};
      
      // If editing, only send changed fields
      if (this.selectedSchedule) {
        // Compare with original values and only include changed fields
        const original = this.selectedSchedule;
        
        // Check max_appointments
        const newMaxAppointments = formValue.max_appointments !== null && formValue.max_appointments !== undefined && formValue.max_appointments !== '' 
          ? parseInt(formValue.max_appointments) 
          : null;
        if (newMaxAppointments !== null && newMaxAppointments !== original.max_appointments) {
          formData.max_appointments = newMaxAppointments;
        }
        
        // Check appointment_duration
        const newDuration = formValue.appointment_duration !== null && formValue.appointment_duration !== undefined && formValue.appointment_duration !== ''
          ? parseInt(formValue.appointment_duration)
          : null;
        if (newDuration !== null && newDuration !== (original.appointment_duration || 30)) {
          formData.appointment_duration = newDuration;
        }
        
        // Check doctor_id (for admin only)
        if (this.userRole === 'admin' && formValue.doctor_id) {
          const newDoctorId = parseInt(formValue.doctor_id);
          if (newDoctorId !== original.doctor_id) {
            formData.doctor_id = newDoctorId;
          }
        }
        
        // Check date
        if (formValue.date && formValue.date !== original.date) {
          formData.date = formValue.date;
        }
        
        // Check start_time - ensure format is H:i (e.g., 08:00)
        const originalStartTime = original.start_time ? original.start_time.substring(0, 5) : '08:00';
        if (formValue.start_time) {
          // Normalize time format to H:i (remove seconds if present)
          const normalizedStartTime = formValue.start_time.length > 5 
            ? formValue.start_time.substring(0, 5) 
            : formValue.start_time;
          if (normalizedStartTime !== originalStartTime) {
            formData.start_time = normalizedStartTime;
          }
        }
        
        // Check end_time - ensure format is H:i (e.g., 17:00)
        const originalEndTime = original.end_time ? original.end_time.substring(0, 5) : '17:00';
        if (formValue.end_time) {
          // Normalize time format to H:i (remove seconds if present)
          const normalizedEndTime = formValue.end_time.length > 5 
            ? formValue.end_time.substring(0, 5) 
            : formValue.end_time;
          if (normalizedEndTime !== originalEndTime) {
            formData.end_time = normalizedEndTime;
          }
        }
        
        // Check is_available
        const newIsAvailable = formValue.is_available === true || formValue.is_available === 'true' || formValue.is_available === 1;
        const originalIsAvailable = original.is_available !== false;
        if (newIsAvailable !== originalIsAvailable) {
          formData.is_available = newIsAvailable;
        }
      } else {
        // For new schedule, include all required fields
        if (formValue.max_appointments !== null && formValue.max_appointments !== undefined && formValue.max_appointments !== '') {
          formData.max_appointments = parseInt(formValue.max_appointments);
        }
        if (formValue.appointment_duration !== null && formValue.appointment_duration !== undefined && formValue.appointment_duration !== '') {
          formData.appointment_duration = parseInt(formValue.appointment_duration);
        }
        if (formValue.doctor_id && this.userRole === 'admin') {
          formData.doctor_id = parseInt(formValue.doctor_id);
        }
        if (formValue.date) {
          formData.date = formValue.date;
        }
        if (formValue.start_time) {
          // Normalize time format to H:i (remove seconds if present)
          formData.start_time = formValue.start_time.length > 5 
            ? formValue.start_time.substring(0, 5) 
            : formValue.start_time;
        }
        if (formValue.end_time) {
          // Normalize time format to H:i (remove seconds if present)
          formData.end_time = formValue.end_time.length > 5 
            ? formValue.end_time.substring(0, 5) 
            : formValue.end_time;
        }
        if (formValue.is_available !== undefined && formValue.is_available !== null) {
          formData.is_available = formValue.is_available === true || formValue.is_available === 'true' || formValue.is_available === 1;
        }
      }
      
      console.log('Form data to send (only changed fields):', formData);

      // Use update if editing, create if new
      const operation = this.selectedSchedule
        ? this.doctorSchedulesService.updateSchedule(this.selectedSchedule.id, formData)
        : this.doctorSchedulesService.createSchedule(formData);

      operation.subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.successMessage = this.selectedSchedule 
            ? this.translate('schedules.updateSuccess')
            : this.translate('schedules.createSuccess');
          this.resetForm();
          this.loadSchedules();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.isSubmitting = false;
          console.error('Schedule operation error:', error);
          if (error.error?.errors) {
            // Validation errors
            const errors = error.error.errors;
            const errorMessages = Object.keys(errors).map(key => {
              return `${key}: ${errors[key].join(', ')}`;
            });
            this.errorMessage = errorMessages.join('; ') || error.error?.message || this.translate('schedules.createFailed');
          } else {
            this.errorMessage = error.error?.message || this.translate('schedules.createFailed');
          }
        }
      });
    } else {
      this.markFormGroupTouched();
    }
  }

  editSchedule(schedule: any) {
    this.selectedSchedule = schedule;
    this.scheduleForm.patchValue({
      doctor_id: schedule.doctor_id,
      date: schedule.date,
      max_appointments: schedule.max_appointments,
      start_time: schedule.start_time || '09:00',
      end_time: schedule.end_time || '17:00',
      appointment_duration: schedule.appointment_duration || 30,
      is_available: schedule.is_available !== false
    });
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteSchedule(id: number) {
    if (confirm(this.translate('schedules.deleteConfirm'))) {
      this.doctorSchedulesService.deleteSchedule(id).subscribe({
        next: () => {
          this.successMessage = this.translate('schedules.deleteSuccess');
          this.loadSchedules();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('schedules.deleteFailed');
        }
      });
    }
  }

  resetForm() {
    const resetValue: any = {
      start_time: '08:00',
      end_time: '17:00',
      appointment_duration: 30,
      is_available: true
    };
    
    // For doctors, keep doctor_id set
    if (this.userRole === 'doctor' && this.currentUserId) {
      resetValue.doctor_id = this.currentUserId;
    }
    
    this.scheduleForm.reset(resetValue);
    
    // Re-disable doctor_id if doctor
    if (this.userRole === 'doctor' && this.currentUserId) {
      this.scheduleForm.get('doctor_id')?.disable();
    }
    
    this.selectedSchedule = null;
    this.showForm = false;
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  getTodayDate(): string {
    const today = new Date();
    return today.toISOString().split('T')[0];
  }

  getCurrentUserName(): string {
    const user = this.authService.getCurrentUser();
    return user?.name || '';
  }

  private markFormGroupTouched() {
    Object.keys(this.scheduleForm.controls).forEach(key => {
      const control = this.scheduleForm.get(key);
      control?.markAsTouched();
    });
  }
}

