import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, FormsModule } from '@angular/forms';
import { AppointmentsService } from '../../services/appointments.service';
import { DoctorsService } from '../../services/doctors.service';
import { TranslationService } from '../../services/translation.service';
import { AuthService } from '../../services/auth.service';
import { DoctorSchedulesService } from '../../services/doctor-schedules.service';

@Component({
  selector: 'app-appointments',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, DatePipe],
  templateUrl: './appointments.component.html',
  styleUrl: './appointments.component.css'
})
export class AppointmentsComponent implements OnInit {
  appointmentForm: FormGroup;
  appointments: any[] = [];
  doctors: any[] = [];
  isLoading = false;
  isLoadingDoctors = false;
  isSubmitting = false;
  isCompleting = false;
  errorMessage = '';
  successMessage = '';
  selectedAppointment: any = null;
  showForm = false;
  userRole: string | null = null;
  
  // New properties for slot-based booking
  selectedDoctorId: number | null = null;
  selectedDate: string = '';
  availableTimeSlots: any[] = [];
  isLoadingSlots = false;
  selectedSlot: any = null;
  

  constructor(
    private fb: FormBuilder,
    private appointmentsService: AppointmentsService,
    private doctorsService: DoctorsService,
    private authService: AuthService,
    public translationService: TranslationService,
    private doctorSchedulesService: DoctorSchedulesService
  ) {
    // Initialize form with all fields optional first
    this.appointmentForm = this.fb.group({
      patientName: ['', []],
      patientPhone: ['', []],
      patientEmail: ['', []],
      doctorName: ['', []],
      doctorId: ['', [Validators.required]], // Always required
      department: ['', []],
      appointmentDate: ['', []], // Will be set to required for patients
      appointmentTime: ['', []],
      reason: ['', []],
      status: ['pending', []] // Not required for new appointments
    });
  }

  ngOnInit() {
    this.userRole = this.authService.getUserRole();
    
    // Load data based on user role
    if (this.userRole === 'admin') {
      this.loadDoctors();
      this.loadAppointments(); // Load all appointments for admin
    } else if (this.userRole === 'doctor') {
      this.loadAppointments();
      this.loadDoctors();
    } else if (this.userRole === 'patient') {
      this.loadAppointments();
      this.loadDoctors();
    }
    
    // Update form validators based on user role
    this.updateFormValidators();
  }

  updateFormValidators() {
    if (this.userRole === 'patient') {
      // For patients, only doctorId is required (appointmentDate is optional - can be auto-scheduled)
      this.appointmentForm.get('patientName')?.clearValidators();
      this.appointmentForm.get('patientPhone')?.clearValidators();
      this.appointmentForm.get('patientEmail')?.clearValidators();
      this.appointmentForm.get('department')?.clearValidators();
      this.appointmentForm.get('appointmentDate')?.clearValidators();
      this.appointmentForm.get('appointmentTime')?.clearValidators();
      this.appointmentForm.get('reason')?.clearValidators();
      
      // Update all fields
      this.appointmentForm.get('patientName')?.updateValueAndValidity();
      this.appointmentForm.get('patientPhone')?.updateValueAndValidity();
      this.appointmentForm.get('patientEmail')?.updateValueAndValidity();
      this.appointmentForm.get('department')?.updateValueAndValidity();
      this.appointmentForm.get('appointmentDate')?.updateValueAndValidity();
      this.appointmentForm.get('appointmentTime')?.updateValueAndValidity();
      this.appointmentForm.get('reason')?.updateValueAndValidity();
    } else if (this.userRole === 'admin') {
      // For admin, set required validators
      this.appointmentForm.get('patientName')?.setValidators([Validators.required, Validators.minLength(3)]);
      this.appointmentForm.get('patientPhone')?.setValidators([Validators.required, Validators.pattern(/^[0-9]{10,11}$/)]);
      this.appointmentForm.get('patientEmail')?.setValidators([Validators.required, Validators.email]);
      this.appointmentForm.get('department')?.setValidators([Validators.required]);
      this.appointmentForm.get('appointmentDate')?.setValidators([Validators.required]);
      this.appointmentForm.get('appointmentTime')?.setValidators([Validators.required]);
      this.appointmentForm.get('reason')?.setValidators([Validators.required]);
      
      // Update all fields
      this.appointmentForm.get('patientName')?.updateValueAndValidity();
      this.appointmentForm.get('patientPhone')?.updateValueAndValidity();
      this.appointmentForm.get('patientEmail')?.updateValueAndValidity();
      this.appointmentForm.get('department')?.updateValueAndValidity();
      this.appointmentForm.get('appointmentDate')?.updateValueAndValidity();
      this.appointmentForm.get('appointmentTime')?.updateValueAndValidity();
      this.appointmentForm.get('reason')?.updateValueAndValidity();
    }
  }

  loadDoctors() {
    this.isLoadingDoctors = true;
    this.doctorsService.getDoctors().subscribe({
      next: (doctors) => {
        this.isLoadingDoctors = false;
        this.doctors = Array.isArray(doctors) ? doctors : [];
      },
      error: (error) => {
        this.isLoadingDoctors = false;
        console.error('Error loading doctors:', error);
      }
    });
  }

  onDoctorSelect(doctorId: string | number) {
    const id = typeof doctorId === 'string' ? parseInt(doctorId) : doctorId;
    const selectedDoctor = this.doctors.find(d => d.id === id);
    if (selectedDoctor) {
      this.selectedDoctorId = id;
      this.appointmentForm.patchValue({
        doctorId: selectedDoctor.id.toString(), // Store as string to match form control
        doctorName: selectedDoctor.name
      });
      console.log('Doctor selected:', selectedDoctor);
      // Mark as touched and update validity
      this.appointmentForm.get('doctorId')?.markAsTouched();
      this.appointmentForm.get('doctorId')?.updateValueAndValidity();
      
      // Reset date and slots when doctor changes
      this.selectedDate = '';
      this.availableTimeSlots = [];
      this.selectedSlot = null;
    } else {
      console.warn('Doctor not found with id:', id);
    }
  }

  onDateSelect(date: string) {
    this.selectedDate = date;
    this.selectedSlot = null;
    this.availableTimeSlots = [];
    
    if (this.selectedDoctorId && date) {
      this.loadTimeSlots(this.selectedDoctorId, date);
    }
  }

  loadTimeSlots(doctorId: number, date: string) {
    this.isLoadingSlots = true;
    this.doctorSchedulesService.getAvailableSlots(doctorId, date).subscribe({
      next: (response) => {
        this.isLoadingSlots = false;
        this.availableTimeSlots = response.time_slots || [];
        console.log('Available time slots:', this.availableTimeSlots);
      },
      error: (error) => {
        this.isLoadingSlots = false;
        console.error('Error loading time slots:', error);
        this.availableTimeSlots = [];
        if (error.error?.message) {
          this.errorMessage = error.error.message;
        }
      }
    });
  }

  selectSlot(slot: any) {
    if (slot.is_available) {
      this.selectedSlot = slot;
      // Update form with selected datetime
      const [datePart, timePart] = slot.datetime.split(' ');
      this.appointmentForm.patchValue({
        appointmentDate: datePart,
        appointmentTime: timePart.substring(0, 5)
      });
    }
  }

  loadAppointments() {
    this.isLoading = true;
    
    // Load appointments based on user role
    let appointmentsObservable;
    if (this.userRole === 'doctor') {
      appointmentsObservable = this.appointmentsService.getDoctorAppointments();
    } else if (this.userRole === 'admin') {
      appointmentsObservable = this.appointmentsService.getAllAppointments();
    } else {
      appointmentsObservable = this.appointmentsService.getAppointments();
    }
    
    appointmentsObservable.subscribe({
      next: (response) => {
        this.isLoading = false;
        const appointments = response.data || response || [];
        // Map backend format to frontend format
        this.appointments = appointments.map((apt: any) => ({
          id: apt.id,
          patientName: apt.patient?.name || 'N/A',
          patientPhone: apt.patient?.phone || 'N/A',
          patientEmail: apt.patient?.email || 'N/A',
          doctorName: apt.doctor?.name || 'N/A',
          doctorId: apt.doctor_id,
          department: apt.doctor?.specialization || 'N/A',
          appointmentDate: apt.datetime ? apt.datetime.split('T')[0] : '',
          appointmentTime: apt.datetime ? apt.datetime.split('T')[1]?.substring(0, 5) : '',
          datetime: apt.datetime,
          reason: apt.reason || '',
          status: apt.status || 'pending',
          patient: apt.patient,
          doctor: apt.doctor
        }));
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = this.translate('appointments.loadFailed');
        console.error('Error loading appointments:', error);
      }
    });
  }

  onSubmit(event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    
    console.log('Form submitted. Valid:', this.appointmentForm.valid);
    console.log('Form errors:', this.getFormErrors());
    console.log('Form values:', this.appointmentForm.value);
    console.log('DoctorId value:', this.appointmentForm.get('doctorId')?.value);
    console.log('DoctorId errors:', this.appointmentForm.get('doctorId')?.errors);
    
    // For patients or doctors rescheduling, check selectedSlot
    if (this.userRole === 'patient' || (this.userRole === 'doctor' && this.selectedAppointment)) {
      // For patients: check doctorId
      if (this.userRole === 'patient') {
        const doctorId = this.appointmentForm.get('doctorId')?.value;
        if (!doctorId || doctorId === '' || doctorId === null) {
          this.errorMessage = this.translate('appointments.doctorRequired');
          this.appointmentForm.get('doctorId')?.markAsTouched();
          return;
        }
      }
      
      // For rescheduling: check selectedSlot
      if (this.selectedAppointment && !this.selectedSlot) {
        this.errorMessage = this.translate('appointments.selectTimeSlot');
        return;
      }
      
      // If doctorId is valid (for patients) or slot is selected (for rescheduling), proceed
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = this.appointmentForm.value;
      
      // For rescheduling (doctor)
      if (this.selectedAppointment && this.userRole === 'doctor') {
        const updateData: any = {};
        
        if (this.selectedSlot && this.selectedSlot.datetime) {
          updateData.datetime = this.selectedSlot.datetime;
          updateData.status = 'rescheduled';
        } else {
          this.errorMessage = this.translate('appointments.selectTimeSlot');
          this.isSubmitting = false;
          return;
        }
        
        if (formData.reason !== undefined) {
          updateData.reason = formData.reason;
        }
        
        console.log('Rescheduling appointment with data:', updateData);
        
        this.appointmentsService.updateAppointment(this.selectedAppointment.id, updateData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = this.translate('appointments.rescheduleSuccess');
            this.resetForm();
            this.loadAppointments();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            console.error('Reschedule appointment error:', error);
            this.errorMessage = error.error?.message || this.translate('appointments.rescheduleFailed');
          }
        });
        return;
      }
      
      // For patients: create new appointment
      const doctorIdValue = formData.doctorId || formData.doctor_id;
      const parsedDoctorId = doctorIdValue ? parseInt(doctorIdValue.toString()) : null;
      
      if (!parsedDoctorId || isNaN(parsedDoctorId)) {
        this.errorMessage = this.translate('appointments.doctorRequired');
        this.isSubmitting = false;
        this.appointmentForm.get('doctorId')?.markAsTouched();
        return;
      }

      const backendData: any = {
        doctor_id: parsedDoctorId
      };
      
      // Use selected slot datetime if available, otherwise use form values
      if (this.selectedSlot && this.selectedSlot.datetime) {
        backendData.datetime = this.selectedSlot.datetime;
      } else if (formData.appointmentDate && formData.appointmentTime) {
        backendData.datetime = `${formData.appointmentDate} ${formData.appointmentTime}:00`;
      } else if (formData.appointmentDate) {
        backendData.preferred_date = formData.appointmentDate;
      }
      // If no date provided, backend will auto-schedule

      console.log('Creating appointment with data:', backendData);

      this.appointmentsService.createAppointment(backendData).subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.successMessage = response.message || this.translate('appointments.createSuccess');
          if (response.auto_scheduled) {
            this.successMessage += ' ' + (this.translationService.getCurrentLanguage() === 'ar' 
              ? 'تم جدولة الموعد تلقائياً.' 
              : 'Appointment was auto-scheduled.');
          }
          this.resetForm();
          this.loadAppointments();
          setTimeout(() => this.successMessage = '', 5000);
        },
        error: (error) => {
          this.isSubmitting = false;
          console.error('Create appointment error:', error);
          console.error('Error status:', error.status);
          console.error('Error body:', error.error);
          this.errorMessage = error.error?.message || error.message || this.translate('appointments.createFailed');
        }
      });
      return;
    }
    
    if (this.appointmentForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = this.appointmentForm.value;

      if (this.selectedAppointment) {
        // Update existing appointment (Reschedule for Doctor, Update for Admin)
        const updateData: any = {};
        
        // For doctors rescheduling, use selected slot or form values
        if (this.userRole === 'doctor' && this.selectedSlot && this.selectedSlot.datetime) {
          updateData.datetime = this.selectedSlot.datetime;
          updateData.status = 'rescheduled';
        } else if (formData.appointmentDate && formData.appointmentTime) {
          updateData.datetime = `${formData.appointmentDate} ${formData.appointmentTime}:00`;
        }
        
        if (formData.status) {
          updateData.status = formData.status;
        }
        if (formData.reason !== undefined) {
          updateData.reason = formData.reason;
        }
        
        console.log('Updating appointment with data:', updateData);
        
        this.appointmentsService.updateAppointment(this.selectedAppointment.id, updateData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            if (updateData.status === 'rescheduled' || this.userRole === 'doctor') {
              this.successMessage = this.translate('appointments.rescheduleSuccess');
            } else {
              this.successMessage = this.translate('appointments.updateSuccess');
            }
            this.resetForm();
            this.loadAppointments();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            console.error('Update appointment error:', error);
            if (updateData.status === 'rescheduled' || this.userRole === 'doctor') {
              this.errorMessage = error.error?.message || this.translate('appointments.rescheduleFailed');
            } else {
              this.errorMessage = error.error?.message || this.translate('appointments.updateFailed');
            }
          }
        });
      } else {
        // Create new appointment - backend expects doctor_id and datetime
        const doctorIdValue = formData.doctorId || formData.doctor_id;
        const doctorId = doctorIdValue ? parseInt(doctorIdValue.toString()) : null;
        
        console.log('Doctor ID from form:', doctorIdValue, 'Parsed:', doctorId);
        
        if (!doctorId || isNaN(doctorId)) {
          this.errorMessage = this.translate('appointments.doctorRequired');
          this.isSubmitting = false;
          this.appointmentForm.get('doctorId')?.markAsTouched();
          return;
        }

        const backendData: any = {
          doctor_id: doctorId
        };
        
        // Combine date and time into datetime
        if (formData.appointmentDate && formData.appointmentTime) {
          backendData.datetime = `${formData.appointmentDate} ${formData.appointmentTime}:00`;
        } else if (formData.appointmentDate) {
          backendData.preferred_date = formData.appointmentDate;
        }
        // If no date provided, backend will auto-schedule

        console.log('Creating appointment with data:', backendData);

        this.appointmentsService.createAppointment(backendData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = response.message || this.translate('appointments.createSuccess');
            if (response.auto_scheduled) {
              this.successMessage += ' ' + (this.translationService.getCurrentLanguage() === 'ar' 
                ? 'تم جدولة الموعد تلقائياً.' 
                : 'Appointment was auto-scheduled.');
            }
            this.resetForm();
            this.loadAppointments();
            setTimeout(() => this.successMessage = '', 5000);
          },
          error: (error) => {
            this.isSubmitting = false;
            console.error('Create appointment error:', error);
            console.error('Error status:', error.status);
            console.error('Error body:', error.error);
            this.errorMessage = error.error?.message || error.message || this.translate('appointments.createFailed');
          }
        });
      }
    } else {
      console.log('Form is invalid. Marking fields as touched.');
      this.markFormGroupTouched();
      // Show first error
      const firstError = this.getFirstFormError();
      if (firstError) {
        this.errorMessage = firstError;
      }
    }
  }

  getFormErrors(): any {
    const errors: any = {};
    Object.keys(this.appointmentForm.controls).forEach(key => {
      const control = this.appointmentForm.get(key);
      if (control && control.errors) {
        errors[key] = control.errors;
      }
    });
    return errors;
  }

  getFirstFormError(): string {
    const formErrors = this.getFormErrors();
    for (const key in formErrors) {
      if (formErrors[key]) {
        const control = this.appointmentForm.get(key);
        if (control && control.errors) {
          if (control.errors['required']) {
            return this.translate('appointments.doctorRequired');
          }
          if (control.errors['email']) {
            return this.translate('auth.emailInvalid');
          }
          if (control.errors['minlength']) {
            return this.translate('appointments.doctorRequired');
          }
        }
      }
    }
    return '';
  }

  editAppointment(appointment: any) {
    this.selectedAppointment = appointment;
    const datetime = appointment.datetime || (appointment.appointmentDate && appointment.appointmentTime 
      ? `${appointment.appointmentDate} ${appointment.appointmentTime}` 
      : null);
    
    this.appointmentForm.patchValue({
      patientName: appointment.patientName || appointment.patient?.name,
      patientPhone: appointment.patientPhone || appointment.patient?.phone,
      patientEmail: appointment.patientEmail || appointment.patient?.email,
      doctorName: appointment.doctorName || appointment.doctor?.name,
      doctorId: appointment.doctorId || appointment.doctor_id,
      department: appointment.department || appointment.doctor?.specialization,
      appointmentDate: datetime ? datetime.split('T')[0] : (appointment.appointmentDate?.split('T')[0] || appointment.appointmentDate),
      appointmentTime: datetime ? datetime.split('T')[1]?.substring(0, 5) : appointment.appointmentTime,
      reason: appointment.reason,
      status: appointment.status
    });
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteAppointment(id: string) {
    if (confirm(this.translate('appointments.cancelConfirm'))) {
      this.appointmentsService.deleteAppointment(id).subscribe({
        next: () => {
          this.successMessage = this.translate('appointments.cancelSuccess');
          this.loadAppointments();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('appointments.deleteFailed');
        }
      });
    }
  }

  completeAppointment(appointment: any) {
    if (!appointment.id) {
      return;
    }

    if (confirm(this.translate('appointments.completeConfirm'))) {
      this.isCompleting = true;
      this.errorMessage = '';
      this.successMessage = '';

      this.appointmentsService.completeAppointment(appointment.id).subscribe({
        next: (response) => {
          this.isCompleting = false;
          this.successMessage = response.message || this.translate('appointments.completeSuccess');
          this.loadAppointments();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.isCompleting = false;
          this.errorMessage = error.error?.message || this.translate('appointments.completeFailed');
        }
      });
    }
  }

  rescheduleAppointment(appointment: any) {
    this.selectedAppointment = appointment;
    const datetime = appointment.datetime || (appointment.appointmentDate && appointment.appointmentTime 
      ? `${appointment.appointmentDate} ${appointment.appointmentTime}` 
      : null);
    
    // Set doctor ID (from appointment)
    this.selectedDoctorId = appointment.doctorId || appointment.doctor_id;
    
    // Set initial date (current appointment date)
    const currentDate = datetime ? datetime.split('T')[0] : (appointment.appointmentDate?.split('T')[0] || appointment.appointmentDate);
    this.selectedDate = currentDate;
    
    // Reset form
    this.appointmentForm.patchValue({
      doctorId: this.selectedDoctorId?.toString() || '',
      appointmentDate: currentDate,
      appointmentTime: datetime ? datetime.split('T')[1]?.substring(0, 5) : appointment.appointmentTime,
      reason: appointment.reason || '',
      status: 'rescheduled'
    });
    
    // Reset slots
    this.selectedSlot = null;
    this.availableTimeSlots = [];
    
    // Load time slots for the selected doctor and date (only if doctor and date are available)
    if (this.selectedDoctorId && this.selectedDate) {
      this.loadTimeSlots(this.selectedDoctorId, this.selectedDate);
    }
    
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  resetForm() {
    this.appointmentForm.reset({
      status: 'pending'
    });
    this.selectedAppointment = null;
    this.showForm = false;
    this.selectedDoctorId = null;
    this.selectedDate = '';
    this.availableTimeSlots = [];
    this.selectedSlot = null;
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'status-pending',
      'confirmed': 'status-confirmed',
      'completed': 'status-completed',
      'cancelled': 'status-cancelled'
    };
    return statusMap[status] || 'status-pending';
  }

  getStatusText(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': this.translate('appointments.statusPending'),
      'confirmed': this.translate('appointments.statusConfirmed'),
      'completed': this.translate('appointments.statusCompleted'),
      'cancelled': this.translate('appointments.statusCancelled')
    };
    return statusMap[status] || status;
  }

  getTodayDate(): string {
    const today = new Date();
    return today.toISOString().split('T')[0];
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  private markFormGroupTouched() {
    Object.keys(this.appointmentForm.controls).forEach(key => {
      const control = this.appointmentForm.get(key);
      control?.markAsTouched();
    });
  }

}

