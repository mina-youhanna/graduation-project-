import { Component, OnInit, Input, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { TranslationService } from '../../services/translation.service';
import { AuthService } from '../../services/auth.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-sidebar',
  imports: [CommonModule, RouterModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css'
})
export class SidebarComponent implements OnInit {
  @Input() mobileOpen = false;

  isExpanded = false;
  private leaveTimeout: any = null;
  menuExpanded = {
    dashboard: true
  };
  currentUser: any = null;
  userRole: string | null = null;

  constructor(
    public translationService: TranslationService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.loadUserData();

    // Close sidebar on mobile when route changes
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      if (this.isMobile()) {
        this.closeSidebarOnMobile();
      }
    });
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any) {
    if (event.target.innerWidth > 768) {
      this.closeSidebarOnMobile();
    }
  }

  isMobile(): boolean {
    return window.innerWidth <= 768;
  }

  closeSidebarOnMobile(): void {
    if (this.isMobile()) {
      // Emit event to parent to close sidebar
      const event = new CustomEvent('closeSidebar');
      window.dispatchEvent(event);
    }
  }

  onMenuItemClick(): void {
    // Close sidebar on mobile when menu item is clicked
    if (this.isMobile()) {
      this.closeSidebarOnMobile();
    }
  }

  loadUserData() {
    if (this.authService.isAuthenticated()) {
      this.currentUser = this.authService.getCurrentUser();
      this.userRole = this.authService.getUserRole();

      // If no user data, fetch it
      if (!this.currentUser) {
        this.authService.getMe().subscribe({
          next: (response: any) => {
            this.currentUser = response.user || response;
            this.userRole = this.currentUser?.role || null;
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

  hasRole(roles: string[]): boolean {
    if (!this.userRole) return false;
    if (!roles.includes(this.userRole)) return false;

    // For doctors and pharmacists, check if approved
    if (['doctor', 'pharmacist'].includes(this.userRole)) {
      return this.currentUser?.approved !== false;
    }

    return true;
  }

  isApproved(): boolean {
    if (!this.currentUser) return false;
    // Admins and patients are always approved
    if (['admin', 'patient'].includes(this.userRole || '')) return true;
    return this.currentUser.approved !== false;
  }

  logout() {
    this.authService.logout().subscribe({
      next: () => {
        this.router.navigate(['/login']);
      },
      error: () => {
        // Even if API call fails, clear local data
        this.authService.clearToken();
        this.router.navigate(['/login']);
      }
    });
  }

  getUserImage(): string {
    if (this.currentUser?.profile_image) {
      return this.currentUser.profile_image;
    }

    // Default images based on role
    const initials = this.currentUser?.name ? this.currentUser.name.split(' ').map((n: string) => n[0]).join('') : 'U';
    const roleImages: { [key: string]: string } = {
      'admin': 'https://via.placeholder.com/80?text=AD',
      'doctor': 'https://via.placeholder.com/80?text=DR',
      'patient': 'https://via.placeholder.com/80?text=PT',
      'pharmacist': 'https://via.placeholder.com/80?text=PH'
    };

    return roleImages[this.userRole || 'patient'] || `https://via.placeholder.com/80?text=${initials}`;
  }

  getUserName(): string {
    return this.currentUser?.name || 'User';
  }

  getUserRoleDisplay(): string {
    const roleMap: { [key: string]: string } = {
      'admin': 'ADMIN',
      'doctor': 'DOCTOR',
      'patient': 'PATIENT',
      'pharmacist': 'PHARMACIST'
    };
    return roleMap[this.userRole || 'patient'] || 'USER';
  }

  /** يعرض النص عند الـ hover أو عند فتح السايدبار على الموبايل */
  get showExpanded(): boolean {
    return this.isExpanded || this.mobileOpen;
  }

  onMouseEnter() {
    if (this.leaveTimeout) {
      clearTimeout(this.leaveTimeout);
      this.leaveTimeout = null;
    }
    this.isExpanded = true;
  }

  onMouseLeave() {
    if (this.isMobile()) return;
    this.leaveTimeout = setTimeout(() => {
      this.isExpanded = false;
      this.leaveTimeout = null;
    }, 250);
  }

  /** نقرة على منطقة السايدبار (غير الرابط/الزر) لتبديل التوسيع */
  onSidebarClick(event: MouseEvent) {
    if (this.isMobile()) return;
    const target = event.target as HTMLElement;
    if (target.closest('a') || target.closest('button')) return;
    this.isExpanded = !this.isExpanded;
  }

  toggleSubmenu(menu: string) {
    if (this.menuExpanded.hasOwnProperty(menu)) {
      this.menuExpanded[menu as keyof typeof this.menuExpanded] = !this.menuExpanded[menu as keyof typeof this.menuExpanded];
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }
}
