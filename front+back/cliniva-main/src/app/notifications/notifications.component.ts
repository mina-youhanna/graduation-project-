import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslationService } from '../services/translation.service';
import { NotificationsService, Notification } from '../services/notifications.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css'
})
export class NotificationsComponent implements OnInit {
  notifications: Notification[] = [];
  filteredNotifications: Notification[] = [];
  filterType: 'all' | 'unread' | 'read' = 'all';
  isLoading = false;

  constructor(
    public translationService: TranslationService,
    private notificationsService: NotificationsService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadNotifications();
  }

  loadNotifications() {
    this.isLoading = true;
    // Load notifications from backend
    this.notificationsService.refreshNotifications();
    
    // Subscribe to notifications
    this.notificationsService.notifications$.subscribe(notifications => {
      this.notifications = notifications;
      this.applyFilter();
      this.isLoading = false;
    });
  }

  onNotificationClick(notification: Notification) {
    // Mark as read if not already read
    if (!notification.read) {
      this.notificationsService.markAsRead(notification.id).subscribe();
    }
    
    // Navigate to the route
    if (notification.route) {
      this.router.navigate([notification.route]);
    }
  }

  applyFilter() {
    if (this.filterType === 'all') {
      this.filteredNotifications = [...this.notifications];
    } else if (this.filterType === 'unread') {
      this.filteredNotifications = this.notifications.filter(n => !n.read);
    } else {
      this.filteredNotifications = this.notifications.filter(n => n.read);
    }
    // Sort by date (newest first)
    this.filteredNotifications.sort((a, b) => {
      const dateA = a.date instanceof Date ? a.date.getTime() : (a.date ? new Date(a.date).getTime() : 0);
      const dateB = b.date instanceof Date ? b.date.getTime() : (b.date ? new Date(b.date).getTime() : 0);
      return dateB - dateA;
    });
  }

  onFilterChange(type: 'all' | 'unread' | 'read') {
    this.filterType = type;
    this.applyFilter();
  }

  markAsRead(notification: Notification, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.notificationsService.markAsRead(notification.id).subscribe({
      next: () => {
        this.applyFilter();
      },
      error: (error) => {
        console.error('Error marking notification as read:', error);
      }
    });
  }

  markAllAsRead() {
    this.notificationsService.markAllAsRead().subscribe({
      next: () => {
        this.applyFilter();
      },
      error: (error) => {
        console.error('Error marking all notifications as read:', error);
      }
    });
  }

  deleteNotification(id: string) {
    this.notificationsService.deleteNotification(id);
    this.applyFilter();
  }

  getUnreadCount(): number {
    return this.notifications.filter(n => !n.read).length;
  }

  getNotificationTypeClass(type: string | undefined): string {
    return `notification-${type || 'info'}`;
  }

  getTimeAgo(date: Date | undefined): string {
    if (!date) return '';
    const now = new Date();
    const diff = now.getTime() - (date instanceof Date ? date.getTime() : new Date(date).getTime());
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    const isRTL = this.translationService.isRTL();
    
    if (minutes < 60) {
      return isRTL ? `منذ ${minutes} دقيقة` : `${minutes} minutes ago`;
    } else if (hours < 24) {
      return isRTL ? `منذ ${hours} ساعة` : `${hours} hours ago`;
    } else {
      return isRTL ? `منذ ${days} يوم` : `${days} days ago`;
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  translateNotification(notification: Notification): { title: string; message: string } {
    const isRTL = this.translationService.isRTL();
    let title = notification.title || '';
    let message = notification.message || '';

    // Translate based on notification type and content
    if (notification.type === 'appointment') {
      // Appointment notifications
      if (title.includes('Appointment Booked Successfully') || title.includes('تم حجز الموعد')) {
        title = this.translate('notifications.appointmentBooked');
        // Extract doctor name and date from message if available
        const doctorMatch = notification.message?.match(/Dr\.\s+([^h]+?)\s+has|د\.\s+([^h]+?)\s+تم/);
        const dateMatch = notification.message?.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
        if (isRTL) {
          message = doctorMatch ? `تم حجز موعدك مع د. ${doctorMatch[2] || doctorMatch[1]} في ${dateMatch ? dateMatch[1] : 'الوقت المحدد'}. يرجى الحضور في الوقت المحدد.` 
            : this.translate('notifications.appointmentBookedMessage');
        } else {
          message = doctorMatch ? `Your appointment with Dr. ${doctorMatch[1]} has been booked for ${dateMatch ? dateMatch[1] : 'the scheduled time'}. Please arrive on time.`
            : this.translate('notifications.appointmentBookedMessage');
        }
      } else if (title.includes('New Appointment') || title.includes('موعد جديد')) {
        title = this.translate('notifications.newAppointmentForDoctor');
        message = this.translate('notifications.newAppointmentForDoctorMessage');
      } else if (title.includes('Appointment Cancelled') || title.includes('إلغاء موعد')) {
        title = this.translate('notifications.appointmentCancelled');
        // Extract doctor name and date from message
        const doctorMatch = notification.message?.match(/Dr\.\s+([^o]+?)\s+on|د\.\s+([^o]+?)\s+في/);
        const dateMatch = notification.message?.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
        if (isRTL) {
          message = doctorMatch ? `تم إلغاء موعدك مع د. ${doctorMatch[2] || doctorMatch[1]} في ${dateMatch ? dateMatch[1] : 'الوقت المحدد'}.`
            : this.translate('notifications.appointmentCancelledMessage');
        } else {
          message = doctorMatch ? `Your appointment with Dr. ${doctorMatch[1]} on ${dateMatch ? dateMatch[1] : 'the scheduled time'} has been cancelled.`
            : this.translate('notifications.appointmentCancelledMessage');
        }
      } else if (title.includes('Appointment Rescheduled') || title.includes('تم تأجيل الموعد')) {
        title = this.translate('notifications.appointmentRescheduled');
        // Extract doctor name and dates from message
        const doctorMatch = notification.message?.match(/Dr\.\s+([^h]+?)\s+has|د\.\s+([^h]+?)\s+تم/);
        const datesMatch = notification.message?.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/g);
        if (isRTL) {
          message = doctorMatch && datesMatch ? `تم تأجيل موعدك مع د. ${doctorMatch[2] || doctorMatch[1]} من ${datesMatch[0]} إلى ${datesMatch[1] || datesMatch[0]}.`
            : this.translate('notifications.appointmentRescheduledMessage');
        } else {
          message = doctorMatch && datesMatch ? `Your appointment with Dr. ${doctorMatch[1]} has been rescheduled from ${datesMatch[0]} to ${datesMatch[1] || datesMatch[0]}.`
            : this.translate('notifications.appointmentRescheduledMessage');
        }
      } else if (title.includes('Appointment Confirmed') || title.includes('تم تأكيد الموعد')) {
        title = this.translate('notifications.appointmentConfirmed');
        message = this.translate('notifications.appointmentConfirmedMessage');
      }
    } else if (notification.type === 'pharmacy' || notification.type === 'drug') {
      // Drug/Pharmacy notifications
      if (title.includes('Order Pending Approval') || title.includes('الطلب في انتظار')) {
        title = this.translate('notifications.orderPendingApproval');
        message = this.translate('notifications.orderPendingApprovalMessage');
      } else if (title.includes('Drug Order Requires Approval') || title.includes('طلب دواء')) {
        title = this.translate('notifications.drugOrderRequiresApproval');
        message = this.translate('notifications.drugOrderRequiresApprovalMessage');
      } else if (title.includes('Order Approved') || title.includes('تم الموافقة')) {
        title = this.translate('notifications.orderApproved');
        message = this.translate('notifications.orderApprovedMessage');
      } else if (title.includes('Order Rejected') || title.includes('تم رفض')) {
        title = this.translate('notifications.orderRejected');
        message = this.translate('notifications.orderRejectedMessage');
      } else if (title.includes('Drug Available') || title.includes('الدواء متوفر')) {
        title = this.translate('notifications.drugAvailable');
        message = this.translate('notifications.drugAvailableMessage');
      }
    } else if (notification.type === 'success' || notification.type === 'warning') {
      // Account approval notifications
      if (title.includes('Account Approved') || title.includes('تم الموافقة على الحساب')) {
        title = this.translate('notifications.accountApproved');
        message = this.translate('notifications.accountApprovedMessage');
      } else if (title.includes('Account Rejected') || title.includes('تم رفض الحساب')) {
        title = this.translate('notifications.accountRejected');
        message = this.translate('notifications.accountRejectedMessage');
      }
    }

    return { title, message };
  }
}

