import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, interval } from 'rxjs';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { tap, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface Notification {
  id: string;
  title: string;
  message: string;
  type?: string;
  date?: Date;
  read?: boolean;
  icon?: string;
  created_at?: string;
  route?: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationsService {
  private apiUrl = environment.apiUrl || 'http://localhost:8000/api';
  private notificationsSubject = new BehaviorSubject<Notification[]>([]);
  public notifications$ = this.notificationsSubject.asObservable();
  private unreadCountSubject = new BehaviorSubject<number>(0);
  public unreadCount$ = this.unreadCountSubject.asObservable();

  private notifications: Notification[] = [];
  private notificationPermission: NotificationPermission = 'default';
  private pollingInterval: any;
  private lastNotificationIds: Set<string> = new Set();
  private isPolling = false;
  private isInitialLoad = true;

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {
    this.checkNotificationPermission();
    if (this.authService.isAuthenticated()) {
      this.initializeNotifications();
    }
  }

  private async checkNotificationPermission(): Promise<void> {
    if ('Notification' in window) {
      this.notificationPermission = Notification.permission;
      if (this.notificationPermission === 'default') {
        // Request permission when user is authenticated
        this.authService.isAuthenticated() && await this.requestPermission();
      }
    }
  }

  async requestPermission(): Promise<boolean> {
    if (!('Notification' in window)) {
      console.warn('[NotificationsService] This browser does not support notifications');
      return false;
    }

    if (Notification.permission === 'granted') {
      this.notificationPermission = 'granted';
      console.log('[NotificationsService] Notification permission already granted');
      return true;
    }

    if (Notification.permission === 'denied') {
      this.notificationPermission = 'denied';
      console.warn('[NotificationsService] Notification permission denied');
      return false;
    }

    try {
      console.log('[NotificationsService] Requesting notification permission...');
      const permission = await Notification.requestPermission();
      this.notificationPermission = permission;
      console.log('[NotificationsService] Notification permission result:', permission);

      if (permission === 'granted') {
        // Test notification
        setTimeout(() => {
          this.showTestNotification();
        }, 1000);
      }

      return permission === 'granted';
    } catch (error) {
      console.error('[NotificationsService] Error requesting notification permission:', error);
      return false;
    }
  }

  private showTestNotification(): void {
    if (Notification.permission === 'granted') {
      const testNotification = new Notification('إشعارات Cliniva مفعلة', {
        body: 'ستتلقى إشعارات عند وصول إشعارات جديدة',
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: 'test-notification'
      });

      setTimeout(() => {
        testNotification.close();
      }, 3000);
    }
  }

  private initializeNotifications(): void {
    this.loadNotifications();
    this.startPolling();
  }

  private startPolling(): void {
    if (this.isPolling) return;
    this.isPolling = true;

    console.log('[NotificationsService] Starting polling for notifications');

    // Poll every 30 seconds for new notifications
    this.pollingInterval = interval(30000).subscribe(() => {
      if (this.authService.isAuthenticated()) {
        console.log('[NotificationsService] Checking for new notifications...');
        this.checkForNewNotifications();
      }
    });

    // Also check immediately
    if (this.authService.isAuthenticated()) {
      setTimeout(() => {
        this.checkForNewNotifications();
      }, 2000);
    }
  }

  private stopPolling(): void {
    if (this.pollingInterval) {
      this.pollingInterval.unsubscribe();
      this.pollingInterval = null;
      this.isPolling = false;
    }
  }

  private checkForNewNotifications(): void {
    if (!this.authService.isAuthenticated()) {
      console.log('[NotificationsService] User not authenticated, skipping check');
      return;
    }

    console.log('[NotificationsService] Fetching notifications from API...');

    this.http.get<{ notifications: Notification[]; unread_count: number }>(`${this.apiUrl}/notifications`, {
      headers: this.getHeaders()
    }).subscribe({
      next: (response) => {
        console.log('[NotificationsService] Received notifications:', response.notifications?.length || 0);

        const newNotifications = (response.notifications || []).map((n: any) => ({
          id: n.id?.toString() || '',
          title: n.title || '',
          message: n.message || '',
          type: n.type || 'info',
          date: n.created_at ? new Date(n.created_at) : new Date(),
          read: n.read || (n.read_at !== null && n.read_at !== undefined),
          icon: n.icon || 'bi-bell',
          route: n.route || '/notifications',
          created_at: n.created_at
        }));

        // Check for new unread notifications
        const unreadNotifications = newNotifications.filter(n => !n.read);
        console.log('[NotificationsService] Unread notifications:', unreadNotifications.length);

        // On initial load, don't show notifications (they're old)
        // Only show notifications that arrive after initial load
        if (!this.isInitialLoad) {
          const newNotifications = unreadNotifications.filter(n => !this.lastNotificationIds.has(n.id));

          if (newNotifications.length > 0) {
            console.log('[NotificationsService] Found', newNotifications.length, 'new notifications');

            // Show notifications one by one with delay to avoid overwhelming
            newNotifications.forEach((notification, index) => {
              setTimeout(() => {
                console.log('[NotificationsService] Showing notification:', notification.id, notification.title);
                this.showBrowserNotification(notification);
                this.lastNotificationIds.add(notification.id);
              }, index * 1000); // 1 second delay between each notification
            });
          } else {
            unreadNotifications.forEach(notification => {
              console.log('[NotificationsService] Notification already shown:', notification.id);
            });
          }
        } else {
          console.log('[NotificationsService] Initial load - not showing old notifications');
          // Mark initial load as complete after a short delay
          setTimeout(() => {
            this.isInitialLoad = false;
            console.log('[NotificationsService] Initial load complete - will show new notifications');
          }, 5000);
        }

        // Update last notification IDs to track what we've seen
        // Only add IDs of notifications that exist now
        const currentIds = new Set(newNotifications.map(n => n.id));
        // Keep only IDs that are still present
        this.lastNotificationIds = new Set(
          Array.from(this.lastNotificationIds).filter(id => currentIds.has(id))
        );

        // Update local state
        this.notifications = newNotifications;
        this.unreadCountSubject.next(response.unread_count || 0);
        this.notificationsSubject.next([...this.notifications]);
      },
      error: (error) => {
        console.error('Error checking for new notifications:', error);
      }
    });
  }

  private async showBrowserNotification(notification: Notification): Promise<void> {
    console.log('[NotificationsService] Attempting to show notification:', notification.title);

    if (this.notificationPermission !== 'granted') {
      console.log('[NotificationsService] Notification permission not granted:', this.notificationPermission);
      return;
    }

    // Try to use Service Worker for notifications (works even when app is closed)
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready;
        console.log('[NotificationsService] Service Worker ready, controller:', navigator.serviceWorker.controller);

        // Check if Service Worker is controlling the page
        if (navigator.serviceWorker.controller) {
          console.log('[NotificationsService] Using Service Worker for notification');

          const swNotificationOptions: any = {
            body: notification.message,
            icon: notification.icon || '/favicon.ico',
            badge: '/favicon.ico',
            tag: `notification-${notification.id}`, // Unique tag for each notification
            requireInteraction: false,
            renotify: true, // Re-notify if same tag
            silent: false,
            data: {
              url: notification.route || '/notifications',
              id: notification.id,
              type: notification.type,
              timestamp: Date.now()
            },
            vibrate: [200, 100, 200],
            actions: [
              {
                action: 'open',
                title: 'فتح'
              },
              {
                action: 'close',
                title: 'إغلاق'
              }
            ]
          };

          await registration.showNotification(notification.title, swNotificationOptions);
          console.log('[NotificationsService] Service Worker notification shown successfully');
          return;
        } else {
          console.log('[NotificationsService] Service Worker not controlling, using regular notification');
        }
      } catch (error) {
        console.error('[NotificationsService] Service Worker notification failed:', error);
        // Fall back to regular notification
      }
    } else {
      console.log('[NotificationsService] Service Worker not available');
    }

    // Fallback to regular browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      console.log('[NotificationsService] Creating browser notification...');
      const notificationOptions: any = {
        body: notification.message,
        icon: notification.icon || '/favicon.ico',
        badge: '/favicon.ico',
        tag: notification.id,
        requireInteraction: false,
        data: {
          url: notification.route || '/notifications',
          id: notification.id,
          type: notification.type
        },
        vibrate: [200, 100, 200],
        actions: [
          {
            action: 'open',
            title: 'فتح'
          },
          {
            action: 'close',
            title: 'إغلاق'
          }
        ]
      };

      const browserNotification = new Notification(notification.title, notificationOptions);
      console.log('[NotificationsService] Browser notification created successfully');

      browserNotification.onclick = (event) => {
        event.preventDefault();
        window.focus();
        if (notification.route) {
          window.location.href = notification.route;
        }
        browserNotification.close();
      };

      browserNotification.onerror = (error) => {
        console.error('[NotificationsService] Notification error:', error);
      };

      browserNotification.onshow = () => {
        console.log('[NotificationsService] Notification shown');
      };

      browserNotification.onclose = () => {
        console.log('[NotificationsService] Notification closed');
      };

      // Auto close after 10 seconds (increased for mobile)
      setTimeout(() => {
        browserNotification.close();
      }, 10000);
    } else {
      console.warn('[NotificationsService] Notifications not supported or permission not granted');
    }
  }

  private getHeaders(): HttpHeaders {
    return this.authService.getAuthHeaders();
  }

  loadNotifications(): void {
    if (!this.authService.isAuthenticated()) {
      return;
    }

    this.http.get<{ notifications: Notification[]; unread_count: number }>(`${this.apiUrl}/notifications`, {
      headers: this.getHeaders()
    }).subscribe({
      next: (response) => {
        // Map backend format to frontend format
        const mappedNotifications = (response.notifications || []).map((n: any) => ({
          id: n.id?.toString() || '',
          title: n.title || '',
          message: n.message || '',
          type: n.type || 'info',
          date: n.created_at ? new Date(n.created_at) : new Date(),
          read: n.read || (n.read_at !== null && n.read_at !== undefined),
          icon: n.icon || 'bi-bell',
          route: n.route || '/notifications',
          created_at: n.created_at
        }));

        // Only track IDs of notifications that were already shown in this session
        // Don't reset on initial load - only track new ones
        const currentIds = new Set(mappedNotifications.map(n => n.id));

        // Keep only IDs that are in both sets (already tracked)
        const existingIds = new Set(
          Array.from(this.lastNotificationIds).filter(id => currentIds.has(id))
        );

        this.lastNotificationIds = existingIds;

        this.notifications = mappedNotifications;
        this.unreadCountSubject.next(response.unread_count || 0);
        this.notificationsSubject.next([...this.notifications]);
      },
      error: (error) => {
        console.error('Error loading notifications:', error);
        this.notifications = [];
        this.unreadCountSubject.next(0);
        this.notificationsSubject.next([]);
      }
    });
  }

  getNotifications(): Notification[] {
    return [...this.notifications];
  }

  getUnreadCount(): number {
    return this.unreadCountSubject.value;
  }

  getUnreadCount$(): Observable<number> {
    return this.unreadCount$;
  }

  markAsRead(id: string): Observable<any> {
    return this.http.patch(`${this.apiUrl}/notifications/${id}/read`, {}, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        // Update locally
        const notification = this.notifications.find(n => n.id === id);
        if (notification) {
          notification.read = true;
          this.notificationsSubject.next([...this.notifications]);
          this.unreadCountSubject.next(Math.max(0, this.unreadCountSubject.value - 1));
        }
      })
    );
  }

  markAllAsRead(): Observable<any> {
    return this.http.patch(`${this.apiUrl}/notifications/read-all`, {}, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        // Update locally
        this.notifications.forEach(n => n.read = true);
        this.notificationsSubject.next([...this.notifications]);
        this.unreadCountSubject.next(0);
      })
    );
  }

  deleteNotification(id: string): void {
    this.notifications = this.notifications.filter(n => n.id !== id);
    this.notificationsSubject.next([...this.notifications]);
  }

  refreshNotifications(): void {
    this.loadNotifications();
  }

  // Public method to manually trigger notification check
  checkNotifications(): void {
    if (this.authService.isAuthenticated()) {
      this.checkForNewNotifications();
    }
  }

  // Cleanup on service destroy
  ngOnDestroy(): void {
    this.stopPolling();
  }
}

