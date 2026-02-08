import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslationService } from '../services/translation.service';
import { AppointmentsService } from '../services/appointments.service';
import { DoctorsService } from '../services/doctors.service';
import { NotificationsService } from '../services/notifications.service';
import { AuthService } from '../services/auth.service';
import { AdminService } from '../services/admin.service';

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, RouterModule, DatePipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  stats = {
    totalAppointments: 0,
    todayAppointments: 0,
    totalDoctors: 0,
    totalPatients: 0,
    pendingAppointments: 0,
    completedAppointments: 0
  };

  recentAppointments: any[] = [];
  upcomingAppointments: any[] = [];
  isLoading = false;
  userRole: string | null = null;
  isAdmin = false;

  constructor(
    public translationService: TranslationService,
    private appointmentsService: AppointmentsService,
    private doctorsService: DoctorsService,
    private notificationsService: NotificationsService,
    private authService: AuthService,
    private adminService: AdminService
  ) {}

  ngOnInit() {
    this.loadUserRole();
    this.loadDashboardData();
  }

  loadUserRole() {
    this.userRole = this.authService.getUserRole();
    this.isAdmin = this.userRole === 'admin';
  }

  loadDashboardData() {
    this.isLoading = true;

    // Load dashboard statistics from backend (يعمل بدون باك — يبقى الأرقام 0)
    this.adminService.getDashboardStats().subscribe({
      next: (response) => {
        this.stats.totalPatients = response.totalPatients || 0;
        this.stats.totalDoctors = response.totalDoctors || 0;
        this.stats.totalAppointments = response.totalAppointments || 0;
        this.stats.todayAppointments = response.todayAppointments || 0;
        this.stats.pendingAppointments = response.pendingAppointments || 0;
        this.stats.completedAppointments = response.completedAppointments || 0;
      },
      error: () => {
        this.isLoading = false;
      }
    });

    // Load appointments for recent/upcoming lists (بدون تسجيل يبقى القوائم فاضية)
    const appointmentsObservable = this.userRole === 'doctor'
      ? this.appointmentsService.getDoctorAppointments()
      : this.appointmentsService.getAppointments();

    appointmentsObservable.subscribe({
      next: (response) => {
        const appointments = response.data || response || [];

        // Map appointments to frontend format
        const mappedAppointments = appointments.map((apt: any) => ({
          ...apt,
          patientName: apt.patient?.name || 'N/A',
          doctorName: apt.doctor?.name || 'N/A',
          appointmentDate: apt.datetime ? apt.datetime.split('T')[0] : '',
          appointmentTime: apt.datetime ? apt.datetime.split('T')[1]?.substring(0, 5) : '',
          department: apt.doctor?.specialization || 'N/A'
        }));

        // Get recent appointments (last 5)
        this.recentAppointments = mappedAppointments
          .sort((a: any, b: any) => {
            const dateA = a.datetime ? new Date(a.datetime).getTime() : 0;
            const dateB = b.datetime ? new Date(b.datetime).getTime() : 0;
            return dateB - dateA;
          })
          .slice(0, 5);

        // Get upcoming appointments
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        this.upcomingAppointments = mappedAppointments
          .filter((a: any) => {
            if (!a.datetime) return false;
            const appDate = new Date(a.datetime);
            return appDate >= today && a.status !== 'cancelled';
          })
          .sort((a: any, b: any) => {
            const dateA = a.datetime ? new Date(a.datetime).getTime() : 0;
            const dateB = b.datetime ? new Date(b.datetime).getTime() : 0;
            return dateA - dateB;
          })
          .slice(0, 5);

        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error loading appointments:', error);
        this.isLoading = false;
      }
    });
  }

  getTodayAppointments(appointments: any[]): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return appointments.filter((a: any) => {
      if (!a.datetime) return false;
      const appDate = new Date(a.datetime);
      appDate.setHours(0, 0, 0, 0);
      return appDate.getTime() === today.getTime();
    }).length;
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'status-pending',
      'booked': 'status-pending',
      'confirmed': 'status-confirmed',
      'completed': 'status-completed',
      'cancelled': 'status-cancelled'
    };
    return statusMap[status] || 'status-pending';
  }

  getStatusText(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': this.translate('appointments.statusPending'),
      'booked': this.translate('appointments.statusPending'),
      'confirmed': this.translate('appointments.statusConfirmed'),
      'completed': this.translate('appointments.statusCompleted'),
      'cancelled': this.translate('appointments.statusCancelled')
    };
    return statusMap[status] || status;
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  getGreeting(): string {
    const hour = new Date().getHours();
    if (this.translationService.isRTL()) {
      if (hour < 12) return 'صباح الخير';
      if (hour < 18) return 'مساء الخير';
      return 'مساء الخير';
    } else {
      if (hour < 12) return 'Good Morning';
      if (hour < 18) return 'Good Afternoon';
      return 'Good Evening';
    }
  }
}
