import { Component, OnInit } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { NavbarComponent } from './layout/navbar/navbar.component';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { TranslationService } from './services/translation.service';
import { AuthService } from './services/auth.service';
import { NotificationsService } from './services/notifications.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, NavbarComponent, SidebarComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'cliniva';
  showLayout = true; // Default to true, will be updated based on route and auth
  currentRoute = '';
  sidebarOpen = false;

  constructor(
    private router: Router,
    private translationService: TranslationService,
    private authService: AuthService,
    private notificationsService: NotificationsService
  ) {}

  ngOnInit() {
    // Set initial language direction
    const currentLang = this.translationService.getCurrentLanguage();
    document.documentElement.setAttribute('dir', currentLang === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', currentLang);

    // Listen to language changes
    this.translationService.currentLanguage$.subscribe(lang => {
      document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      document.documentElement.setAttribute('lang', lang);
    });

    // Listen to route changes
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.currentRoute = event.url;
      this.updateLayoutVisibility();
      // Close sidebar on mobile when route changes
      if (window.innerWidth <= 768) {
        this.closeSidebar();
      }
    });

    // Listen to close sidebar event from sidebar component
    window.addEventListener('closeSidebar', () => {
      this.closeSidebar();
    });

    // Initial check
    this.currentRoute = this.router.url || window.location.pathname;
    this.updateLayoutVisibility();

    // Request notification permission when user is authenticated
    if (this.authService.isAuthenticated()) {
      this.requestNotificationPermission();
    }

    // Listen to authentication changes
    this.authService.isAuthenticated() && this.setupNotifications();
  }

  private async requestNotificationPermission(): Promise<void> {
    if ('Notification' in window) {
      try {
        const permission = await this.notificationsService.requestPermission();
        if (permission) {
          console.log('Notification permission granted');
        } else {
          console.log('Notification permission denied or not supported');
        }
      } catch (error) {
        console.error('Error requesting notification permission:', error);
      }
    }
  }

  private setupNotifications(): void {
    // Notifications service will handle polling automatically
    // This is just to ensure it's initialized
    if (this.authService.isAuthenticated()) {
      this.notificationsService.refreshNotifications();
    }
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar(): void {
    this.sidebarOpen = false;
  }

  updateLayoutVisibility() {
    const publicRoutes = ['/', '', '/login', '/register'];
    const isPublicRoute = publicRoutes.includes(this.currentRoute);

    // عرض التخطيط (سايدبار + نافبار) لكل الصفحات ما عدا الرئيسية وتسجيل الدخول والتسجيل
    // حتى بدون باك اند — يمكن الدخول للداشبورد من غير تسجيل دخول
    this.showLayout = !isPublicRoute;
  }
}
