import { Component, OnInit, OnDestroy, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { TranslationService, Language } from '../../services/translation.service';
import { NotificationsService } from '../../services/notifications.service';
import { AuthService } from '../../services/auth.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-navbar',
  imports: [CommonModule, RouterModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css'
})
export class NavbarComponent implements OnInit, OnDestroy {
  currentLanguage: Language = 'ar';
  isLanguageMenuOpen = false;
  unreadCount = 0;
  currentUser: any = null;
  private notificationsSubscription?: Subscription;

  constructor(
    public translationService: TranslationService,
    private notificationsService: NotificationsService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.currentLanguage = this.translationService.getCurrentLanguage();
    this.translationService.currentLanguage$.subscribe(lang => {
      this.currentLanguage = lang;
    });

    // Subscribe to notifications to get unread count
    this.notificationsSubscription = this.notificationsService.notifications$.subscribe(notifications => {
      this.unreadCount = notifications.filter(n => !n.read).length;
    });

    // Load user data
    this.loadUserData();
  }

  loadUserData() {
    if (this.authService.isAuthenticated()) {
      this.currentUser = this.authService.getCurrentUser();
      
      // If no user data, fetch it
      if (!this.currentUser) {
        this.authService.getMe().subscribe({
          next: (response: any) => {
            this.currentUser = response.user || response;
          },
          error: () => {
            // If error, clear auth
            this.authService.clearToken();
            this.router.navigate(['/login']);
          }
        });
      }
    }
  }

  getUserImage(): string {
    if (this.currentUser?.profile_image) {
      return this.currentUser.profile_image;
    }
    
    // Default images based on role
    const role = this.currentUser?.role || 'patient';
    const initials = this.currentUser?.name ? this.currentUser.name.split(' ').map((n: string) => n[0]).join('') : 'U';
    const roleImages: { [key: string]: string } = {
      'admin': 'https://via.placeholder.com/40?text=AD',
      'doctor': 'https://via.placeholder.com/40?text=DR',
      'patient': 'https://via.placeholder.com/40?text=PT',
      'pharmacist': 'https://via.placeholder.com/40?text=PH'
    };
    
    return roleImages[role] || `https://via.placeholder.com/40?text=${initials}`;
  }

  getUserName(): string {
    return this.currentUser?.name || 'User';
  }

  ngOnDestroy() {
    if (this.notificationsSubscription) {
      this.notificationsSubscription.unsubscribe();
    }
  }

  @Output() toggleSidebar = new EventEmitter<void>();

  toggleSidebarMenu() {
    this.toggleSidebar.emit();
  }

  toggleLanguageMenu() {
    this.isLanguageMenuOpen = !this.isLanguageMenuOpen;
  }

  switchLanguage(language: Language) {
    this.translationService.setLanguage(language);
    this.isLanguageMenuOpen = false;
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  isMobile(): boolean {
    return window.innerWidth <= 768;
  }
}
